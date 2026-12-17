package dev.nexus.mobile.ui.theme

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

val Base = Color(0xFF0B1020)
val Panel = Color(0xFF141B2D)
val Line = Color(0xFF1F2937)
val Accent = Color(0xFF6366F1)
val Ok = Color(0xFF34D399)
val Danger = Color(0xFFF87171)
val Ink = Color(0xFFE7EAF3)
val Muted = Color(0xFF8B95AC)

private val scheme = darkColorScheme(
    primary = Accent,
    background = Base,
    surface = Panel,
    onBackground = Ink,
    onSurface = Ink,
    error = Danger,
)

@Composable
fun NexusTheme(content: @Composable () -> Unit) {
    MaterialTheme(colorScheme = if (isSystemInDarkTheme()) scheme else scheme, content = content)
}
