// Real local NEXUS Host Agent.
// Registers this machine on the signaling relay, enforces PIN pairing via
// @nexus/protocol, and serves real terminal execution, SHA-256 verified file
// transfers, clipboard sync, input tracking, and live host telemetry over
// 16-byte framed binary channels.

import crypto from "node:crypto";
import { spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { WebSocket, WebSocketServer } from "../signaling/node_modules/ws/index.js";
import {
  CHANNEL,
  FLAG,
  FrameDecoder,
  OPCODE,
  PairingPolicy,
  derivePairingPin,
  encodeFrame,
} from "./.protocol.mjs";

const SIGNALING_URL = process.env.NEXUS_SIGNALING_URL ?? "ws://127.0.0.1:8787";
const HOST_PORT = Number(process.env.NEXUS_HOST_PORT ?? 8788);
const RECEIVED_DIR = path.resolve(process.cwd(), ".nexus-received");
fs.mkdirSync(RECEIVED_DIR, { recursive: true });

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function detectLocalIp() {
  const nets = os.networkInterfaces();
  for (const entries of Object.values(nets)) {
    for (const entry of entries ?? []) {
      if (entry.family === "IPv4" && !entry.internal) {
        return entry.address;
      }
    }
  }
  return "127.0.0.1";
}

function detectPlatform() {
  if (process.platform === "darwin") return "macos";
  if (process.platform === "win32") return "windows";
  return "linux";
}

const hostSecret = crypto.randomBytes(32);
let pairingCounter = 1;
const pairingPolicy = new PairingPolicy();

async function currentPin() {
  return derivePairingPin(hostSecret, pairingCounter, { digits: 6 });
}

const hostname = os.hostname();
const localIp = detectLocalIp();
const deviceId = `nxs-${crypto.createHash("sha256").update(hostname).digest("hex").slice(0, 4).toUpperCase()}-${crypto
  .createHash("sha256")
  .update(localIp)
  .digest("hex")
  .slice(0, 4)
  .toUpperCase()}`;

const fingerprint = crypto
  .createHash("sha256")
  .update(`nexus-cert|${hostname}|${deviceId}`)
  .digest("hex")
  .toUpperCase()
  .match(/.{2}/g)
  .slice(0, 16)
  .join(":");

const DEVICE = {
  id: deviceId,
  name: `${hostname} (Live Host)`,
  platform: detectPlatform(),
  kind: "desktop",
  os: `${os.type()} ${os.release()}`,
  arch: os.arch(),
  address: localIp,
  online: true,
  lastActive: "Live now",
  fingerprint,
  tags: ["LAN", "Live Host"],
  capabilities: {
    capture: true,
    input: true,
    audio: false,
    terminal: true,
    wakeOnLan: false,
    codecs: ["h264", "h265"],
    maxWidth: 1920,
    maxHeight: 1080,
  },
};

const TARGETS = [
  { id: "disp-1", kind: "display", name: "Host Display 1", width: 1920, height: 1080, primary: true, scaleFactor: 1 },
  { id: "win-shell", kind: "window", name: "Host Shell · bash", width: 1440, height: 900, app: "bash" },
  { id: "win-files", kind: "window", name: "Received Files", width: 1280, height: 800, app: "nexus-host" },
];

let hostClipboard = `NEXUS Live Host ready on ${hostname} (${localIp})`;
let activeTargetId = TARGETS[0].id;
let lastPointer = { x: 0.5, y: 0.5, buttons: 0 };
let lastKey = "";

function sendFrame(ws, channel, payloadObj, opcode = OPCODE.DATA, flags = FLAG.LAST, seq = 0) {
  if (ws.readyState !== WebSocket.OPEN) return;
  const payload =
    payloadObj instanceof Uint8Array
      ? payloadObj
      : encoder.encode(typeof payloadObj === "string" ? payloadObj : JSON.stringify(payloadObj));
  const frame = encodeFrame({ channel, opcode, flags, seq, payload });
  ws.send(frame);
}

function systemTelemetry() {
  const totalMem = os.totalmem();
  const freeMem = os.freemem();
  const usedPct = Math.round(((totalMem - freeMem) / totalMem) * 100);
  const load1 = os.loadavg()[0] ?? 0;
  const cpuPct = Math.min(100, Math.round((load1 / Math.max(1, os.cpus().length)) * 100));
  return {
    type: "host.telemetry",
    hostname,
    uptimeSec: Math.round(os.uptime()),
    cpuPct,
    memUsedPct: usedPct,
    freeMemMb: Math.round(freeMem / (1024 * 1024)),
    totalMemMb: Math.round(totalMem / (1024 * 1024)),
    load1: Number(load1.toFixed(2)),
    targetId: activeTargetId,
    pointer: lastPointer,
    lastKey,
    receivedCount: fs.readdirSync(RECEIVED_DIR).length,
    timestamp: Date.now(),
  };
}

// Track active file transfers per socket
const httpServer = http.createServer(async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") {
    res.writeHead(204);
    res.end();
    return;
  }

  if (req.url === "/status") {
    const pin = await currentPin();
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(
      JSON.stringify({
        ok: true,
        device: DEVICE,
        targets: TARGETS,
        pin,
        receivedDir: RECEIVED_DIR,
        telemetry: systemTelemetry(),
      }),
    );
    return;
  }

  res.writeHead(404, { "Content-Type": "application/json" });
  res.end(JSON.stringify({ error: "not-found" }));
});

