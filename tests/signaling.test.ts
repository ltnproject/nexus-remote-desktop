import { describe, expect, it } from "vitest";
import {
  createSignalState,
  gcSignalState,
  handleSignal,
  type SignalMessage,
  type SignalState,
} from "@nexus/protocol";

let nextId = 0;
function msg(type: SignalMessage["type"], from: string, roomId = "room-1", payload?: unknown): SignalMessage {
  nextId += 1;
  return { id: `m${nextId}`, type, from, roomId, payload };
}

function hostAndClient(): SignalState {
  let state = createSignalState();
  state = handleSignal(state, msg("room.create", "host"), 0).state;
  state = handleSignal(state, msg("room.join", "client"), 100).state;
  return state;
}

describe("room lifecycle", () => {
  it("notifies the host when a peer joins", () => {
    let state = createSignalState();
    state = handleSignal(state, msg("room.create", "host"), 0).state;
    const result = handleSignal(state, msg("room.join", "client"), 10);
    expect(result.error).toBeUndefined();
    expect(result.effects.map((e) => `${e.to}:${e.type}`)).toEqual(["host:peer.joined", "client:pair.challenge"]);
    expect(result.state.rooms["room-1"]).toMatchObject({ clientId: "client", state: "pairing" });
  });

  it("rejects a second room with the same id and unknown rooms", () => {
    let state = createSignalState();
    state = handleSignal(state, msg("room.create", "host"), 0).state;
    expect(handleSignal(state, msg("room.create", "other"), 1).error).toBe("room-exists");
    expect(handleSignal(state, msg("room.join", "client", "missing"), 2).error).toBe("no-room");
  });

  it("does not let the host join as client or a stranger send offers", () => {
    let state = createSignalState();
    state = handleSignal(state, msg("room.create", "host"), 0).state;
    expect(handleSignal(state, msg("room.join", "host"), 1).error).toBe("forbidden");
    expect(handleSignal(state, msg("offer", "stranger"), 2).error).toBe("forbidden");
  });
});

describe("approval gating", () => {
  it("blocks relay until the host approves", () => {
    const state = hostAndClient();
    expect(handleSignal(state, msg("offer", "client", "room-1", { sdp: "x" }), 200).error).toBe("not-ready");

    const approved = handleSignal(state, msg("pair.approve", "host"), 300);
    expect(approved.state.rooms["room-1"].state).toBe("approved");
    expect(approved.effects.map((e) => e.type)).toEqual(["session.ready", "session.ready"]);

    const relayed = handleSignal(approved.state, msg("offer", "client", "room-1", { sdp: "x" }), 400);
    expect(relayed.error).toBeUndefined();
    expect(relayed.effects).toEqual([
      { to: "host", type: "offer", roomId: "room-1", payload: { sdp: "x" } },
    ]);
  });

  it("only allows the host to approve or deny", () => {
    const state = hostAndClient();
    expect(handleSignal(state, msg("pair.approve", "client"), 200).error).toBe("forbidden");
    expect(handleSignal(state, msg("pair.deny", "client"), 200).error).toBe("forbidden");
    expect(handleSignal(state, msg("pair.deny", "host"), 200).effects.map((e) => e.type)).toEqual([
      "pair.denied",
      "pair.denied",
    ]);
  });

  it("locks the room after five attempts", () => {
    let state = hostAndClient();
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const result = handleSignal(state, msg("pair.attempt", "client", "room-1", { pin: "000000" }), 200 + attempt);
      expect(result.error).toBeUndefined();
      state = result.state;
    }
    expect(state.rooms["room-1"].attempts).toBe(5);
    expect(handleSignal(state, msg("pair.attempt", "client"), 300).error).toBe("pair-locked");
    expect(handleSignal(state, msg("pair.approve", "host"), 301).error).toBe("pair-locked");
  });
});

describe("dedupe, close and gc", () => {
  it("ignores replayed message ids", () => {
    const state = hostAndClient();
    const offer = msg("offer", "client", "room-1", { sdp: "y" });
    const approved = handleSignal(state, msg("pair.approve", "host"), 300).state;
    const first = handleSignal(approved, offer, 400);
    expect(first.effects).toHaveLength(1);
    const replay = handleSignal(first.state, offer, 401);
    expect(replay.error).toBe("duplicate");
    expect(replay.effects).toEqual([]);
  });

  it("closes the room and notifies the peer", () => {
    const state = hostAndClient();
    const result = handleSignal(state, msg("bye", "client"), 500);
    expect(result.state.rooms["room-1"].state).toBe("closed");
    expect(result.effects[0]).toMatchObject({ to: "host", type: "bye" });
  });

  it("collects expired rooms only", () => {
    const state = hostAndClient();
    const later = { ...state, ttlMs: 1000 };
    expect(Object.keys(gcSignalState(later, 5000).rooms)).toHaveLength(0);
    expect(Object.keys(gcSignalState(later, 500).rooms)).toHaveLength(1);
  });
});
