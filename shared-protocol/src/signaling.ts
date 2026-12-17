/**
 * Signaling room state machine.
 *
 * The relay is intentionally dumb about PINs: `pair.attempt` is forwarded to
 * the host, which validates locally and replies with `pair.approve`/`pair.deny`.
 * The relay only enforces room membership, message de-duplication and attempt
 * lock-out so a hostile client cannot spam approvals.
 */

export type SignalType =
  | "room.create"
  | "room.join"
  | "pair.attempt"
  | "pair.approve"
  | "pair.deny"
  | "offer"
  | "answer"
  | "ice"
  | "bye";

export interface SignalMessage {
  id: string;
  type: SignalType;
  roomId: string;
  from: string;
  payload?: unknown;
}

export type RoomState = "waiting" | "pairing" | "approved" | "closed";

export interface Room {
  id: string;
  hostId: string;
  clientId?: string;
  state: RoomState;
  attempts: number;
  seenIds: string[];
  createdAt: number;
  updatedAt: number;
}

export interface SignalState {
  rooms: Record<string, Room>;
  ttlMs: number;
  maxAttempts: number;
}

export interface SignalEffect {
  to: string;
  type: string;
  roomId: string;
  payload?: unknown;
}

export interface SignalResult {
  state: SignalState;
  effects: SignalEffect[];
  error?: "no-room" | "duplicate" | "forbidden" | "not-ready" | "pair-locked" | "room-exists";
}

export const DEFAULT_SIGNAL_TTL_MS = 5 * 60 * 1000;
export const SEEN_ID_LIMIT = 128;

export function createSignalState(): SignalState {
  return { rooms: {}, ttlMs: DEFAULT_SIGNAL_TTL_MS, maxAttempts: 5 };
}

function copyState(state: SignalState): SignalState {
  return { ...state, rooms: { ...state.rooms } };
}

function touch(room: Room, now: number, patch: Partial<Room> = {}): Room {
  return { ...room, ...patch, updatedAt: now };
}

function withSeen(room: Room, id: string): Room {
  const seenIds = [...room.seenIds, id].slice(-SEEN_ID_LIMIT);
  return { ...room, seenIds };
}

function memberOf(room: Room, peerId: string): boolean {
  return room.hostId === peerId || room.clientId === peerId;
}

function peerOf(room: Room, peerId: string): string | undefined {
  if (room.hostId === peerId) return room.clientId;
  if (room.clientId === peerId) return room.hostId;
  return undefined;
}

export function handleSignal(state: SignalState, msg: SignalMessage, now: number): SignalResult {
  const room = state.rooms[msg.roomId];

  if (msg.type === "room.create") {
    if (room && room.state !== "closed") return { state, effects: [], error: "room-exists" };
    const next = copyState(state);
    next.rooms[msg.roomId] = {
      id: msg.roomId,
      hostId: msg.from,
      state: "waiting",
      attempts: 0,
      seenIds: [msg.id].slice(-SEEN_ID_LIMIT),
      createdAt: now,
      updatedAt: now,
    };
    return { state: next, effects: [{ to: msg.from, type: "room.created", roomId: msg.roomId }] };
  }

  if (!room || room.state === "closed") return { state, effects: [], error: "no-room" };
  if (room.seenIds.includes(msg.id)) return { state, effects: [], error: "duplicate" };

  const base = touch(room, now);
  const next = copyState(state);

  if (msg.type === "room.join") {
    if (room.hostId === msg.from) return { state, effects: [], error: "forbidden" };
    if (room.clientId && room.clientId !== msg.from) return { state, effects: [], error: "forbidden" };
    next.rooms[msg.roomId] = withSeen(touch(base, now, { clientId: msg.from, state: "pairing" }), msg.id);
    return {
      state: next,
      effects: [
        { to: room.hostId, type: "peer.joined", roomId: room.id, payload: { clientId: msg.from } },
        { to: msg.from, type: "pair.challenge", roomId: room.id },
      ],
    };
  }

  if (!memberOf(room, msg.from)) return { state, effects: [], error: "forbidden" };

  if (msg.type === "pair.attempt") {
    if (msg.from !== room.clientId) return { state, effects: [], error: "forbidden" };
    if (room.attempts >= state.maxAttempts) return { state, effects: [], error: "pair-locked" };
    const attempts = room.attempts + 1;
    next.rooms[msg.roomId] = withSeen(touch(base, now, { attempts }), msg.id);
    return {
      state: next,
      effects: [{ to: room.hostId, type: "pair.attempt", roomId: room.id, payload: msg.payload }],
    };
  }

  if (msg.type === "pair.approve" || msg.type === "pair.deny") {
    if (msg.from !== room.hostId) return { state, effects: [], error: "forbidden" };
    if (room.attempts >= state.maxAttempts) return { state, effects: [], error: "pair-locked" };
    if (!room.clientId) return { state, effects: [], error: "not-ready" };
    const approved = msg.type === "pair.approve";
    next.rooms[msg.roomId] = withSeen(
      touch(base, now, { state: approved ? "approved" : "pairing", attempts: approved ? 0 : room.attempts }),
      msg.id,
    );
    return {
      state: next,
      effects: [
        { to: room.hostId, type: approved ? "session.ready" : "pair.denied", roomId: room.id },
        { to: room.clientId, type: approved ? "session.ready" : "pair.denied", roomId: room.id },
      ],
    };
  }

  if (msg.type === "offer" || msg.type === "answer" || msg.type === "ice") {
    if (room.state !== "approved") return { state, effects: [], error: "not-ready" };
    const peer = peerOf(room, msg.from);
    if (!peer) return { state, effects: [], error: "forbidden" };
    next.rooms[msg.roomId] = withSeen(base, msg.id);
    return {
      state: next,
      effects: [{ to: peer, type: msg.type, roomId: room.id, payload: msg.payload }],
    };
  }

  if (msg.type === "bye") {
    const peer = peerOf(room, msg.from);
    next.rooms[msg.roomId] = withSeen(touch(base, now, { state: "closed" }), msg.id);
    return {
      state: next,
      effects: peer ? [{ to: peer, type: "bye", roomId: room.id }] : [],
    };
  }

  return { state, effects: [], error: "forbidden" };
}

/** Removes rooms that have been idle beyond the TTL or closed for a while. */
export function gcSignalState(state: SignalState, now: number): SignalState {
  const rooms: Record<string, Room> = {};
  for (const [id, room] of Object.entries(state.rooms)) {
    const closedLongAgo = room.state === "closed" && now - room.updatedAt > 30_000;
    const idleTooLong = now - room.updatedAt > state.ttlMs;
    if (!closedLongAgo && !idleTooLong) rooms[id] = room;
  }
  return { ...state, rooms };
}
