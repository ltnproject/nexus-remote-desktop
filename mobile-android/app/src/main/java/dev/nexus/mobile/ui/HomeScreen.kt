package dev.nexus.mobile.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import dev.nexus.mobile.Device
import dev.nexus.mobile.ui.theme.*

@Composable
fun HomeScreen(devices: List<Device>, onConnect: (Device) -> Unit) {
    var query by remember { mutableStateOf("") }
    var error by remember { mutableStateOf<String?>(null) }

    LazyColumn(
        modifier = Modifier.fillMaxSize().background(Base),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        item { TopBar() }
        item {
            Column {
                Text(Greeting.current(), color = Ink, fontSize = 28.sp, fontWeight = FontWeight.Bold)
                Text("Your devices are ready when you are.", color = Muted, fontSize = 13.sp)
            }
        }
        item {
            Card(colors = CardDefaults.cardColors(containerColor = Panel), shape = RoundedCornerShape(16.dp)) {
                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("Quick Connect", color = Ink, fontWeight = FontWeight.SemiBold, fontSize = 14.sp)
                    Text("Enter a device ID, LAN IP or Tailscale IP.", color = Muted, fontSize = 12.sp)
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Box(
                            Modifier.weight(1f).height(44.dp)
                                .background(Base, RoundedCornerShape(12.dp))
                                .border(1.dp, Line, RoundedCornerShape(12.dp))
                                .padding(horizontal = 12.dp),
                            contentAlignment = Alignment.CenterStart,
                        ) {
                            BasicTextField(
                                value = query,
                                onValueChange = { query = it; error = null },
                                textStyle = androidx.compose.ui.text.TextStyle(color = Ink, fontSize = 13.sp),
                                singleLine = true,
                                decorationBox = { inner ->
                                    if (query.isEmpty()) Text("nxs-7F3A-21C9 or 192.168.1.42", color = Muted, fontSize = 13.sp)
                                    inner()
                                },
                            )
                        }
                        Button(
                            onClick = {
                                val match = devices.firstOrNull {
                                    it.id.equals(query.trim(), true) || it.address == query.trim()
                                }
                                if (match == null) error = "No paired device matches that ID or address."
                                else if (!match.online) error = "${match.name} is offline. Try Wake-on-LAN."
                                else onConnect(match)
                            },
                            modifier = Modifier.size(44.dp),
                            shape = RoundedCornerShape(12.dp),
                            colors = ButtonDefaults.buttonColors(containerColor = Accent),
                            contentPadding = PaddingValues(0.dp),
                        ) { Text("→", fontSize = 18.sp) }
                    }
                    if (error != null) Text(error!!, color = Danger, fontSize = 11.5.sp)
                }
            }
        }
        item { Text("My Devices", color = Ink, fontWeight = FontWeight.SemiBold, fontSize = 14.sp) }
        items(devices) { device -> DeviceRow(device, onConnect) }
    }
}

@Composable
private fun TopBar() {
    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
        Box(
            Modifier.size(36.dp).background(Accent, RoundedCornerShape(11.dp)),
            contentAlignment = Alignment.Center,
        ) { Text("▭", color = Color.White, fontSize = 16.sp) }
        Text("NEXUS", color = Ink, fontSize = 18.sp, fontWeight = FontWeight.SemiBold)
        Spacer(Modifier.weight(1f))
        Text("Online", color = Ok, fontSize = 11.sp)
    }
}

@Composable
private fun DeviceRow(device: Device, onConnect: (Device) -> Unit) {
    Column(
        Modifier.fillMaxWidth().background(Panel, RoundedCornerShape(16.dp)).border(1.dp, Line, RoundedCornerShape(16.dp)).padding(14.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        Text(device.name, color = Ink, fontWeight = FontWeight.SemiBold, fontSize = 14.sp)
        Text("${device.platform} · ${device.address}", color = Muted, fontSize = 11.5.sp)
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Text(if (device.online) "Online" else "Offline", color = if (device.online) Ok else Muted, fontSize = 10.5.sp)
            Text("Last active: ${device.lastActive}", color = Muted, fontSize = 10.5.sp)
        }
        Button(
            onClick = { onConnect(device) },
            enabled = device.online,
            modifier = Modifier.fillMaxWidth().height(40.dp),
            shape = RoundedCornerShape(12.dp),
            colors = ButtonDefaults.buttonColors(containerColor = Ink, contentColor = Base, disabledContainerColor = Color.White.copy(alpha = 0.04f), disabledContentColor = Muted),
        ) { Text(if (device.online) "Connect" else "Wake device", fontSize = 12.5.sp) }
    }
}

object Greeting {
    fun current(hour: Int = java.time.LocalTime.now().hour): String = when (hour) {
        in 5..11 -> "Good morning."
        in 12..17 -> "Good afternoon."
        else -> "Good evening."
    }
}