const wss = new WebSocketServer({ server: httpServer, maxPayload: 2 * 1024 * 1024 });

wss.on("connection", (ws) => {
  let paired = false;
  let cwd = process.cwd();
  const frameDecoder = new FrameDecoder();
  const pendingFiles = new Map();

  const telemetryTimer = setInterval(() => {
    if (paired) {
      sendFrame(ws, CHANNEL.CONTROL, systemTelemetry());
    }
  }, 1000);

  ws.on("message", async (raw, isBinary) => {
    if (!isBinary) {
      let msg;
      try {
        msg = JSON.parse(raw.toString());
      } catch {
        return;
      }

      if (msg.type === "pair.auth") {
        const check = pairingPolicy.canAttempt(Date.now());
        if (!check.allowed) {
          ws.send(
            JSON.stringify({
              type: "pair.result",
              ok: false,
              reason: `Too many failed attempts. Retry in ${Math.ceil(check.waitMs / 1000)}s.`,
              waitMs: check.waitMs,
            }),
          );
          return;
        }
        const expected = await currentPin();
        const provided = String(msg.pin ?? "").trim();
        if (provided === expected) {
          pairingPolicy.recordSuccess();
          paired = true;
          ws.send(
            JSON.stringify({
              type: "pair.result",
              ok: true,
              device: DEVICE,
              targets: TARGETS,
              cwd,
            }),
          );
          sendFrame(ws, CHANNEL.CONTROL, systemTelemetry());
        } else {
          const failure = pairingPolicy.recordFailure(Date.now());
          ws.send(
            JSON.stringify({
              type: "pair.result",
              ok: false,
              reason: failure.locked
                ? `PIN locked for ${Math.ceil(failure.waitMs / 1000)}s`
                : `Invalid PIN (${failure.attempts}/5 attempts)`,
              waitMs: failure.waitMs,
            }),
          );
        }
      }
      return;
    }

    if (!paired) {
      sendFrame(ws, CHANNEL.CONTROL, { type: "error", reason: "not-paired" }, OPCODE.ERROR);
      return;
    }

    const bytes = new Uint8Array(raw);
    frameDecoder.push(bytes);

    for (const frame of frameDecoder.read()) {
      if (frame.channel === CHANNEL.TERMINAL) {
        const cmdMsg = JSON.parse(decoder.decode(frame.payload));
        if (cmdMsg.type === "exec") {
          const command = String(cmdMsg.command ?? "").trim();
          if (!command) continue;

          // Handle `cd` locally so cwd persists across commands
          if (command === "cd" || command.startsWith("cd ")) {
            const target = command.slice(2).trim() || os.homedir();
            const resolved = path.resolve(cwd, target);
            if (fs.existsSync(resolved) && fs.statSync(resolved).isDirectory()) {
              cwd = resolved;
              sendFrame(ws, CHANNEL.TERMINAL, { type: "output", lines: [], cwd, exitCode: 0 });
            } else {
              sendFrame(ws, CHANNEL.TERMINAL, {
                type: "output",
                lines: [`cd: no such directory: ${target}`],
                cwd,
                exitCode: 1,
              });
            }
            continue;
          }

          const shell = process.platform === "win32" ? "powershell.exe" : "/bin/bash";
          const shellArgs = process.platform === "win32" ? ["-Command", command] : ["-lc", command];
          const child = spawn(shell, shellArgs, { cwd, env: process.env });
          let out = "";
          let err = "";
          child.stdout.on("data", (chunk) => {
            out += chunk.toString();
          });
          child.stderr.on("data", (chunk) => {
            err += chunk.toString();
          });
          child.on("close", (code) => {
            const combined = [out, err].filter(Boolean).join("\n").replace(/\r\n/g, "\n");
            const lines = combined ? combined.split("\n").filter((_, idx, arr) => !(idx === arr.length - 1 && arr[idx] === "")) : [];
            sendFrame(ws, CHANNEL.TERMINAL, { type: "output", lines, cwd, exitCode: code ?? 0 });
          });
        }
      } else if (frame.channel === CHANNEL.CLIPBOARD) {
        const clip = JSON.parse(decoder.decode(frame.payload));
        if (clip.type === "set") {
          hostClipboard = String(clip.text ?? "");
          sendFrame(ws, CHANNEL.CLIPBOARD, { type: "ack", syncedAt: Date.now() });
        } else if (clip.type === "get") {
          sendFrame(ws, CHANNEL.CLIPBOARD, { type: "value", text: hostClipboard, syncedAt: Date.now() });
        }
      } else if (frame.channel === CHANNEL.FILE) {
        // File control header or raw chunk
        if (frame.opcode === OPCODE.OPEN) {
          const meta = JSON.parse(decoder.decode(frame.payload));
          pendingFiles.set(meta.id, {
            id: meta.id,
            name: path.basename(String(meta.name || "upload.bin")),
            size: Number(meta.size || 0),
            expectedHash: meta.sha256 ? String(meta.sha256) : null,
            chunks: [],
            receivedBytes: 0,
          });
        } else if (frame.opcode === OPCODE.DATA) {
          // Payload format: 36-byte transfer id header or JSON; we use "<id>\n" prefix
          const sep = frame.payload.indexOf(10); // '\n'
          if (sep > 0) {
            const id = decoder.decode(frame.payload.subarray(0, sep));
            const chunk = frame.payload.subarray(sep + 1);
            const entry = pendingFiles.get(id);
            if (entry) {
              entry.chunks.push(Buffer.from(chunk));
              entry.receivedBytes += chunk.byteLength;
              sendFrame(ws, CHANNEL.FILE, {
                type: "progress",
                id,
                receivedBytes: entry.receivedBytes,
                totalBytes: entry.size,
              });
              if (frame.flags & FLAG.LAST) {
                const full = Buffer.concat(entry.chunks);
                const actualHash = crypto.createHash("sha256").update(full).digest("hex");
                const destPath = path.join(RECEIVED_DIR, entry.name);
                fs.writeFileSync(destPath, full);
                pendingFiles.delete(id);
                sendFrame(
                  ws,
                  CHANNEL.FILE,
                  {
                    type: "verified",
                    id,
                    name: entry.name,
                    size: full.byteLength,
                    sha256: actualHash,
                    verified: !entry.expectedHash || entry.expectedHash === actualHash,
                    savedPath: destPath,
                  },
                  OPCODE.ACK,
                );
              }
            }
          }
        }
      } else if (frame.channel === CHANNEL.INPUT) {
        const input = JSON.parse(decoder.decode(frame.payload));
        if (input.kind === "pointer" && typeof input.x === "number" && typeof input.y === "number") {
          lastPointer = { x: input.x, y: input.y, buttons: input.buttons ?? 0 };
        } else if (input.kind === "key" && input.key) {
          lastKey = String(input.key);
        }
      } else if (frame.channel === CHANNEL.CONTROL) {
        const ctrl = JSON.parse(decoder.decode(frame.payload));
        if (ctrl.type === "ping") {
          sendFrame(ws, CHANNEL.CONTROL, { type: "pong", t: ctrl.t, serverTime: Date.now() });
        } else if (ctrl.type === "target.select" && ctrl.targetId) {
          activeTargetId = String(ctrl.targetId);
          sendFrame(ws, CHANNEL.CONTROL, systemTelemetry());
        }
      }
    }
  });

  ws.on("close", () => {
    clearInterval(telemetryTimer);
  });
});

