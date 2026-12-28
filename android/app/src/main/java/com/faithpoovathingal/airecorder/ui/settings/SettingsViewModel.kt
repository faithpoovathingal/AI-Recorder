package com.faithpoovathingal.airecorder.ui.settings

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.ViewModelProvider.AndroidViewModelFactory.Companion.APPLICATION_KEY
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.initializer
import androidx.lifecycle.viewmodel.viewModelFactory
import com.faithpoovathingal.airecorder.data.gemini.GeminiTranscriber
import com.faithpoovathingal.airecorder.data.settings.AppLanguage
import com.faithpoovathingal.airecorder.data.settings.RecordQuality
import com.faithpoovathingal.airecorder.data.settings.SettingsStore
import com.faithpoovathingal.airecorder.data.settings.StemFormat
import com.faithpoovathingal.airecorder.data.settings.ThemeMode
import com.faithpoovathingal.airecorder.ui.theme.Accent
import com.faithpoovathingal.airecorder.ui.theme.DefaultAccent
import com.faithpoovathingal.airecorder.ui.theme.accentFor
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch

data class SettingsUiState(
    val vocalFormat: StemFormat = StemFormat.M4A,
    val accent: Accent = DefaultAccent,
    val themeMode: ThemeMode = ThemeMode.DARK,
    val recordQuality: RecordQuality = RecordQuality.HIGH,
    val autoPauseOnCall: Boolean = true,
    val geminiApiKeys: List<String> = emptyList(),
    val syncServerUrl: String = "",
    val syncApiKey: String = "",
    val appLanguage: AppLanguage = AppLanguage.MALAYALAM,
)

class SettingsViewModel(application: Application) : AndroidViewModel(application) {

    private val store = SettingsStore(application)

    val uiState: StateFlow<SettingsUiState> =
        combine(
            store.vocalFormat,
            store.accentColor,
            store.themeMode,
            store.recordQuality,
            store.autoPauseOnCall,
            store.geminiApiKeys,
            store.syncServerUrl,
            store.syncApiKey,
            store.appLanguage,
        ) { values ->
            @Suppress("UNCHECKED_CAST")
            SettingsUiState(
                vocalFormat = values[0] as StemFormat,
                accent = accentFor(values[1] as String?),
                themeMode = values[2] as ThemeMode,
                recordQuality = values[3] as RecordQuality,
                autoPauseOnCall = values[4] as Boolean,
                geminiApiKeys = values[5] as List<String>,
                syncServerUrl = values[6] as String,
                syncApiKey = values[7] as String,
                appLanguage = values[8] as AppLanguage,
            )
        }.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), SettingsUiState())

    fun setVocalFormat(format: StemFormat) = viewModelScope.launch { store.setVocalFormat(format) }

    fun setAccent(accent: Accent) = viewModelScope.launch { store.setAccentColor(accent.key) }

    fun setThemeMode(mode: ThemeMode) = viewModelScope.launch { store.setThemeMode(mode) }

    fun setRecordQuality(quality: RecordQuality) = viewModelScope.launch { store.setRecordQuality(quality) }

    fun setAutoPauseOnCall(enabled: Boolean) = viewModelScope.launch { store.setAutoPauseOnCall(enabled) }

    /** Saves one key per line; blank lines and duplicates are dropped automatically. */
    fun setGeminiApiKeys(keysText: String) = viewModelScope.launch { store.setGeminiApiKeys(keysText) }

    fun setCloudSyncConfig(serverUrl: String, apiKey: String) = viewModelScope.launch {
        store.setSyncServerUrl(serverUrl)
        store.setSyncApiKey(apiKey)
        store.setCloudSyncEnabled(serverUrl.isNotBlank() && apiKey.isNotBlank())
    }

    fun setAppLanguage(language: AppLanguage) = viewModelScope.launch {
        store.setAppLanguage(language.code)
    }

    companion object {
        val Factory = viewModelFactory {
            initializer { SettingsViewModel(this[APPLICATION_KEY]!!) }
        }
    }
}
