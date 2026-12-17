package dev.nexus.mobile.net

import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class NexusProtocolTest {
    @Test
    fun headerMatchesSharedLayout() {
        val header = NexusFrame.header(NexusFrame.Channel.INPUT, NexusFrame.Flags.KEYFRAME, 3, 42, 8)
        assertEquals(16, header.size)
        val parsed = NexusFrame.parse(header)!!
        assertEquals(NexusFrame.Channel.INPUT, parsed.channel)
        assertEquals(NexusFrame.Flags.KEYFRAME, parsed.flags)
        assertEquals(3, parsed.opcode)
        assertEquals(42L, parsed.seq)
        assertEquals(8, parsed.payloadLength)
    }

    @Test
    fun rejectsForeignMagicAndTruncatedHeaders() {
        val header = NexusFrame.header(0, 0, 0, 1, 0)
        header[0] = 0
        assertNull(NexusFrame.parse(header))
        assertNull(NexusFrame.parse(ByteArray(8)))
    }

    @Test
    fun magicPacketIsAlwaysOneHundredAndTwoBytes() {
        val packet = WakeOnLan.packet("AA:BB:CC:DD:EE:FF")
        assertEquals(102, packet.size)
        assertArrayEquals(ByteArray(6) { 0xFF.toByte() }, packet.copyOfRange(0, 6))
        assertEquals(0xAA.toByte(), packet[6])
        assertEquals(0xFF.toByte(), packet[101])
    }

    @Test
    fun pinIsStableAndSixDigits() {
        val secret = ByteArray(32) { it.toByte() }
        val first = Pairing.derivePin(secret, 1)
        assertEquals(first, Pairing.derivePin(secret, 1))
        assertEquals(6, first.length)
        assertTrue(first.all { it.isDigit() })
    }
}
