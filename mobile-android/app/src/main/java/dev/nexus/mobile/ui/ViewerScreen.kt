package dev.nexus.mobile.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import dev.nexus.mobile.Session
import dev.nexus.mobile.ui.theme.*

@Composable
fun ViewerScreen(session: Session, onDisconnect: () -> Unit) {
    Column(
        Modifier.fillMaxSize().background(Base).padding(12.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            Column(Modifier.weight(1f)) {
                Text(session.device.name, color = Ink, fontWeight = FontWeight.SemiBold, fontSize = 15.sp)
                Text("${session.device.platform} · ${session.route}", color = Muted, fontSize = 11.sp)
            }
            Text("Connected", color = Ok, fontSize = 10.5.sp)
            Text("Display 1 ▾", color = Ink, fontSize = 11.sp)
        }

        Box(
            Modifier.fillMaxWidth().weight(1f).background(Panel, RoundedCornerShape(16.dp)).border(1.dp, Line, RoundedCornerShape(16.dp)),
            contentAlignment = Alignment.Center,
        ) {
            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                Text("▭", color = Accent, fontSize = 30.sp)
                Text("Remote Display", color = Ink, fontWeight = FontWeight.SemiBold, fontSize = 14.sp)
                Text("1920 × 1080 · 60 FPS target", color = Muted, fontSize = 11.sp)
            }
        }

        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
            Text("Latency: 12 ms", color = Muted, fontSize = 11.sp)
            Text("1080p • H.265 • 58 FPS", color = Muted, fontSize = 11.sp)
        }

        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            listOf("Keyboard", "Mouse", "Audio", "Fullscreen").forEach { label ->
                Box(
                    Modifier.weight(1f).height(58.dp)
                        .background(Accent.copy(alpha = 0.12f), RoundedCornerShape(12.dp))
                        .border(1.dp, Accent.copy(alpha = 0.4f), RoundedCornerShape(12.dp)),
                    contentAlignment = Alignment.Center,
                ) { Text(label, color = Ink, fontSize = 11.5.sp) }
            }
        }

        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            listOf("Clipboard", "Terminal", "Files", "Record").forEach { label ->
                AssistChip(onClick = {}, label = { Text(label, fontSize = 11.sp) })
            }
        }

        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            Text("🔒 Secure encrypted session", color = Muted, fontSize = 11.sp)
            Spacer(Modifier.weight(1f))
            TextButton(onClick = onDisconnect) {
                Text("Disconnect", color = Danger, fontSize = 11.5.sp)
            }
        }
    }
}
