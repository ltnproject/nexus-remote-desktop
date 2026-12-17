# NEXUS signaling relay

A two-peer WebSocket relay for SDP offer/answer and ICE candidates. It is a
development aid for sessions that cannot reach each other over LAN or Tailscale
directly.

```bash
cd signaling
npm install
PORT=8787 npm start
```

Messages:

| type | direction | notes |
| --- | --- | --- |
| `room.join` | client → relay | `{ room, role: "host" \| "guest" }`, max 2 peers |
| `room.joined` | relay → client | assigned role and peer count |
| `peer.joined` / `peer.left` | relay → peer | presence |
| `pair.approve` | host → relay | unlocks SDP/ICE relay |
| `offer`, `answer`, `ice` | peer → peer | blocked until the host approves |

The relay never sees media, file chunks, clipboard content, or terminal data:
those travel over DTLS-SRTP DataChannels between peers. It does see SDP and ICE
metadata, so run it behind TLS 1.3 (`wss://`) for anything beyond localhost.

The approval-gated room state machine used by the desktop web client lives in
`shared-protocol/src/signaling.ts`; this relay mirrors its externally visible
rules (2 peers, host-only approval, post-approval relaying) in a few hundred
lines instead of importing the TypeScript build.
