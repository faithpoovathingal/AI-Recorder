package com.faithpoovathingal.airecorder.ui.home

import android.app.Application
import android.os.Environment
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.ViewModelProvider.AndroidViewModelFactory.Companion.APPLICATION_KEY
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.initializer
import androidx.lifecycle.viewmodel.viewModelFactory
import com.faithpoovathingal.airecorder.data.audio.AIRecorderStorage
import com.faithpoovathingal.airecorder.data.audio.RecordingsRepository
import com.faithpoovathingal.airecorder.data.cloudsync.CloudSyncManager
import com.faithpoovathingal.airecorder.data.library.LibraryStore
import com.faithpoovathingal.airecorder.data.settings.SettingsStore
import com.faithpoovathingal.airecorder.ui.formatClock
import com.faithpoovathingal.airecorder.ui.relativeTime
import java.io.File
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

sealed interface SyncBannerState {
    data object Idle : SyncBannerState
    data object Syncing : SyncBannerState
    data class Synced(val count: Int) : SyncBannerState
    data class Error(val message: String) : SyncBannerState
}

// Feeds Home's Recents from scanned recordings (MIUI + App), saved/synced transcripts (public + private), and kept library items.
class HomeViewModel(application: Application) : AndroidViewModel(application) {

    private val store = LibraryStore(application)
    private val scannedRecordings = MutableStateFlow<List<RecentAudio>>(emptyList())
    private val savedTranscripts = MutableStateFlow<List<RecentAudio>>(emptyList())
    val syncStatus = MutableStateFlow<SyncBannerState>(SyncBannerState.Idle)

