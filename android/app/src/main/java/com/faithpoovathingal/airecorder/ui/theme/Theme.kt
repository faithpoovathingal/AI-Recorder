package com.faithpoovathingal.airecorder.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.remember

@Composable
fun AIRecorderTheme(
    accent: Accent = DefaultAccent,
    darkTheme: Boolean = true,
    content: @Composable () -> Unit,
) {
    if (darkTheme) {
        Background = DarkBackground
        Surface = DarkSurface
        SurfaceElevated = DarkSurfaceElevated
        Outline = DarkOutline
        TextPrimary = DarkTextPrimary
        TextSecondary = DarkTextSecondary
    } else {
        Background = LightBackground
        Surface = LightSurface
        SurfaceElevated = LightSurfaceElevated
        Outline = LightOutline
        TextPrimary = LightTextPrimary
        TextSecondary = LightTextSecondary
    }

    val colorScheme = remember(accent, darkTheme) {
        if (darkTheme) {
            darkColorScheme(
                primary = accent.base,
                onPrimary = accent.onAccent,
                primaryContainer = accent.deep,
                secondary = accent.glow,
                background = DarkBackground,
                onBackground = DarkTextPrimary,
                surface = DarkSurface,
                onSurface = DarkTextPrimary,
                surfaceVariant = DarkSurfaceElevated,
                onSurfaceVariant = DarkTextSecondary,
                outline = DarkOutline,
                error = Warning,
            )
        } else {
            lightColorScheme(
                primary = accent.base,
                onPrimary = accent.onAccent,
                primaryContainer = accent.glow,
                secondary = accent.deep,
                background = LightBackground,
                onBackground = LightTextPrimary,
                surface = LightSurface,
                onSurface = LightTextPrimary,
                surfaceVariant = LightSurfaceElevated,
                onSurfaceVariant = LightTextSecondary,
                outline = LightOutline,
                error = Warning,
            )
        }
    }

    CompositionLocalProvider(
        LocalAccent provides accent,
        LocalIsDarkTheme provides darkTheme,
    ) {
        MaterialTheme(
            colorScheme = colorScheme,
            typography = Typography,
            content = content,
        )
    }
}
