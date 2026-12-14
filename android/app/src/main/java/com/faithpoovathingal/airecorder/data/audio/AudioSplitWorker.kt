package com.faithpoovathingal.airecorder.data.audio

import android.content.Context
import android.util.Log
import android.media.MediaScannerConnection
import androidx.work.CoroutineWorker
import androidx.work.ForegroundInfo
import androidx.work.WorkerParameters
import androidx.work.workDataOf
import java.io.File
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

// Foreground job: cut the [start, end] selection into equal clips and save each to
// Music/AI Recorder/Audio Splits/{name}_{stamp}/Clip N. Cutting is a fast stream-copy.
class AudioSplitWorker(
    appContext: Context,
    params: WorkerParameters,
) : CoroutineWorker(appContext, params) {

    private val notifications = ProcessingNotifications(appContext)

    override suspend fun getForegroundInfo(): ForegroundInfo = notifications.savingForegroundInfo(0)

    override suspend fun doWork(): Result {
        val source = inputData.getString(AudioSplit.KEY_SOURCE) ?: return Result.failure()
        val startMs = inputData.getLong(AudioSplit.KEY_START_MS, 0)
        var endMs = inputData.getLong(AudioSplit.KEY_END_MS, 0)
        val segmentMs = inputData.getLong(AudioSplit.KEY_SEGMENT_MS, 0)
        val title = inputData.getString(AudioSplit.KEY_TITLE).orEmpty().ifBlank { "Audio" }
        val ext = inputData.getString(AudioSplit.KEY_EXTENSION) ?: "m4a"
        val bitrate = inputData.getString(AudioSplit.KEY_BITRATE)
        val mime = inputData.getString(AudioSplit.KEY_MIME) ?: "audio/mp4"

        setForeground(notifications.savingForegroundInfo(0))
        report(1)
        return try {
            withContext(Dispatchers.IO) {
                if (endMs <= startMs) endMs = AudioMetadataReader.read(applicationContext, source).durationMs
                val clips = AudioSplitPlan.parts(endMs - startMs, segmentMs)
                if (clips.isEmpty()) error("Nothing to split")

                // Drop a trailing audio extension so the folder reads as a clean name
                val cleanName = AIRecorderStorage.sanitize(
                    title.replace(Regex("\\.(m4a|mp3|wav|aac|m4b|ogg|opus|flac|webm)$", RegexOption.IGNORE_CASE), "")
                )
                val targetDir = AIRecorderStorage.splitOutputDir(cleanName)
                val directWritable = runCatching {
                    targetDir.mkdirs()
                    targetDir.exists() && targetDir.canWrite()
                }.getOrDefault(false)
                val subPath = "AI Splitter/$cleanName"
                val tmpDir = File(applicationContext.cacheDir, "audiosplit").apply {
                    mkdirs(); listFiles()?.forEach { it.delete() }
                }

                clips.forEachIndexed { i, clip ->
                    val displayName = "Clip ${i + 1}.$ext"
                    val toSave = File(tmpDir, displayName)
                    val ok = AudioCutter.cut(
                        context = applicationContext,
                        source = source,
                        startMs = startMs + clip.startMs,
                        endMs = startMs + clip.endMs,
                        ext = ext,
                        bitrate = bitrate,
                        output = toSave,
                        onProgress = { clipFrac ->
                            val overall = (((i + clipFrac) / clips.size) * 100).toInt().coerceIn(1, 99)
                            report(overall)
                        },
                    )
                    if (!ok || !toSave.exists() || toSave.length() == 0L) {
                        error("Could not cut clip ${i + 1}")
                    }
                    if (directWritable) {
                        val destFile = File(targetDir, displayName)
                        toSave.copyTo(destFile, overwrite = true)
                        MediaScannerConnection.scanFile(
                            applicationContext,
                            arrayOf(destFile.absolutePath),
                            arrayOf(mime),
                            null,
                        )
                    } else {
                        if (!MediaStoreSaver.save(applicationContext, toSave, displayName, mime, subPath)) {
                            error("Could not save clip ${i + 1}")
                        }
                    }
                    toSave.delete()
                    report(((i + 1) * 100 / clips.size).coerceIn(1, 100))
                }
                notifications.showSaved(
                    applicationContext.getString(com.faithpoovathingal.airecorder.R.string.audiosplit_clips, clips.size),
                    applicationContext.getString(com.faithpoovathingal.airecorder.R.string.saved_to_audio_splits),
                )
                Result.success(workDataOf(AudioSplit.KEY_COUNT to clips.size))
            }
        } catch (t: Throwable) {
            Log.e("AudioSplit", "split failed", t)
            Result.failure(workDataOf(AudioSplit.KEY_ERROR to (t.message ?: "Split failed")))
        }
    }

    private fun report(percent: Int) {
        setProgressAsync(workDataOf(AudioSplit.KEY_PROGRESS to percent))
        notifications.updateSaving(percent)
    }
}