// Register with the signaling relay so the web client discovers this host automatically
function connectSignaling() {
  const sig = new WebSocket(SIGNALING_URL);
  sig.on("open", () => {
    sig.send(
      JSON.stringify({
        type: "room.join",
        room: DEVICE.id,
        role: "host",
        device: DEVICE,
        hostEndpoint: `ws://127.0.0.1:${HOST_PORT}`,
        webrtc: false,
      }),
    );
  });
  sig.on("message", async (raw) => {
    let msg;
    try {
      msg = JSON.parse(raw.toString());
    } catch {
      return;
    }
    if (msg.type === "pair.request") {
      const expected = await currentPin();
      if (String(msg.pin ?? "").trim() === expected) {
        sig.send(JSON.stringify({ type: "pair.approve" }));
      } else {
        sig.send(JSON.stringify({ type: "pair.reject", reason: "Invalid pairing PIN" }));
      }
    }
  });
  sig.on("close", () => {
    setTimeout(connectSignaling, 3000);
  });
  sig.on("error", () => {
    // Signaling relay may still be starting; retry on close
  });
}

httpServer.listen(HOST_PORT, "0.0.0.0", async () => {
  const pin = await currentPin();
  console.log(`NEXUS Live Host listening on ws://0.0.0.0:${HOST_PORT} (device ${DEVICE.id})`);
  console.log(`NEXUS Live Host Pairing PIN: ${pin}`);
  console.log(`NEXUS Received files directory: ${RECEIVED_DIR}`);
  connectSignaling();
});
