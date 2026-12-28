package com.faithpoovathingal.airecorder.data.settings

import android.content.Context
import androidx.datastore.preferences.core.booleanPreferencesKey
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import com.faithpoovathingal.airecorder.BuildConfig
import com.faithpoovathingal.airecorder.data.gemini.GeminiTranscriber
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.map

private val Context.settingsDataStore by preferencesDataStore(name = "settings")

enum class ThemeMode(val key: String, val label: String) {
    DARK("dark", "Dark"),
    LIGHT("light", "Light"),
    SYSTEM("system", "System Default");

    companion object {
        fun from(key: String?): ThemeMode = entries.firstOrNull { it.key == key } ?: DARK
    }
}

enum class RecordQuality(
    val key: String,
    val label: String,
    val subtitle: String,
    val bitrate: Int,
    val sampleRate: Int,
) {
    COMPACT("compact", "Standard · 64 kbps", "~28 MB/hr · Compact for long interviews", 64_000, 32000),
    HIGH("high", "High · 128 kbps", "~56 MB/hr · Crisp voice (Default)", 128_000, 44100),
    STUDIO("studio", "Ultra · 256 kbps", "~112 MB/hr · Studio clarity", 256_000, 48000);

    companion object {
        fun from(key: String?): RecordQuality = entries.firstOrNull { it.key == key } ?: HIGH
    }
}

class SettingsStore(private val context: Context) {

    private val vocalKey = stringPreferencesKey("vocal_format")
    private val accentKey = stringPreferencesKey("accent_color")
    private val themeModeKey = stringPreferencesKey("theme_mode")
    private val recordQualityKey = stringPreferencesKey("record_quality")
    private val autoPauseCallKey = booleanPreferencesKey("auto_pause_call")
    private val apiKeysPref = stringPreferencesKey("gemini_api_keys")
    private val cloudSyncEnabledPref = booleanPreferencesKey("cloud_sync_enabled")
    private val syncServerUrlPref = stringPreferencesKey("sync_server_url")
    private val syncApiKeyPref = stringPreferencesKey("sync_api_key")
    private val appLanguagePref = stringPreferencesKey("app_language")

    val vocalFormat: Flow<StemFormat> = context.settingsDataStore.data.map { StemFormat.from(it[vocalKey]) }
    val accentColor: Flow<String?> = context.settingsDataStore.data.map { it[accentKey] }
    val themeMode: Flow<ThemeMode> = context.settingsDataStore.data.map { ThemeMode.from(it[themeModeKey]) }
    val recordQuality: Flow<RecordQuality> = context.settingsDataStore.data.map { RecordQuality.from(it[recordQualityKey]) }
    val autoPauseOnCall: Flow<Boolean> = context.settingsDataStore.data.map { it[autoPauseCallKey] ?: true }

    /**
     * All configured Gemini API keys, in priority order. Keys are stored newline-separated.
     * If none are set, the built-in default key is used.
     */
    val geminiApiKeys: Flow<List<String>> = context.settingsDataStore.data.map { prefs ->
        val stored = prefs[apiKeysPref] ?: BuildConfig.DEFAULT_GEMINI_API_KEYS
        stored.split('\n', ',')
            .map { it.trim() }
            .filter { it.isNotBlank() }
            .distinct()
    }

    // Cloud sync — user configures Server URL and API Key in Settings (or seeded by private build)
    val cloudSyncEnabled: Flow<Boolean> = context.settingsDataStore.data.map {
        it[cloudSyncEnabledPref] ?: BuildConfig.DEFAULT_CLOUD_SYNC_ENABLED
    }
    val syncServerUrl: Flow<String> = context.settingsDataStore.data.map {
        (it[syncServerUrlPref] ?: BuildConfig.DEFAULT_SYNC_SERVER_URL).trim()
    }
    val syncApiKey: Flow<String> = context.settingsDataStore.data.map {
        (it[syncApiKeyPref] ?: BuildConfig.DEFAULT_SYNC_API_KEY).trim()
    }
    val appLanguage: Flow<AppLanguage> = context.settingsDataStore.data.map {
        AppLanguage.fromCode(it[appLanguagePref])
    }

    /**
     * Persists private-build defaults into DataStore once on first launch (only when
     * DataStore has no saved values yet). This ensures user-added keys are never
     * overwritten and seeded keys survive future updates from public GitHub releases.
     */
    suspend fun seedDefaultsIfNeeded() {
        context.settingsDataStore.edit { prefs ->
            if (prefs[apiKeysPref] == null && BuildConfig.DEFAULT_GEMINI_API_KEYS.isNotBlank()) {
                val cleaned = BuildConfig.DEFAULT_GEMINI_API_KEYS.split('\n', ',')
                    .map { it.trim() }
                    .filter { it.isNotBlank() }
                    .distinct()
                if (cleaned.isNotEmpty()) prefs[apiKeysPref] = cleaned.joinToString("\n")
            }
            if (prefs[syncServerUrlPref] == null && BuildConfig.DEFAULT_SYNC_SERVER_URL.isNotBlank()) {
                prefs[syncServerUrlPref] = BuildConfig.DEFAULT_SYNC_SERVER_URL.trim()
            }
            if (prefs[syncApiKeyPref] == null && BuildConfig.DEFAULT_SYNC_API_KEY.isNotBlank()) {
                prefs[syncApiKeyPref] = BuildConfig.DEFAULT_SYNC_API_KEY.trim()
            }
            if (prefs[cloudSyncEnabledPref] == null && BuildConfig.DEFAULT_CLOUD_SYNC_ENABLED) {
                prefs[cloudSyncEnabledPref] = true
            }
        }
    }

    suspend fun setVocalFormat(format: StemFormat) {
        context.settingsDataStore.edit { it[vocalKey] = format.key }
    }

    suspend fun setAccentColor(key: String) {
        context.settingsDataStore.edit { it[accentKey] = key }
    }

    suspend fun setThemeMode(mode: ThemeMode) {
        context.settingsDataStore.edit { it[themeModeKey] = mode.key }
    }

    suspend fun setRecordQuality(quality: RecordQuality) {
        context.settingsDataStore.edit { it[recordQualityKey] = quality.key }
    }

    suspend fun setAutoPauseOnCall(enabled: Boolean) {
        context.settingsDataStore.edit { it[autoPauseCallKey] = enabled }
    }

    /**
     * Saves the full list of API keys (one per line). Blank input clears all custom keys
     * and falls back to the built-in default key.
     */
    suspend fun setGeminiApiKeys(keysText: String) {
        context.settingsDataStore.edit { prefs ->
            val cleaned = keysText.split('\n', ',')
                .map { it.trim() }
                .filter { it.isNotBlank() }
                .distinct()
            if (cleaned.isEmpty()) {
                prefs.remove(apiKeysPref)
            } else {
                prefs[apiKeysPref] = cleaned.joinToString("\n")
            }
        }
    }

    suspend fun setCloudSyncEnabled(enabled: Boolean) {
        context.settingsDataStore.edit { it[cloudSyncEnabledPref] = enabled }
    }

    suspend fun setSyncServerUrl(url: String) {
        context.settingsDataStore.edit { it[syncServerUrlPref] = url.trim() }
    }

    suspend fun setSyncApiKey(key: String) {
        context.settingsDataStore.edit { it[syncApiKeyPref] = key.trim() }
    }

    suspend fun setAppLanguage(code: String) {
        context.settingsDataStore.edit { it[appLanguagePref] = AppLanguage.fromCode(code).code }
    }
}
