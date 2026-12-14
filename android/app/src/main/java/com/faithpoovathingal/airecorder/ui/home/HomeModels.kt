package com.faithpoovathingal.airecorder.ui.home

import com.faithpoovathingal.airecorder.data.library.LibraryItem
import com.faithpoovathingal.airecorder.data.library.LibraryType
import com.faithpoovathingal.airecorder.ui.formatClock
import com.faithpoovathingal.airecorder.ui.relativeTime

// What was produced from a source clip — drives badge label and accent colour
enum class ProcessType(val label: String) {
    TRANSCRIPT_DONE("Transcript Done ✓"),
    RECORDING("Interview"),
    MIUI_RECORDING("MIUI Recorder"),
    AUDIO_SPLIT("Audio Split"),
    VOCAL_REMOVAL("Vocal Split"),
    EXTRACTION("YouTube Audio"),
}

// UI model for a Recents row; duration and timeAgo arrive pre-formatted for now
data class RecentAudio(
    val id: String,
    val title: String,
    val duration: String,
    val timeAgo: String,
    val type: ProcessType,
    val filePath: String = id,
    val hasTranscript: Boolean = false,
)

// Map a stored library item to the Recents/Library row model
fun LibraryItem.toRecentAudio(): RecentAudio = RecentAudio(
    id = id,
    title = title.ifBlank { "Audio" },
    duration = formatClock(durationMs),
    timeAgo = relativeTime(createdAt),
    type = if (type == LibraryType.EXTRACTION) ProcessType.EXTRACTION else ProcessType.VOCAL_REMOVAL,
)
