package dev.nexus.mobile.net

import java.io.ByteArrayOutputStream
import java.nio.ByteBuffer
import java.nio.ByteOrder
import javax.crypto.Mac
import javax.crypto.spec.SecretKeySpec

/**
 * Shared wire format. Byte-for-byte compatible with shared-protocol/src/framing.ts
 * and src-tauri/crates/nexus-protocol/src/framing.rs.
 *
 * header: magic u16 | version u8 | channel u8 | flags u8 | opcode u8 |
 *         reserved u16 | seq u32 | payloadLen u32  (16 bytes, big endian)
 */
object NexusFrame {
    const val MAGIC = 0x4E58
    const val VERSION = 1
    const val HEADER_SIZE = 16
    const val MAX_PAYLOAD = 1024 * 1024
    const val DEFAULT_MTU = 16 * 1024

    object Channel {
        const val VIDEO = 0
        const val AUDIO = 1
        const val INPUT = 2
        const val FILE = 3
        const val CLIPBOARD = 4
        const val TERMINAL = 5
        const val CONTROL = 6
    }

    object Flags {
        const val LAST = 1
        const val KEYFRAME = 2
        const val RESET = 4
    }

    data class Header(
        val channel: Int,
        val flags: Int,
        val opcode: Int,
        val seq: Long,
        val payloadLength: Int,
    )

    fun header(channel: Int, flags: Int, opcode: Int, seq: Long, payloadLength: Int): ByteArray {
        require(payloadLength in 0..MAX_PAYLOAD) { "payload too large" }
        return ByteBuffer.allocate(HEADER_SIZE).order(ByteOrder.BIG_ENDIAN).apply {
            putShort(MAGIC.toShort())
            put(VERSION.toByte())
            put(channel.toByte())
            put(flags.toByte())
            put(opcode.toByte())
            putShort(0)
            putInt(seq.toInt())
            putInt(payloadLength)
        }.array()
    }

    fun frame(channel: Int, flags: Int, opcode: Int, seq: Long, payload: ByteArray): ByteArray {
        require(payload.size <= MAX_PAYLOAD) { "payload too large" }
        val out = ByteArrayOutputStream(HEADER_SIZE + payload.size)
        out.write(header(channel, flags, opcode, seq, payload.size))
        out.write(payload)
        return out.toByteArray()
    }

    fun parse(bytes: ByteArray): Header? {
        if (bytes.size < HEADER_SIZE) return null
        val buffer = ByteBuffer.wrap(bytes).order(ByteOrder.BIG_ENDIAN)
        if (buffer.short.toInt() and 0xFFFF != MAGIC) return null
        if (buffer.get().toInt() and 0xFF != VERSION) return null
        val channel = buffer.get().toInt() and 0xFF
        val flags = buffer.get().toInt() and 0xFF
        val opcode = buffer.get().toInt() and 0xFF
        buffer.short // reserved
        val seq = buffer.int.toLong() and 0xFFFF_FFFFL
        val payloadLength = buffer.int
        if (payloadLength < 0 || payloadLength > MAX_PAYLOAD) return null
        return Header(channel, flags, opcode, seq, payloadLength)
    }
}

object Pairing {
    /** HMAC-SHA256(secret, "nexus-pair|v1|" + counter BE64), first 4 bytes BE mod 10^digits. */
    fun derivePin(secret: ByteArray, counter: Long, digits: Int = 6): String {
        require(digits in 4..8) { "digits out of range" }
        val mac = Mac.getInstance("HmacSHA256").apply { init(SecretKeySpec(secret, "HmacSHA256")) }
        val prefix = "nexus-pair|v1|".toByteArray(Charsets.UTF_8)
        val message = ByteBuffer.allocate(prefix.size + 8).order(ByteOrder.BIG_ENDIAN).apply {
            put(prefix)
            putLong(counter)
        }.array()
        val digest = mac.doFinal(message)
        val value = ((digest[0].toInt() and 0xFF).toLong() shl 24) or
            ((digest[1].toInt() and 0xFF).toLong() shl 16) or
            ((digest[2].toInt() and 0xFF).toLong() shl 8) or
            (digest[3].toInt() and 0xFF).toLong()
        val modulus = generateSequence(1L) { it * 10 }.take(digits + 1).last()
        return (value % modulus).toString().padStart(digits, '0')
    }
}

object WakeOnLan {
    fun packet(mac: String, secureOn: String? = null): ByteArray {
        val bytes = parseMac(mac)
        val out = ByteArrayOutputStream(6 + 16 * 6 + (secureOn?.let { 6 } ?: 0))
        repeat(6) { out.write(0xFF) }
        repeat(16) { out.write(bytes) }
        if (secureOn != null) out.write(parseMac(secureOn))
        return out.toByteArray()
    }

    fun parseMac(mac: String): ByteArray {
        val parts = mac.replace("-", ":").split(":")
        require(parts.size == 6) { "invalid MAC" }
        return parts.map { part ->
            require(part.length == 2) { "invalid MAC" }
            part.toInt(16).toByte()
        }.toByteArray()
    }
}
