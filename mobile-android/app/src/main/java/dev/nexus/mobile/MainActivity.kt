package dev.nexus.mobile

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import dev.nexus.mobile.ui.HomeScreen
import dev.nexus.mobile.ui.ViewerScreen
import dev.nexus.mobile.ui.theme.NexusTheme

data class Device(
    val id: String,
    val name: String,
    val platform: String,
    val address: String,
    val online: Boolean,
    val lastActive: String,
)

data class Session(val device: Device, val route: String)

val demoDevices = listOf(
    Device("nxs-7F3A-21C9", "Gaming PC", "Windows 11 Pro", "192.168.1.42", true, "Now"),
    Device("nxs-2B8D-55E1", "MacBook Neo", "macOS 15.3", "100.84.12.7", true, "2 min ago"),
    Device("nxs-9C14-8A02", "Studio Mini", "macOS 14.7", "192.168.1.87", false, "Yesterday"),
    Device("nxs-4E6B-70FD", "Pixel Fold", "Android 15", "192.168.1.63", true, "5 min ago"),
)

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            NexusTheme {
                var session by remember { mutableStateOf<Session?>(null) }

                Surface(color = Color(0xFF0B1020)) {
                    if (session == null) {
                        HomeScreen(
                            devices = demoDevices,
                            onConnect = { device -> session = Session(device, "LAN") },
                        )
                    } else {
                        ViewerScreen(
                            session = session!!,
                            onDisconnect = { session = null },
                        )
                    }
                }
            }
        }
    }
}
