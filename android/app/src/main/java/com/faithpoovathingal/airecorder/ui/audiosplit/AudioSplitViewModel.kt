package com.faithpoovathingal.airecorder.ui.audiosplit

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.ViewModelProvider.AndroidViewModelFactory.Companion.APPLICATION_KEY
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.initializer
import androidx.lifecycle.viewmodel.viewModelFactory
import androidx.work.ExistingWorkPolicy
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.WorkInfo
import androidx.work.WorkManager
import androidx.work.workDataOf
import com.faithpoovathingal.airecorder.data.audio.AudioSplit
import com.faithpoovathingal.airecorder.data.audio.AudioSplitPlan
import com.faithpoovathingal.airecorder.data.audio.AudioSplitWorker
import com.faithpoovathingal.airecorder.data.audio.ClipRange
import com.faithpoovathingal.airecorder.data.audio.RangePlayer
import com.faithpoovathingal.airecorder.data.audio.WaveformGenerator
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

enum class SplitUnit { SECONDS, MINUTES }

data class AudioSplitUiState(
    val title: String = "",
    val totalMs: Long = 0,
    val value: Int = 60,
    val unit: SplitUnit = SplitUnit.SECONDS,
    val clips: List<ClipRange> = emptyList(),
    val waveform: List<Float> = emptyList(),
    val isPlaying: Boolean = false,
    val positionMs: Long = 0,   // within the selection (0..totalMs)
    val playingClip: Int = -1,  // -1 = whole selection, else the clip index
    val splitting: Boolean = false,
    val splitProgress: Int = 0,
    val savedCount: Int = 0,    // >0 once clips are saved (drives the confirmation)
    val error: String? = null,
) {
    val segmentMs: Long get() = if (unit == SplitUnit.MINUTES) value * 60_000L else value * 1_000L
}

