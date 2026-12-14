package com.faithpoovathingal.airecorder.data.audio

import android.content.Context
import android.media.MediaCodec
import android.media.MediaExtractor
import android.media.MediaFormat
import android.media.MediaMuxer
import android.net.Uri
import android.os.Handler
import android.os.HandlerThread
import android.util.Log
import androidx.media3.common.MediaItem
import androidx.media3.common.MimeTypes
import androidx.media3.common.util.UnstableApi
import androidx.media3.transformer.Composition
import androidx.media3.transformer.EditedMediaItem
import androidx.media3.transformer.ExportException
import androidx.media3.transformer.ExportResult
import androidx.media3.transformer.ProgressHolder
import androidx.media3.transformer.Transformer
import java.io.File
import java.io.FileOutputStream
import java.nio.ByteBuffer
import kotlin.coroutines.resume
import kotlinx.coroutines.suspendCancellableCoroutine
// Cuts a [startMs, endMs] range of audio into its own m4a file. Tries a lossless
// stream-copy first (instant, no re-encode — works for AAC sources like our YouTube
// extractions); falls back to Media3 re-encoding for formats that can't be muxed.
@androidx.annotation.OptIn(UnstableApi::class)
object AudioCutter {

    suspend fun cut(context: Context, source: String, startMs: Long, endMs: Long, output: File): Boolean =
        cut(context, source, startMs, endMs, "m4a", null, output)

    suspend fun cut(
        context: Context,
        source: String,
        startMs: Long,
        endMs: Long,
        ext: String,
        bitrate: String?,
        output: File,
        onProgress: (Float) -> Unit = {},
    ): Boolean {
        return when (ext.lowercase()) {
            "mp3" -> {
                if (streamCopyMp3(context, source, startMs * 1000L, endMs * 1000L, output, onProgress)) {
                    true
                } else {
                    output.delete()
                    Mp3Encoder.encodeRange(context, source, startMs, endMs, output, bitrate, onProgress)
                }
            }
            "m4a", "aac" -> {
                if (streamCopy(context, source, startMs * 1000L, endMs * 1000L, output, onProgress)) {
                    true
                } else {
                    output.delete()
                    transcodeClip(context, source, startMs, endMs, output, onProgress)
                }
            }
            "wav" -> {
                AudioTranscoder.toWavRange(context, source, startMs, endMs, output, onProgress)
            }
            else -> {
                if (streamCopy(context, source, startMs * 1000L, endMs * 1000L, output, onProgress)) {
                    true
                } else {
                    output.delete()
                    transcodeClip(context, source, startMs, endMs, output, onProgress)
                }
            }
        }
    }

    private fun streamCopyMp3(
        context: Context,
        source: String,
        startUs: Long,
        endUs: Long,
        output: File,
        onProgress: (Float) -> Unit,
    ): Boolean {
        val extractor = MediaExtractor()
        return try {
            if (source.startsWith("content://")) extractor.setDataSource(context, Uri.parse(source), null)
            else extractor.setDataSource(source)

            val track = (0 until extractor.trackCount).firstOrNull {
                val mime = extractor.getTrackFormat(it).getString(MediaFormat.KEY_MIME)
                mime?.equals("audio/mpeg", ignoreCase = true) == true ||
                mime?.equals("audio/mp3", ignoreCase = true) == true
            } ?: return false

            extractor.selectTrack(track)
            val format = extractor.getTrackFormat(track)
            val maxIn = if (format.containsKey(MediaFormat.KEY_MAX_INPUT_SIZE)) {
                format.getInteger(MediaFormat.KEY_MAX_INPUT_SIZE)
            } else 64 * 1024

            val rawBuffer = ByteArray(maxIn.coerceAtLeast(64 * 1024))
            val buffer = ByteBuffer.wrap(rawBuffer)

            extractor.seekTo(startUs, MediaExtractor.SEEK_TO_CLOSEST_SYNC)

            val durationUs = (endUs - startUs).coerceAtLeast(1L)
            var wrote = false
            var lastReported = -1

            FileOutputStream(output).buffered(64 * 1024).use { out ->
                while (true) {
                    buffer.clear()
                    val size = extractor.readSampleData(buffer, 0)
                    if (size < 0) break
                    val sampleTime = extractor.sampleTime
                    if (sampleTime > endUs) break
                    if (sampleTime >= startUs || !wrote) {
                        out.write(rawBuffer, 0, size)
                        wrote = true
                        val frac = ((sampleTime - startUs).toFloat() / durationUs).coerceIn(0f, 1f)
                        val p = (frac * 100).toInt()
                        if (p != lastReported) {
                            lastReported = p
                            onProgress(frac)
                        }
                    }
                    if (!extractor.advance()) break
                }
            }
            onProgress(1f)
            wrote && output.length() > 0
        } catch (t: Throwable) {
            Log.e("AudioCutter", "MP3 stream copy failed", t)
            false
        } finally {
            extractor.release()
        }
    }

