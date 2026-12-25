// Minimal NEXUS signaling relay for LAN / Tailscale development.
// Production deployments should terminate TLS 1.3 in front of this process and
// rely on the approval handshake in the desktop app before relaying SDP.
import http from "node:http";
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

function listPublicRooms() {
  const result = [];
  for (const [id, room] of rooms.entries()) {
    if (!room.hostDevice) continue;
    result.push({
      room: id,
      device: room.hostDevice,
      hostEndpoint: room.hostEndpoint ?? null,
      webrtc: Boolean(room.webrtc),
      peers: room.peers.size,
      approved: room.approved,
    });
  }
  return result;
}

function cleanup(socket) {
  const room = roomOf(socket);
  if (!room) return;
  room.peers.delete(socket);
  if (socket.role === "host") {
    room.hostDevice = null;
    room.hostEndpoint = null;
    room.approved = false;
  }
  broadcast(room, { type: "peer.left", role: socket.role }, socket);
  if (room.peers.size === 0) rooms.delete(socket.room);
}

const httpServer = http.createServer((req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") {
    res.writeHead(204);
    res.end();
    return;
  }

  if (req.url === "/health") {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ ok: true, rooms: rooms.size, hosts: listPublicRooms().length }));
    return;
  }

  if (req.url === "/rooms") {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ rooms: listPublicRooms() }));
    return;
  }

  res.writeHead(404, { "Content-Type": "application/json" });
  res.end(JSON.stringify({ error: "not-found" }));
});

const server = new WebSocketServer({ server: httpServer, maxPayload: MESSAGE_CAP });

server.on("connection", (socket) => {
  socket.on("message", (raw) => {
    let message;
    try {
      message = JSON.parse(raw.toString());
    } catch {
      return send(socket, { type: "error", code: "invalid-json" });
    }

    if (message.type === "room.list") {
      return send(socket, { type: "room.list", rooms: listPublicRooms() });
    }

    if (message.type === "room.join") {
      const roomId = String(message.room ?? "").slice(0, 64);
      if (!roomId) return send(socket, { type: "error", code: "room-required" });
      const room = rooms.get(roomId) ?? {
        peers: new Set(),
        approved: false,
        hostDevice: null,
        hostEndpoint: null,
        webrtc: false,
      };
      if (room.peers.size >= MAX_PEERS) {
        return send(socket, { type: "error", code: "room-full" });
      }
      socket.room = roomId;
      socket.role = message.role === "host" ? "host" : "guest";
      if (socket.role === "host") {
        room.hostDevice = message.device ?? room.hostDevice;
        room.hostEndpoint = message.hostEndpoint ?? room.hostEndpoint;
        room.webrtc = message.webrtc !== false;
        room.approved = false;
      }
      room.peers.add(socket);
      rooms.set(roomId, room);
      send(socket, {
        type: "room.joined",
        room: roomId,
        role: socket.role,
        peers: room.peers.size,
        hostDevice: room.hostDevice,
        hostEndpoint: room.hostEndpoint,
      });
      broadcast(room, { type: "peer.joined", role: socket.role }, socket);
      return;
    }

    const room = roomOf(socket);
    if (!room) return send(socket, { type: "error", code: "not-in-room" });

    if (message.type === "pair.request" && socket.role === "guest") {
      broadcast(
        room,
        {
          type: "pair.request",
          pin: String(message.pin ?? ""),
          route: message.route ?? "lan",
          guestName: String(message.guestName ?? "Web Client"),
        },
        socket,
      );
      return;
    }

    if (message.type === "pair.approve" && socket.role === "host") {
      room.approved = true;
      broadcast(room, { type: "pair.approved" }, socket);
      return;
    }

    if (message.type === "pair.reject" && socket.role === "host") {
      room.approved = false;
      broadcast(room, { type: "pair.rejected", reason: String(message.reason ?? "Rejected by host") }, socket);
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

httpServer.listen(PORT, "0.0.0.0", () => {
  console.log(`NEXUS signaling relay listening on ws://0.0.0.0:${PORT} (HTTP /health, /rooms)`);
});
