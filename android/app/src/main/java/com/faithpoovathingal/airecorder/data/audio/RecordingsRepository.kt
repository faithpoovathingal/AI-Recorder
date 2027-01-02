package com.faithpoovathingal.airecorder.data.audio

import android.content.Context
import android.media.MediaMetadataRetriever
import android.os.Environment
import android.util.Log
import com.faithpoovathingal.airecorder.ui.formatClock
import com.faithpoovathingal.airecorder.ui.home.ProcessType
import com.faithpoovathingal.airecorder.ui.home.RecentAudio
import java.io.File
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

data class RecordingItem(
    val id: String,
    val title: String,
    val filePath: String,
    val lastModified: Long,
    val sizeBytes: Long,
    val formattedSize: String,
    val formattedDate: String,
    val durationMs: Long = 0L,
    val formattedDuration: String = "",
    val sourceFolder: String,
    val isMiui: Boolean,
    val hasTranscript: Boolean = false,
    val docxPath: String? = null,
    val pdfPath: String? = null,
) {
    fun toRecentAudio(): RecentAudio {
        val meta = if (formattedDuration.isNotBlank()) "$formattedDuration · $formattedSize" else formattedSize
        return RecentAudio(
            id = id,
            title = title,
            duration = meta,
            timeAgo = formattedDate,
            type = if (hasTranscript) ProcessType.TRANSCRIPT_DONE else (if (isMiui) ProcessType.MIUI_RECORDING else ProcessType.RECORDING),
            filePath = filePath,
            hasTranscript = hasTranscript,
        )
    }
}

object RecordingsRepository {

    private const val PREFS_NAME = "recording_durations_cache"

