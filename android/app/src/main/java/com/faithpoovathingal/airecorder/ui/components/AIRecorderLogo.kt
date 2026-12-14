package com.faithpoovathingal.airecorder.ui.components

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.faithpoovathingal.airecorder.ui.theme.LocalAccent
import com.faithpoovathingal.airecorder.ui.theme.TextPrimary

@Composable
fun AIRecorderLogo(modifier: Modifier = Modifier, showText: Boolean = true) {
    val accent = LocalAccent.current

    Row(
        modifier = modifier,
        verticalAlignment = Alignment.CenterVertically,
    ) {
        // AI Soundwave & Mic icon
        Canvas(modifier = Modifier.size(34.dp)) {
            val w = size.width
            val h = size.height

            val gradient = Brush.linearGradient(
                colors = listOf(accent.glow, accent.base, accent.deep),
                start = Offset(0f, 0f),
                end = Offset(w, h),
            )

            // Dynamic Audio Bars (left to right)
            val barW = w * 0.12f
            val r = CornerRadius(barW / 2f, barW / 2f)

            // Bar 1 (short)
            drawRoundRect(
                brush = gradient,
                topLeft = Offset(w * 0.08f, h * 0.32f),
                size = Size(barW, h * 0.36f),
                cornerRadius = r,
            )

            // Bar 2 (medium)
            drawRoundRect(
                brush = gradient,
                topLeft = Offset(w * 0.28f, h * 0.18f),
                size = Size(barW, h * 0.64f),
                cornerRadius = r,
            )

            // Center Bar (tallest - AI core)
            drawRoundRect(
                brush = gradient,
                topLeft = Offset(w * 0.48f, h * 0.05f),
                size = Size(barW, h * 0.90f),
                cornerRadius = r,
            )

            // Bar 4 (medium)
            drawRoundRect(
                brush = gradient,
                topLeft = Offset(w * 0.68f, h * 0.22f),
                size = Size(barW, h * 0.56f),
                cornerRadius = r,
            )

            // Bar 5 (short)
            drawRoundRect(
                brush = gradient,
                topLeft = Offset(w * 0.88f, h * 0.38f),
                size = Size(barW, h * 0.24f),
                cornerRadius = r,
            )
        }

        if (showText) {
            Spacer(Modifier.width(10.dp))
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(
                    "AI",
                    fontSize = 20.sp,
                    fontWeight = FontWeight.ExtraBold,
                    color = accent.base,
                    letterSpacing = 0.5.sp,
                )
                Spacer(Modifier.width(4.dp))
                Text(
                    "Recorder",
                    fontSize = 20.sp,
                    fontWeight = FontWeight.Bold,
                    color = TextPrimary,
                    letterSpacing = 0.5.sp,
                )
            }
        }
    }
}