class AudioSplitViewModel(
    application: Application,
    title: String,
    source: String,
    private val startMs: Long,
    private val endMs: Long,
) : AndroidViewModel(application) {

    private val workManager = WorkManager.getInstance(application)
    private val splitSource = source
    private val resolvedEndMs = if (endMs <= startMs) {
        com.faithpoovathingal.airecorder.data.audio.AudioMetadataReader.read(application, source).durationMs
    } else endMs
    private val total = (resolvedEndMs - startMs).coerceAtLeast(0)
    private var recomputeJob: Job? = null
    @Volatile private var splitInitiated = false

    private val rangePlayer = RangePlayer(application, viewModelScope, onUpdate = { playing, pos ->
        _uiState.update { it.copy(isPlaying = playing, positionMs = (pos - startMs).coerceIn(0, total)) }
    })

    private val _uiState = MutableStateFlow(
        AudioSplitUiState(title = title, totalMs = total).recompute(),
    )
    val uiState: StateFlow<AudioSplitUiState> = _uiState.asStateFlow()

    init {
        rangePlayer.setSource(source)
        viewModelScope.launch {
            val bars = WaveformGenerator.generate(getApplication(), source)
            _uiState.update { it.copy(waveform = bars) }
        }
        viewModelScope.launch {
            workManager.getWorkInfosForUniqueWorkFlow(AudioSplit.WORK_NAME).collect { observeSplit(it.firstOrNull()) }
        }
    }

    fun onSplit(extension: String, bitrate: String?, mime: String) {
        if (_uiState.value.splitting) return
        rangePlayer.pause()
        splitInitiated = true
        _uiState.update { it.copy(splitting = true, splitProgress = 0, savedCount = 0, error = null) }
        val data = workDataOf(
            AudioSplit.KEY_SOURCE to splitSource,
            AudioSplit.KEY_START_MS to startMs,
            AudioSplit.KEY_END_MS to resolvedEndMs,
            AudioSplit.KEY_SEGMENT_MS to _uiState.value.segmentMs,
            AudioSplit.KEY_TITLE to _uiState.value.title,
            AudioSplit.KEY_EXTENSION to extension,
            AudioSplit.KEY_BITRATE to bitrate,
            AudioSplit.KEY_MIME to mime,
        )
        workManager.enqueueUniqueWork(
            AudioSplit.WORK_NAME,
            ExistingWorkPolicy.REPLACE,
            OneTimeWorkRequestBuilder<AudioSplitWorker>().setInputData(data).build(),
        )
    }

    fun onConsumeResult() = _uiState.update { it.copy(savedCount = 0, error = null) }

    private fun observeSplit(info: WorkInfo?) {
        if (info == null) return
        if (info.state == WorkInfo.State.RUNNING || info.state == WorkInfo.State.ENQUEUED) {
            splitInitiated = true
        }
        if (!splitInitiated) return
        when (info.state) {
            WorkInfo.State.ENQUEUED, WorkInfo.State.RUNNING -> {
                val p = info.progress.getInt(AudioSplit.KEY_PROGRESS, _uiState.value.splitProgress)
                _uiState.update { it.copy(splitting = true, splitProgress = p.coerceAtLeast(1)) }
            }
            WorkInfo.State.SUCCEEDED -> {
                splitInitiated = false
                _uiState.update { it.copy(splitting = false, splitProgress = 100, savedCount = info.outputData.getInt(AudioSplit.KEY_COUNT, 0)) }
            }
            WorkInfo.State.FAILED, WorkInfo.State.CANCELLED -> {
                splitInitiated = false
                _uiState.update { it.copy(splitting = false, error = info.outputData.getString(AudioSplit.KEY_ERROR) ?: "Split failed") }
            }
            else -> Unit
        }
    }

    // Big button: pause anything playing, otherwise play the whole selection.
    fun onPlayPause() {
        if (rangePlayer.isPlaying) { rangePlayer.pause(); return }
        _uiState.update { it.copy(playingClip = -1) }
        rangePlayer.play(startMs, resolvedEndMs)
    }

    // Tap a clip: pause it if it's the one playing, otherwise preview just that clip.
    fun onPlayClip(index: Int) {
        val clip = _uiState.value.clips.getOrNull(index) ?: return
        if (rangePlayer.isPlaying && _uiState.value.playingClip == index) { rangePlayer.pause(); return }
        _uiState.update { it.copy(playingClip = index) }
        rangePlayer.play(startMs + clip.startMs, startMs + clip.endMs)
    }

    fun onUnitChange(unit: SplitUnit) {
        if (unit == _uiState.value.unit) return
        stopForRetarget()
        val value = if (unit == SplitUnit.MINUTES) 1 else 30
        _uiState.update { it.copy(unit = unit, value = value) }
        scheduleRecompute()
    }

    fun stepUp() = step(+1)
    fun stepDown() = step(-1)

    // Seconds step by 1, minutes by 1; clamped to sensible bounds.
    private fun step(dir: Int) {
        stopForRetarget()
        _uiState.update {
            val max = if (it.unit == SplitUnit.MINUTES) 60 else 600
            it.copy(value = (it.value + dir).coerceIn(1, max))
        }
        scheduleRecompute()
    }

    // The value updates live, but recomputing the clip breakdown (preview + stats) is
    // debounced so holding +/- doesn't thrash through hundreds of layouts per second.
    private fun scheduleRecompute() {
        recomputeJob?.cancel()
        recomputeJob = viewModelScope.launch {
            delay(180)
            _uiState.update { it.copy(clips = AudioSplitPlan.parts(it.totalMs, it.segmentMs)) }
        }
    }

    // Clip boundaries are about to change — stop any clip preview so the index stays valid.
    private fun stopForRetarget() {
        if (_uiState.value.playingClip != -1) {
            rangePlayer.pause()
            _uiState.update { it.copy(playingClip = -1, positionMs = 0) }
        }
    }

    private fun AudioSplitUiState.recompute(): AudioSplitUiState =
        copy(clips = AudioSplitPlan.parts(totalMs, segmentMs))

    override fun onCleared() {
        recomputeJob?.cancel()
        rangePlayer.release()
    }

    companion object {
        fun factory(title: String, source: String, startMs: Long, endMs: Long) = viewModelFactory {
            initializer { AudioSplitViewModel(this[APPLICATION_KEY]!!, title, source, startMs, endMs) }
        }
    }
}
