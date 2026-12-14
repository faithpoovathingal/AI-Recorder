package com.faithpoovathingal.airecorder.data.audio

import android.content.Context
import android.media.MediaMetadataRetriever
import android.os.Environment
import com.faithpoovathingal.airecorder.ui.formatClock
import java.io.File
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

data class SplitClipFile(
    val name: String,
    val title: String,
    val filePath: String,
    val lastModified: Long,
    val sizeBytes: Long,
    val formattedSize: String,
    val durationMs: Long = 0L,
    val formattedDuration: String = "",
    val mimeType: String,
    val hasTranscript: Boolean = false,
)

data class SplitFolder(
    val name: String,
    val folderPath: String,
    val lastModified: Long,
    val formattedDate: String,
    val clips: List<SplitClipFile>,
    val totalSizeFormatted: String,
    val totalDurationMs: Long = 0L,
    val totalDurationFormatted: String = "",
)

object SplitsRepository {

    private const val PREFS_NAME = "recording_durations_cache"
    private val audioExtensions = setOf("mp3", "m4a", "wav", "aac", "ogg", "opus", "flac")

    private fun mimeForExt(ext: String): String = when (ext.lowercase()) {
        "mp3" -> "audio/mpeg"
        "m4a", "mp4", "aac" -> "audio/mp4"
        "wav" -> "audio/x-wav"
        "ogg" -> "audio/ogg"
        else -> "audio/*"
    }

    private fun naturalClipOrder(name: String): Int {
        val m = Regex("""(\d+)""").find(name)
        return m?.groupValues?.get(1)?.toIntOrNull() ?: Int.MAX_VALUE
    }

    private fun resolveClipDurationMs(context: Context, clip: SplitClipFile): Long {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val key = "${clip.filePath}|${clip.lastModified}|${clip.sizeBytes}"
        val cached = prefs.getLong(key, -1L)
        if (cached > 0L) return cached

        val retriever = MediaMetadataRetriever()
        val duration = try {
            retriever.setDataSource(clip.filePath)
            retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION)?.toLongOrNull() ?: 0L
        } catch (_: Throwable) {
            0L
        } finally {
            runCatching { retriever.release() }
        }

        if (duration > 0L) {
            prefs.edit().putLong(key, duration).apply()
        }
        return duration
    }

    fun resolveFolderDurations(context: Context, folder: SplitFolder): SplitFolder {
        val updatedClips = folder.clips.map { clip ->
            if (clip.durationMs > 0L) {
                clip
            } else {
                val dur = resolveClipDurationMs(context, clip)
                if (dur > 0L) clip.copy(durationMs = dur, formattedDuration = formatClock(dur)) else clip
            }
        }
        val totalDur = updatedClips.sumOf { it.durationMs }
        val totalDurStr = if (totalDur > 0L) formatClock(totalDur) else ""
        return folder.copy(
            clips = updatedClips,
            totalDurationMs = totalDur,
            totalDurationFormatted = totalDurStr,
        )
    }

    fun scanSplitFolders(context: Context): List<SplitFolder> {
        val root = Environment.getExternalStorageDirectory()
        val music = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_MUSIC)

        val baseDirs = listOf(
            File(root, "AI Splitter"),
            File("/storage/emulated/0/AI Splitter"),
            File(music, "AI Splitter"),
            File(music, "AI Recorder/Audio Splits"),
            File(music, "Audio Splitter/Audio Splits"),
            File(music, "AI Recorder/Audio Splits"),
        )

        val dateFormat = SimpleDateFormat("dd MMM yyyy, hh:mm a", Locale.getDefault())
        val results = mutableListOf<SplitFolder>()
        val seenFolderPaths = mutableSetOf<String>()

        for (base in baseDirs) {
            val subDirs = runCatching { base.listFiles() }.getOrNull() ?: continue
            for (dir in subDirs) {
                if (!dir.isDirectory) continue
                val canonical = runCatching { dir.canonicalPath }.getOrDefault(dir.absolutePath)
                if (!seenFolderPaths.add(canonical)) continue

                val rawFiles = runCatching { dir.listFiles() }.getOrNull() ?: continue
                val clips = rawFiles
                    .filter { it.isFile && it.extension.lowercase() in audioExtensions && it.length() > 0 }
                    .sortedWith(compareBy({ naturalClipOrder(it.name) }, { it.name }))
                    .map { f ->
                        val mb = f.length() / (1024.0 * 1024.0)
                        val formattedSize = if (mb >= 1.0) String.format(Locale.US, "%.1f MB", mb) else "${f.length() / 1024} KB"
                        val clipTitle = "${dir.name} - ${f.nameWithoutExtension}"
                        val (docx, pdf) = RecordingsRepository.findTranscriptFiles(clipTitle)
                        val cachedDur = RecordingsRepository.getCachedDurationMs(context, f.absolutePath, f.lastModified(), f.length())
                        val durMs = if (cachedDur > 0L) cachedDur else 0L
                        val durFormatted = if (durMs > 0L) formatClock(durMs) else ""

                        SplitClipFile(
                            name = f.name,
                            title = clipTitle,
                            filePath = f.absolutePath,
                            lastModified = f.lastModified(),
                            sizeBytes = f.length(),
                            formattedSize = formattedSize,
                            durationMs = durMs,
                            formattedDuration = durFormatted,
                            mimeType = mimeForExt(f.extension),
                            hasTranscript = docx != null || pdf != null,
                        )
                    }

                if (clips.isNotEmpty()) {
                    val totalBytes = clips.sumOf { it.sizeBytes }
                    val totalMb = totalBytes / (1024.0 * 1024.0)
                    val totalFormatted = if (totalMb >= 1.0) String.format(Locale.US, "%.1f MB", totalMb) else "${totalBytes / 1024} KB"
                    val latestMod = rawFiles.maxOfOrNull { it.lastModified() } ?: dir.lastModified()
                    val totalDur = clips.sumOf { it.durationMs }
                    val allKnown = clips.all { it.durationMs > 0L }
                    val totalDurStr = if (allKnown && totalDur > 0L) formatClock(totalDur) else ""

                    results.add(
                        SplitFolder(
                            name = dir.name.replace("\u200B", "").trim(),
                            folderPath = dir.absolutePath,
                            lastModified = latestMod,
                            formattedDate = dateFormat.format(Date(latestMod)),
                            clips = clips,
                            totalSizeFormatted = totalFormatted,
                            totalDurationMs = if (allKnown) totalDur else 0L,
                            totalDurationFormatted = totalDurStr,
                        ),
                    )
                }
            }
        }

        return results.sortedByDescending { it.lastModified }
    }
}