    fun getCandidateDirectories(): List<File> {
        val root = Environment.getExternalStorageDirectory()
        val music = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_MUSIC)
        val docs = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOCUMENTS)
        return listOf(
            File(docs, AIRecorderStorage.recordings),
            File("/storage/emulated/0/Documents/AI Recorder/Recordings"),
            File("/storage/emulated/0/MIUI/sound_recorder/app_rec"),
            File("/sdcard/MIUI/sound_recorder/app_rec"),
            File(root, "MIUI/sound_recorder/app_rec"),
            File("/storage/emulated/0/MIUI/sound_recorder/call_rec"),
            File(root, "MIUI/sound_recorder/call_rec"),
            File("/storage/emulated/0/MIUI/sound_recorder"),
            File(root, "MIUI/sound_recorder"),
            File(music, "AI Recorder/Recordings"),
            File(music, "Audio Splitter/Recordings"),
            File("/storage/emulated/0/Music/AI Recorder/Recordings"),
            File("/storage/emulated/0/Music/Audio Splitter/Recordings"),
        )
    }

    fun findTranscriptFiles(title: String): Pair<File?, File?> {
        val cleanTitle = AIRecorderStorage.sanitize(title).ifBlank { "Transcript" }
        val docs = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOCUMENTS)
        val dirs = listOf(
            File(docs, AIRecorderStorage.transcripts),
            File(docs, "AI Recorder/Transcripts"),
            File(docs, "Audio Splitter/Transcripts"),
        )
        for (dir in dirs) {
            val docx = File(dir, "$cleanTitle.docx")
            val pdf = File(dir, "$cleanTitle.pdf")
            val txt = File(dir, "$cleanTitle.txt")
            if (docx.exists() || pdf.exists() || txt.exists()) {
                return Pair(if (docx.exists()) docx else null, if (pdf.exists()) pdf else null)
            }
        }
        return Pair(null, null)
    }

    private fun cacheKey(filePath: String, lastModified: Long, sizeBytes: Long): String =
        "$filePath|$lastModified|$sizeBytes"

    fun getCachedDurationMs(context: Context, filePath: String, lastModified: Long, sizeBytes: Long): Long {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        return prefs.getLong(cacheKey(filePath, lastModified, sizeBytes), -1L)
    }

    fun resolveDurationMs(context: Context, item: RecordingItem): Long {
        val cached = getCachedDurationMs(context, item.filePath, item.lastModified, item.sizeBytes)
        if (cached >= 0L) return cached

        val retriever = MediaMetadataRetriever()
        val duration = try {
            retriever.setDataSource(item.filePath)
            retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION)?.toLongOrNull() ?: 0L
        } catch (_: Throwable) {
            0L
        } finally {
            runCatching { retriever.release() }
        }

        if (duration > 0L) {
            context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
                .edit()
                .putLong(cacheKey(item.filePath, item.lastModified, item.sizeBytes), duration)
                .apply()
        }
        return duration
    }

    fun scanAllRecordings(context: Context): List<RecordingItem> {
        val dirs = getCandidateDirectories()
        val audioExtensions = setOf("mp3", "m4a", "wav", "aac", "ogg", "opus", "flac")
        val results = mutableListOf<RecordingItem>()
        val seenPaths = mutableSetOf<String>()

        val dateFormat = SimpleDateFormat("dd MMM yyyy, hh:mm a", Locale.getDefault())
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

        for (dir in dirs) {
            val isMiui = dir.absolutePath.contains("MIUI", ignoreCase = true)
            val files = runCatching { dir.listFiles() }.getOrNull()
            if (files == null) {
                Log.d("RecordingsRepository", "Could not list files in: ${dir.absolutePath}")
                continue
            }

            for (f in files) {
                if (f.isFile && f.extension.lowercase() in audioExtensions && f.length() > 0) {
                    val canonical = try { f.canonicalPath } catch (_: Throwable) { f.absolutePath }
                    if (seenPaths.add(canonical)) {
                        val sizeMb = f.length() / (1024.0 * 1024.0)
                        val formattedSize = if (sizeMb >= 1.0) {
                            String.format(Locale.US, "%.1f MB", sizeMb)
                        } else {
                            "${f.length() / 1024} KB"
                        }
                        val lastMod = f.lastModified()
                        val formattedDate = dateFormat.format(Date(lastMod))
                        val cleanTitle = f.nameWithoutExtension.replace("\u200B", "").trim().ifBlank { f.name }
                        val (docx, pdf) = findTranscriptFiles(cleanTitle)
                        val hasTranscript = docx != null || pdf != null

                        val cachedDur = prefs.getLong(cacheKey(f.absolutePath, lastMod, f.length()), -1L)
                        val durMs = if (cachedDur > 0L) cachedDur else 0L
                        val formattedDur = if (durMs > 0L) formatClock(durMs) else ""

                        results.add(
                            RecordingItem(
                                id = f.absolutePath,
                                title = cleanTitle,
                                filePath = f.absolutePath,
                                lastModified = lastMod,
                                sizeBytes = f.length(),
                                formattedSize = formattedSize,
                                formattedDate = formattedDate,
                                durationMs = durMs,
                                formattedDuration = formattedDur,
                                sourceFolder = if (isMiui) "MIUI Recorder" else "AI Recorder",
                                isMiui = isMiui,
                                hasTranscript = hasTranscript,
                                docxPath = docx?.absolutePath,
                                pdfPath = pdf?.absolutePath,
                            ),
                        )
                    }
                }
            }
        }

        return results.sortedByDescending { it.lastModified }
    }

    /**
     * Rename an audio recording (or transcript) and all matching twin files
     * (.txt, .docx, .pdf, _segments.json, .originals/ backup) cleanly in one call.
     */
    fun renameWithTwins(context: Context, sourcePath: String, rawNewTitle: String): Result<File> = runCatching {
        val src = File(sourcePath)
        if (!src.exists()) throw IllegalStateException("File not found")
        val cleanNew = AIRecorderStorage.sanitize(rawNewTitle).ifBlank {
            throw IllegalArgumentException("Please enter a valid name")
        }
        val oldTitle = src.nameWithoutExtension.replace("\u200B", "").trim()
        if (cleanNew == oldTitle) return@runCatching src

        val ext = src.extension
        val dest = File(src.parentFile, if (ext.isNotBlank()) "$cleanNew.$ext" else cleanNew)
        if (dest.exists()) throw IllegalStateException("A file named \"$cleanNew\" already exists")
        if (!src.renameTo(dest)) throw IllegalStateException("Could not rename file (check storage permission)")

        // Rename matching transcript twins so links never break
        val docs = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOCUMENTS)
        val tDirs = listOf(
            File(docs, AIRecorderStorage.transcripts),
            File(docs, "AI Recorder/Transcripts"),
        ).distinctBy { it.absolutePath }
        val twinSuffixes = listOf(".txt", ".docx", ".pdf", "_segments.json")
        for (dir in tDirs) {
            for (suffix in twinSuffixes) {
                val oldTwin = File(dir, "$oldTitle$suffix")
                val newTwin = File(dir, "$cleanNew$suffix")
                if (oldTwin.exists() && !newTwin.exists() && oldTwin.absolutePath != src.absolutePath) {
                    runCatching { oldTwin.renameTo(newTwin) }
                }
            }
            val origOld = File(File(dir, ".originals"), "$oldTitle.txt")
            val origNew = File(File(dir, ".originals"), "$cleanNew.txt")
            if (origOld.exists() && !origNew.exists()) runCatching { origOld.renameTo(origNew) }
        }

        // Migrate manual audio-link preference if present
        val prefs = context.getSharedPreferences("transcript_audio_links", Context.MODE_PRIVATE)
        val linked = prefs.getString(oldTitle, null)
        prefs.edit().apply {
            if (linked != null) {
                remove(oldTitle)
                putString(cleanNew, if (linked == src.absolutePath) dest.absolutePath else linked)
            } else if (!ext.equals("txt", ignoreCase = true)) {
                putString(cleanNew, dest.absolutePath)
            }
        }.apply()

        runCatching {
            android.media.MediaScannerConnection.scanFile(
                context,
                arrayOf(src.absolutePath, dest.absolutePath),
                null,
                null,
            )
        }
        dest
    }

    /** Delete a recording or transcript file from disk (optionally removing matching transcript twins). */
    fun deleteFile(context: Context, filePath: String, deleteTranscriptTwins: Boolean = false): Boolean {
        val file = File(filePath)
        if (!file.exists()) return false
        val title = file.nameWithoutExtension.replace("\u200B", "").trim()
        val deleted = runCatching { file.delete() }.getOrDefault(false)
        if (deleted && deleteTranscriptTwins) {
            val docs = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOCUMENTS)
            val tDirs = listOf(File(docs, AIRecorderStorage.transcripts), File(docs, "AI Recorder/Transcripts"))
            for (dir in tDirs) {
                for (suffix in listOf(".txt", ".docx", ".pdf", "_segments.json")) {
                    runCatching { File(dir, "$title$suffix").takeIf { it.exists() }?.delete() }
                }
                runCatching { File(File(dir, ".originals"), "$title.txt").takeIf { it.exists() }?.delete() }
            }
        }
        if (deleted) {
            runCatching {
                android.media.MediaScannerConnection.scanFile(context, arrayOf(filePath), null, null)
            }
        }
        return deleted
    }
}
