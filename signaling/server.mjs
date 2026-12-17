// Minimal NEXUS signaling relay for LAN / Tailscale development.
// Production deployments should terminate TLS 1.3 in front of this process and
// rely on the approval handshake in the desktop app before relaying SDP.
import { WebSocketServer } from "ws";

const PORT = Number(process.env.PORT ?? 8787);
const rooms = new Map();
const MAX_PEERS = 2;
const MESSAGE_CAP = 256 * 1024;

function send(socket, message) {
  if (socket.readyState === socket.OPEN) socket.send(JSON.stringify(message));
}

function roomOf(socket) {
  return rooms.get(socket.room);
}

function broadcast(room, message, except) {
  for (const peer of room.peers) {
    if (peer !== except) send(peer, message);
  }
}

function cleanup(socket) {
  const room = roomOf(socket);
  if (!room) return;
  room.peers.delete(socket);
  broadcast(room, { type: "peer.left" }, socket);
  if (room.peers.size === 0) rooms.delete(socket.room);
}

const server = new WebSocketServer({ port: PORT, maxPayload: MESSAGE_CAP });

server.on("connection", (socket) => {
  socket.on("message", (raw) => {
    let message;
    try {
      message = JSON.parse(raw.toString());
    } catch {
      return send(socket, { type: "error", code: "invalid-json" });
    }

    if (message.type === "room.join") {
      const roomId = String(message.room ?? "").slice(0, 64);
      if (!roomId) return send(socket, { type: "error", code: "room-required" });
      const room = rooms.get(roomId) ?? { peers: new Set(), approved: false };
      if (room.peers.size >= MAX_PEERS) {
        return send(socket, { type: "error", code: "room-full" });
      }
      socket.room = roomId;
      socket.role = message.role === "host" ? "host" : "guest";
      room.peers.add(socket);
      rooms.set(roomId, room);
      send(socket, { type: "room.joined", room: roomId, role: socket.role, peers: room.peers.size });
      broadcast(room, { type: "peer.joined", role: socket.role }, socket);
      return;
    }

    const room = roomOf(socket);
    if (!room) return send(socket, { type: "error", code: "not-in-room" });

    if (message.type === "pair.approve" && socket.role === "host") {
      room.approved = true;
      broadcast(room, { type: "pair.approved" }, socket);
      return;
    }

    if (["offer", "answer", "ice"].includes(message.type)) {
      if (!room.approved) return send(socket, { type: "error", code: "not-approved" });
      broadcast(room, { ...message, from: socket.role }, socket);
    }
  });

  socket.on("close", () => cleanup(socket));
  socket.on("error", () => cleanup(socket));
});

console.log(`NEXUS signaling relay listening on ws://0.0.0.0:${PORT}`);
