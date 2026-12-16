package com.faithpoovathingal.airecorder

import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Parcelable
import android.provider.OpenableColumns
import android.util.Log
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.lifecycle.lifecycleScope
import com.faithpoovathingal.airecorder.data.audio.WorkingCache
import com.faithpoovathingal.airecorder.data.settings.SettingsStore
import com.faithpoovathingal.airecorder.data.settings.ThemeMode
import com.faithpoovathingal.airecorder.data.update.AppUpdate
import com.faithpoovathingal.airecorder.ui.navigation.AIRecorderNavHost
import com.faithpoovathingal.airecorder.ui.theme.AIRecorderTheme
import com.faithpoovathingal.airecorder.ui.theme.accentFor
import java.io.File
import java.io.FileOutputStream
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
class MainActivity : ComponentActivity() {
    private val incomingAudio = MutableStateFlow<Pair<String, String>?>(null)

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        handleIntent(intent)

        Thread {
            WorkingCache.sweep(applicationContext)
            AppUpdate.cleanup(applicationContext)
        }.start()

        enableEdgeToEdge(
            statusBarStyle = SystemBarStyle.dark(Color.TRANSPARENT),
            navigationBarStyle = SystemBarStyle.dark(Color.TRANSPARENT),
        )
        setContent {
            val store = remember { SettingsStore(applicationContext) }
            LaunchedEffect(store) { store.seedDefaultsIfNeeded() }
            val accentKey by store.accentColor.collectAsState(initial = null)
            val themeMode by store.themeMode.collectAsState(initial = ThemeMode.DARK)
            val systemDark = isSystemInDarkTheme()
            val isDark = when (themeMode) {
                ThemeMode.DARK -> true
                ThemeMode.LIGHT -> false
                ThemeMode.SYSTEM -> systemDark
            }
            LaunchedEffect(isDark) {
                enableEdgeToEdge(
                    statusBarStyle = if (isDark) SystemBarStyle.dark(Color.TRANSPARENT) else SystemBarStyle.light(Color.TRANSPARENT, Color.TRANSPARENT),
                    navigationBarStyle = if (isDark) SystemBarStyle.dark(Color.TRANSPARENT) else SystemBarStyle.light(Color.TRANSPARENT, Color.TRANSPARENT),
                )
            }
            val incoming by incomingAudio.collectAsState()
            AIRecorderTheme(accent = accentFor(accentKey), darkTheme = isDark) {
                Surface(
                    modifier = Modifier.fillMaxSize(),
                    color = MaterialTheme.colorScheme.background,
                ) {
                    AIRecorderNavHost(
                        incomingAudio = incoming,
                        onConsumeIncomingAudio = { incomingAudio.value = null },
                    )
                }
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        handleIntent(intent)
    }

    private fun handleIntent(intent: Intent?) {
        val uri = extractAudioUri(intent) ?: return
        lifecycleScope.launch {
            val imported = cacheSharedAudio(applicationContext, uri)
            if (imported != null) {
                android.widget.Toast.makeText(
                    applicationContext,
                    "Imported \"${imported.first}\" to AI Recorder ✓",
                    android.widget.Toast.LENGTH_SHORT,
                ).show()
                incomingAudio.value = imported
            } else {
                val title = resolveTitle(applicationContext, uri)
                incomingAudio.value = Pair(title, uri.toString())
            }
        }
    }

    private fun resolveTitle(context: Context, uri: Uri): String {
        return runCatching {
            var name: String? = null
            if (uri.scheme == "content") {
                name = context.contentResolver
                    .query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)
                    ?.use { if (it.moveToFirst()) it.getString(0) else null }
            }
            if (name.isNullOrBlank()) {
                name = uri.lastPathSegment?.substringAfterLast('/')
            }
            name?.substringBeforeLast('.')?.ifBlank { null } ?: "Audio"
        }.getOrDefault("Audio")
    }

    @Suppress("DEPRECATION")
    private fun extractAudioUri(intent: Intent?): Uri? {
        if (intent == null) return null
        when (intent.action) {
            Intent.ACTION_SEND -> {
                val stream = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                    intent.getParcelableExtra(Intent.EXTRA_STREAM, Uri::class.java)
                } else {
                    intent.getParcelableExtra<Parcelable>(Intent.EXTRA_STREAM) as? Uri
                }
                if (stream != null) return stream
                return intent.data
            }
            Intent.ACTION_SEND_MULTIPLE -> {
                val list = intent.getParcelableArrayListExtra<Uri>(Intent.EXTRA_STREAM)
                if (!list.isNullOrEmpty()) return list.first()
            }
            Intent.ACTION_VIEW -> {
                return intent.data
            }
        }
        return null
    }

    private suspend fun cacheSharedAudio(context: Context, uri: Uri): Pair<String, String>? =
        withContext(Dispatchers.IO) {
            runCatching {
                var fileName: String? = null
                if (uri.scheme == "content") {
                    fileName = context.contentResolver
                        .query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)
                        ?.use { if (it.moveToFirst()) it.getString(0) else null }
                }
                if (fileName.isNullOrBlank()) {
                    fileName = uri.lastPathSegment?.substringAfterLast('/')?.ifBlank { null }
                }
                if (fileName.isNullOrBlank()) {
                    val mime = context.contentResolver.getType(uri)
                    val ext = mime?.substringAfterLast('/')?.ifBlank { "mp3" } ?: "mp3"
                    fileName = "Audio_$ext"
                }

                val cleanName = fileName.replace(Regex("""[\\/:*?"<>|]"""), "_").ifBlank { "audio.mp3" }
                val recordingsDir = File(
                    android.os.Environment.getExternalStoragePublicDirectory(android.os.Environment.DIRECTORY_DOCUMENTS),
                    com.faithpoovathingal.airecorder.data.audio.AIRecorderStorage.recordings,
                )
                val targetDir = if (runCatching { recordingsDir.mkdirs(); recordingsDir.canWrite() }.getOrDefault(false)) {
                    recordingsDir
                } else {
                    File(context.cacheDir, "shared").apply {
                        mkdirs()
                        listFiles()?.forEach { it.delete() }
                    }
                }
                val targetFile = File(targetDir, cleanName)

                val inputStream = if (uri.scheme == "file") {
                    File(uri.path ?: "").inputStream()
                } else {
                    context.contentResolver.openInputStream(uri)
                }

                inputStream?.use { input ->
                    FileOutputStream(targetFile).buffered(64 * 1024).use { output ->
                        input.copyTo(output)
                    }
                }

                if (targetFile.exists() && targetFile.length() > 0) {
                    val title = cleanName.substringBeforeLast('.').ifBlank { cleanName }
                    val ext = targetFile.extension.lowercase().ifBlank { "mp3" }
                    // Auto-sync imported audio to Oracle Cloud if enabled
                    runCatching {
                        val store = SettingsStore(context)
                        if (store.cloudSyncEnabled.first()) {
                            com.faithpoovathingal.airecorder.data.cloudsync.CloudSyncManager.upload(
                                context = context,
                                file = targetFile,
                                title = title,
                                kind = ext,
                                origin = "phone",
                            )
                        }
                    }
                    Pair(title, targetFile.absolutePath)
                } else {
                    null
                }
            }.onFailure { Log.e("MainActivity", "Failed to cache shared audio", it) }.getOrNull()
        }
}