    val recents: StateFlow<List<RecentAudio>> =
        combine(store.items, scannedRecordings, savedTranscripts) { libItems, recs, transcripts ->
            val libraryRecents = libItems.map { it.toRecentAudio() }
            val recKeys = recs.map { it.title.lowercase() }.toSet()
            val uniqueTranscripts = transcripts.filter { it.title.lowercase() !in recKeys }
            (uniqueTranscripts + recs + libraryRecents).take(RECENTS_MAX)
        }.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), emptyList())

    init {
        refresh()
        viewModelScope.launch { store.sweepExpired() }
    }

    private fun scanLocalTranscripts(): List<RecentAudio> {
        val app = getApplication<Application>()
        val pubDir = File(
            Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOCUMENTS),
            AIRecorderStorage.transcripts,
        )
        val privDir = File(app.filesDir, "Transcripts")
        val seen = mutableSetOf<String>()
        return listOf(pubDir, privDir)
            .filter { it.exists() }
            .flatMap { d ->
                d.listFiles { f -> f.isFile && f.extension.equals("txt", ignoreCase = true) }?.toList().orEmpty()
            }
            .sortedByDescending { it.lastModified() }
            .filter { seen.add(it.nameWithoutExtension.lowercase()) }
            .map { file ->
                val kb = (file.length() / 1024).coerceAtLeast(1)
                RecentAudio(
                    id = "txt:${file.absolutePath}",
                    title = file.nameWithoutExtension,
                    duration = "$kb KB",
                    timeAgo = relativeTime(file.lastModified()),
                    type = ProcessType.TRANSCRIPT_DONE,
                    filePath = file.absolutePath,
                    hasTranscript = true,
                )
            }
    }

    private fun scanPrivateRecordings(): List<RecentAudio> {
        val app = getApplication<Application>()
        val privDir = File(app.filesDir, "Recordings")
        if (!privDir.exists()) return emptyList()
        val audioExts = setOf("mp3", "m4a", "wav", "ogg", "aac", "flac", "3gp", "webm", "opus")
        return privDir.listFiles { f -> f.isFile && f.extension.lowercase() in audioExts }
            ?.sortedByDescending { it.lastModified() }
            ?.map { file ->
                val mb = file.length() / (1024.0 * 1024.0)
                val sizeLabel = if (mb >= 1.0) "%.1f MB".format(mb) else "${(file.length() / 1024).coerceAtLeast(1)} KB"
                RecentAudio(
                    id = "rec_priv:${file.absolutePath}",
                    title = file.nameWithoutExtension,
                    duration = sizeLabel,
                    timeAgo = relativeTime(file.lastModified()),
                    type = ProcessType.RECORDING,
                    filePath = file.absolutePath,
                    hasTranscript = false,
                )
            }.orEmpty()
    }

    fun refresh() {
        viewModelScope.launch {
            val app = getApplication<Application>()
            // Load local transcripts & recordings immediately (both public & private fallback)
            savedTranscripts.value = withContext(Dispatchers.IO) { scanLocalTranscripts() }
            val rawItems = withContext(Dispatchers.IO) { RecordingsRepository.scanAllRecordings(app) }
            val privRecs = withContext(Dispatchers.IO) { scanPrivateRecordings() }
            val existingKeys = rawItems.map { it.title.lowercase() }.toSet()
            scannedRecordings.value = rawItems.map { it.toRecentAudio() } + privRecs.filter { it.title.lowercase() !in existingKeys }

            // Pull new/updated transcripts & audio from Oracle Cloud Sync if enabled
            launch {
                val enabled = runCatching { SettingsStore(app).cloudSyncEnabled.first() }.getOrDefault(false)
                if (!enabled) {
                    syncStatus.value = SyncBannerState.Idle
                    return@launch
                }
                syncStatus.value = SyncBannerState.Syncing
                val result = CloudSyncManager.pullMissingTranscripts(app)
                result.fold(
                    onSuccess = { pulled ->
                        val refreshedTx = withContext(Dispatchers.IO) { scanLocalTranscripts() }
                        savedTranscripts.value = refreshedTx
                        val refreshedRecs = withContext(Dispatchers.IO) { RecordingsRepository.scanAllRecordings(app) }
                        val refreshedPriv = withContext(Dispatchers.IO) { scanPrivateRecordings() }
                        val rKeys = refreshedRecs.map { it.title.lowercase() }.toSet()
                        scannedRecordings.value = refreshedRecs.map { it.toRecentAudio() } + refreshedPriv.filter { it.title.lowercase() !in rKeys }
                        syncStatus.value = SyncBannerState.Synced(refreshedTx.size + refreshedRecs.size + refreshedPriv.size)
                    },
                    onFailure = { err ->
                        syncStatus.value = SyncBannerState.Error(err.message ?: "Unreachable")
                    },
                )
            }

            // Populate missing durations for top recents in background
            val topItems = rawItems.take(RECENTS_MAX)
            if (topItems.any { it.durationMs <= 0L }) {
                val resolvedTop = withContext(Dispatchers.IO) {
                    topItems.map { item ->
                        if (item.durationMs > 0L) item
                        else {
                            val dur = RecordingsRepository.resolveDurationMs(app, item)
                            if (dur > 0L) item.copy(durationMs = dur, formattedDuration = formatClock(dur)) else item
                        }
                    }
                }
                val keys = resolvedTop.map { it.title.lowercase() }.toSet()
                scannedRecordings.value = resolvedTop.map { it.toRecentAudio() } + rawItems.drop(RECENTS_MAX).map { it.toRecentAudio() } + privRecs.filter { it.title.lowercase() !in keys }
            }
        }
    }

    fun delete(item: RecentAudio) = viewModelScope.launch {
        val app = getApplication<Application>()
        withContext(Dispatchers.IO) {
            if (item.filePath.isNotBlank() && File(item.filePath).exists()) {
                val isTranscript = item.id.startsWith("txt:") || item.filePath.endsWith(".txt", ignoreCase = true)
                RecordingsRepository.deleteFile(app, item.filePath, deleteTranscriptTwins = isTranscript)
            }
            store.delete(item.id)
        }
        refresh()
    }

    fun rename(item: RecentAudio, newTitle: String, onDone: (Boolean, String) -> Unit) = viewModelScope.launch {
        val app = getApplication<Application>()
        if (item.filePath.isBlank() || !File(item.filePath).exists()) {
            onDone(false, "File not found on device")
            return@launch
        }
        val res = withContext(Dispatchers.IO) {
            RecordingsRepository.renameWithTwins(app, item.filePath, newTitle)
        }
        refresh()
        res.fold(
            onSuccess = { onDone(true, "Renamed to ${it.nameWithoutExtension}") },
            onFailure = { onDone(false, it.message ?: "Rename failed") },
        )
    }

    companion object {
        private const val RECENTS_MAX = 100
        val Factory = viewModelFactory {
            initializer { HomeViewModel(this[APPLICATION_KEY]!!) }
        }
    }
}
