package com.faithpoovathingal.airecorder.data.audio

import android.os.Environment
import java.io.File

// On-device folder layout, all rooted under Music/AI Recorder so saved files are
// organised and user-visible without any storage permission. Paths are relative
// to Environment.DIRECTORY_MUSIC (MediaStore RELATIVE_PATH).
object AIRecorderStorage {

    private const val ROOT = "AI Recorder"

    val youtubeDownloads: String = "$ROOT/YouTube Downloads"

    fun audioSplits(name: String, stamp: String): String = "$ROOT/Audio Splits/${folder(name, stamp)}"

    fun vocalSplits(name: String, stamp: String): String = "$ROOT/Vocal Splits/${folder(name, stamp)}"

    val recordings: String = "$ROOT/Recordings"

    val transcripts: String = "$ROOT/Transcripts"

    fun splitOutputDir(name: String): File {
        val root = Environment.getExternalStorageDirectory()
        return File(root, "AI Splitter/${sanitize(name)}")
    }

    private fun folder(name: String, stamp: String): String = "${sanitize(name)}_$stamp"

    // Strip characters illegal in file/folder names; cap length
    fun sanitize(name: String): String =
        name.replace("\u200B", "").replace(Regex("""[\\/:*?"<>|]"""), "_").trim().take(120).ifBlank { "audio" }
}