    private fun streamCopy(
        context: Context,
        source: String,
        startUs: Long,
        endUs: Long,
        output: File,
        onProgress: (Float) -> Unit = {},
    ): Boolean {
        val extractor = MediaExtractor()
        var muxer: MediaMuxer? = null
        return try {
            if (source.startsWith("content://")) extractor.setDataSource(context, Uri.parse(source), null)
            else extractor.setDataSource(source)
            val track = (0 until extractor.trackCount).firstOrNull {
                extractor.getTrackFormat(it).getString(MediaFormat.KEY_MIME)?.startsWith("audio/") == true
            } ?: return false
            val format = extractor.getTrackFormat(track)
            // MediaMuxer (mp4) only accepts a few codecs (AAC). Bail for others -> fallback.
            if (format.getString(MediaFormat.KEY_MIME) != MimeTypes.AUDIO_AAC) return false
            extractor.selectTrack(track)

            muxer = MediaMuxer(output.absolutePath, MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4)
            val outTrack = muxer.addTrack(format)
            muxer.start()

            val maxIn = if (format.containsKey(MediaFormat.KEY_MAX_INPUT_SIZE)) format.getInteger(MediaFormat.KEY_MAX_INPUT_SIZE) else 1 shl 20
            val buffer = ByteBuffer.allocate(maxIn.coerceAtLeast(64 * 1024))
            val info = MediaCodec.BufferInfo()
            val durationUs = (endUs - startUs).coerceAtLeast(1L)
            var firstPtsUs = -1L
            var wrote = false
            var lastReported = -1
            while (true) {
                val size = extractor.readSampleData(buffer, 0)
                if (size < 0) break
                val sampleTime = extractor.sampleTime
                if (sampleTime > endUs) break
                if (firstPtsUs < 0) firstPtsUs = sampleTime
                info.set(0, size, (sampleTime - firstPtsUs).coerceAtLeast(0), extractor.sampleFlags)
                muxer.writeSampleData(outTrack, buffer, info)
                wrote = true
                val frac = ((sampleTime - startUs).toFloat() / durationUs).coerceIn(0f, 1f)
                val p = (frac * 100).toInt()
                if (p != lastReported) {
                    lastReported = p
                    onProgress(frac)
                }
                if (!extractor.advance()) break
            }
            muxer.stop()
            onProgress(1f)
            wrote
        } catch (t: Throwable) {
            false
        } finally {
            runCatching { muxer?.release() }
            extractor.release()
        }
    }

    private suspend fun transcodeClip(
        context: Context,
        source: String,
        startMs: Long,
        endMs: Long,
        output: File,
        onProgress: (Float) -> Unit = {},
    ): Boolean =
        suspendCancellableCoroutine { cont ->
            val thread = HandlerThread("airecorder-cutter").apply { start() }
            val handler = Handler(thread.looper)
            handler.post {
                var resumed = false
                fun finish(ok: Boolean) {
                    thread.quitSafely()
                    if (!resumed && cont.isActive) {
                        resumed = true
                        if (ok) onProgress(1f)
                        cont.resume(ok)
                    }
                }
                try {
                    val uri = if (source.startsWith("content://")) Uri.parse(source) else Uri.fromFile(File(source))
                    val item = MediaItem.Builder()
                        .setUri(uri)
                        .setClippingConfiguration(
                            MediaItem.ClippingConfiguration.Builder()
                                .setStartPositionMs(startMs)
                                .setEndPositionMs(endMs)
                                .build(),
                        )
                        .build()
                    val edited = EditedMediaItem.Builder(item).setRemoveVideo(true).build()
                    val transformer = Transformer.Builder(context)
                        .setAudioMimeType(MimeTypes.AUDIO_AAC)
                        .addListener(object : Transformer.Listener {
                            override fun onCompleted(composition: Composition, result: ExportResult) = finish(true)
                            override fun onError(composition: Composition, result: ExportResult, exception: ExportException) = finish(false)
                        })
                        .build()

                    val progressHolder = ProgressHolder()
                    val progressRunnable = object : Runnable {
                        override fun run() {
                            if (resumed) return
                            val state = transformer.getProgress(progressHolder)
                            if (state == Transformer.PROGRESS_STATE_AVAILABLE) {
                                onProgress(progressHolder.progress / 100f)
                            }
                            handler.postDelayed(this, 100)
                        }
                    }
                    handler.postDelayed(progressRunnable, 100)
                    transformer.start(edited, output.absolutePath)
                } catch (t: Throwable) {
                    finish(false)
                }
            }
            cont.invokeOnCancellation { thread.quitSafely() }
        }
}
