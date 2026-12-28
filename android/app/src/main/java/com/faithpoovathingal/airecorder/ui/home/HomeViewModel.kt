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
import com.faithpoovathingal.airecorder.ui.formatClock
import com.faithpoovathingal.airecorder.ui.relativeTime
import com.faithpoovathingal.airecorder.data.library.LibraryStore
import java.io.File
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

// Feeds Home's Recents from scanned recordings (MIUI + App), saved/synced transcripts, and kept library items.
class HomeViewModel(application: Application) : AndroidViewModel(application) {

    private val store = LibraryStore(application)
    private val scannedRecordings = MutableStateFlow<List<RecentAudio>>(emptyList())
    private val savedTranscripts = MutableStateFlow<List<RecentAudio>>(emptyList())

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
        val dir = File(
            Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOCUMENTS),
            AIRecorderStorage.transcripts,
        )
        if (!dir.exists()) return emptyList()
        return dir.listFiles { f -> f.isFile && f.extension.equals("txt", ignoreCase = true) }
            ?.sortedByDescending { it.lastModified() }
            ?.map { file ->
                val kb = (file.length() / 1024).coerceAtLeast(1)
                RecentAudio(
                    id = "txt:${file.absolutePath}",
                    title = file.nameWithoutExtension,
                    duration = "${kb} KB",
                    timeAgo = relativeTime(file.lastModified()),
                    type = ProcessType.TRANSCRIPT_DONE,
                    filePath = file.absolutePath,
                    hasTranscript = true,
                )
            }
            ?: emptyList()
    }

    fun refresh() {
        viewModelScope.launch {
            val app = getApplication<Application>()
            // Load local transcripts immediately
            savedTranscripts.value = withContext(Dispatchers.IO) { scanLocalTranscripts() }

            val rawItems = withContext(Dispatchers.IO) {
                RecordingsRepository.scanAllRecordings(app)
            }
            scannedRecordings.value = rawItems.map { it.toRecentAudio() }

            // Pull any new/updated transcripts & audio from Oracle Cloud Sync in background
            launch {
                val pulled = CloudSyncManager.pullMissingTranscripts(app)
                if (pulled > 0) {
                    savedTranscripts.value = withContext(Dispatchers.IO) { scanLocalTranscripts() }
                    val refreshedRecs = withContext(Dispatchers.IO) { RecordingsRepository.scanAllRecordings(app) }
                    scannedRecordings.value = refreshedRecs.map { it.toRecentAudio() }
                }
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
                val updatedList = resolvedTop + rawItems.drop(RECENTS_MAX)
                scannedRecordings.value = updatedList.map { it.toRecentAudio() }
            }
        }
    }

    fun delete(id: String) = viewModelScope.launch {
        store.delete(id)
        refresh()
    }

    companion object {
        private const val RECENTS_MAX = 100
        val Factory = viewModelFactory {
            initializer { HomeViewModel(this[APPLICATION_KEY]!!) }
        }
    }
}
