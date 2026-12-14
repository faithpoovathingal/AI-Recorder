package com.faithpoovathingal.airecorder.ui.home

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.ViewModelProvider.AndroidViewModelFactory.Companion.APPLICATION_KEY
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.initializer
import androidx.lifecycle.viewmodel.viewModelFactory
import com.faithpoovathingal.airecorder.data.audio.RecordingsRepository
import com.faithpoovathingal.airecorder.ui.formatClock
import com.faithpoovathingal.airecorder.data.library.LibraryStore
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

// Feeds Home's Recents from scanned recordings (MIUI + App) and kept library items.
class HomeViewModel(application: Application) : AndroidViewModel(application) {

    private val store = LibraryStore(application)
    private val scannedRecordings = MutableStateFlow<List<RecentAudio>>(emptyList())

    val recents: StateFlow<List<RecentAudio>> =
        combine(store.items, scannedRecordings) { libItems, recs ->
            val libraryRecents = libItems.map { it.toRecentAudio() }
            (recs + libraryRecents).take(RECENTS_MAX)
        }.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), emptyList())

    init {
        refresh()
        viewModelScope.launch { store.sweepExpired() }
    }

    fun refresh() {
        viewModelScope.launch {
            val app = getApplication<Application>()
            val rawItems = withContext(Dispatchers.IO) {
                RecordingsRepository.scanAllRecordings(app)
            }
            scannedRecordings.value = rawItems.map { it.toRecentAudio() }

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
        private const val RECENTS_MAX = 5
        val Factory = viewModelFactory {
            initializer { HomeViewModel(this[APPLICATION_KEY]!!) }
        }
    }
}
