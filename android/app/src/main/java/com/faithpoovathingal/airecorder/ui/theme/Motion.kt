package com.faithpoovathingal.airecorder.ui.theme

import androidx.compose.animation.core.CubicBezierEasing
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateDpAsState
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.composed
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp

/**
 * Material 3 Expressive motion & shape tokens.
 * Exact spring constants from Google's M3 Expressive spec:
 * - Spatial springs move position, size, and shape (Expressive may gently overshoot; Standard is calm).
 * - Effects springs animate color and opacity (damping 1.0f — never overshoot).
 */
object AirMotion {
    val FluidEase = CubicBezierEasing(0.22f, 1f, 0.36f, 1f)
    val SnappyEase = CubicBezierEasing(0.2f, 0f, 0f, 1f)

    // M3E Expressive spatial springs (for focal moments, press morphs, Record pill)
    fun <T> spatialFastExpressive() = spring<T>(dampingRatio = 0.6f, stiffness = 800f)
    fun <T> spatialDefaultExpressive() = spring<T>(dampingRatio = 0.8f, stiffness = 380f)

    // M3E Standard spatial springs (for productivity, reading, settings, lists)
    fun <T> spatialFastStandard() = spring<T>(dampingRatio = 0.9f, stiffness = 1400f)
    fun <T> spatialDefaultStandard() = spring<T>(dampingRatio = 0.9f, stiffness = 700f)

    // M3E Effects springs (color & opacity — zero overshoot)
    fun <T> effectsFast() = spring<T>(dampingRatio = 1.0f, stiffness = 3800f)
    fun <T> effectsDefault() = spring<T>(dampingRatio = 1.0f, stiffness = 1600f)

    // Back-compat aliases used by existing screens
    fun <T> tactileSpring() = spatialFastExpressive<T>()
    fun <T> fluidSpring() = spatialDefaultStandard<T>()

    const val ScreenDurationMs = 300
    const val FadeDurationMs = 200

    fun floatTween(ms: Int = ScreenDurationMs) = tween<Float>(durationMillis = ms, easing = FluidEase)
}

/**
 * M3 Expressive grouped-list corner geometry:
 * outer corners stay generous (20dp), inner seam corners tighten (6dp) with a 2dp gap between rows.
 * Replaces hairline dividers with clean tonal grouping.
 */
fun groupedItemShape(
    index: Int,
    count: Int,
    outer: Dp = 20.dp,
    inner: Dp = 6.dp,
): Shape = when {
    count <= 1 -> RoundedCornerShape(outer)
    index == 0 -> RoundedCornerShape(topStart = outer, topEnd = outer, bottomStart = inner, bottomEnd = inner)
    index == count - 1 -> RoundedCornerShape(topStart = inner, topEnd = inner, bottomStart = outer, bottomEnd = outer)
    else -> RoundedCornerShape(inner)
}

/** Tactile spring press scale without disrupting layout bounds. */
fun Modifier.pressScale(
    interactionSource: MutableInteractionSource,
    pressedScale: Float = 0.965f,
): Modifier = composed {
    val pressed by interactionSource.collectIsPressedAsState()
    val scale by animateFloatAsState(
        targetValue = if (pressed) pressedScale else 1f,
        animationSpec = AirMotion.spatialFastExpressive(),
        label = "air_press_scale",
    )
    graphicsLayer {
        scaleX = scale
        scaleY = scale
    }
}

/** M3 Expressive corner shape morph on press (pill tightens to rounded-rect on tap and springs back). */
@Composable
fun rememberPressMorphShape(
    interactionSource: MutableInteractionSource,
    restingRadius: Dp = 28.dp,
    pressedRadius: Dp = 14.dp,
): Shape {
    val pressed by interactionSource.collectIsPressedAsState()
    val radius by animateDpAsState(
        targetValue = if (pressed) pressedRadius else restingRadius,
        animationSpec = AirMotion.spatialFastExpressive(),
        label = "air_press_morph_radius",
    )
    return RoundedCornerShape(radius)
}
