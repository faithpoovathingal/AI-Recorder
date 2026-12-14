package com.faithpoovathingal.airecorder.ui.theme

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color

// Brand — purple is the accent, not the whole palette
val Purple = Color(0xFF8B5CF6)
val PurpleDeep = Color(0xFF7C3AED)
val PurpleGlow = Color(0xFFA78BFA)

data class Accent(
    val key: String,
    val label: String,
    val base: Color,
    val glow: Color,
    val deep: Color,
    val onAccent: Color,
)

val PurpleAccent = Accent("purple", "Purple", Purple, PurpleGlow, PurpleDeep, Color.White)
val BlueAccent = Accent("blue", "Blue", Color(0xFF3B82F6), Color(0xFF60A5FA), Color(0xFF2563EB), Color.White)
val TealAccent = Accent("teal", "Teal", Color(0xFF2DD4BF), Color(0xFF5EEAD4), Color(0xFF14B8A6), Color(0xFF06201D))
val EmeraldAccent = Accent("emerald", "Emerald", Color(0xFF34D399), Color(0xFF6EE7B7), Color(0xFF10B981), Color(0xFF052016))
val AmberAccent = Accent("amber", "Amber", Color(0xFFF59E0B), Color(0xFFFBBF24), Color(0xFFD97706), Color(0xFF231400))
val RoseAccent = Accent("rose", "Rose", Color(0xFFFB7185), Color(0xFFFDA4AF), Color(0xFFF43F5E), Color(0xFF2B070D))

val Accents = listOf(PurpleAccent, BlueAccent, TealAccent, EmeraldAccent, AmberAccent, RoseAccent)
val DefaultAccent = PurpleAccent

fun accentFor(key: String?): Accent = Accents.firstOrNull { it.key == key } ?: DefaultAccent

val LocalAccent = staticCompositionLocalOf { DefaultAccent }
val LocalIsDarkTheme = staticCompositionLocalOf { true }

// Dark palette
val DarkBackground = Color(0xFF070708)
val DarkSurface = Color(0xFF141417)
val DarkSurfaceElevated = Color(0xFF29292F)
val DarkOutline = Color(0xFF242428)
val DarkTextPrimary = Color(0xFFF0F0F0)
val DarkTextSecondary = Color(0xFFA0A0A0)

// Light palette
val LightBackground = Color(0xFFF6F7FB)
val LightSurface = Color(0xFFFFFFFF)
val LightSurfaceElevated = Color(0xFFEBEBF2)
val LightOutline = Color(0xFFDADAE3)
val LightTextPrimary = Color(0xFF121217)
val LightTextSecondary = Color(0xFF5C5C69)

// Reactive theme tokens updated by AIRecorderTheme so Dark & Light modes work seamlessly everywhere
var Background by mutableStateOf(DarkBackground)
var Surface by mutableStateOf(DarkSurface)
var SurfaceElevated by mutableStateOf(DarkSurfaceElevated)
var Outline by mutableStateOf(DarkOutline)
var TextPrimary by mutableStateOf(DarkTextPrimary)
var TextSecondary by mutableStateOf(DarkTextSecondary)

// Functional — consistent meaning across every screen
val DownloadGreen = Color(0xFF10B981)
val ShareBlue = Color(0xFF3B82F6)
val VocalsAmber = Color(0xFFF59E0B)
val InstrumentalTeal = Color(0xFF14B8A6)
val RemainderYellow = Color(0xFFD4C24A)
val Warning = Color(0xFFEF4444)

// Brand red for YouTube / recording affordances
val YouTubeRed = Color(0xFFF0312E)
