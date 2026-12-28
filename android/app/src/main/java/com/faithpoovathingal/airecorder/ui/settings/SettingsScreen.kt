package com.faithpoovathingal.airecorder.ui.settings

import android.content.Context
import android.content.Intent
import android.provider.DocumentsContract
import android.widget.Toast
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.systemBars
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.KeyboardArrowRight
import androidx.compose.material.icons.automirrored.outlined.OpenInNew
import androidx.compose.material.icons.outlined.Check
import androidx.compose.material.icons.outlined.Cloud
import androidx.compose.material.icons.outlined.Code
import androidx.compose.material.icons.outlined.DarkMode
import androidx.compose.material.icons.outlined.Email
import androidx.compose.material.icons.outlined.FolderOpen
import androidx.compose.material.icons.outlined.GraphicEq
import androidx.compose.material.icons.outlined.Info
import androidx.compose.material.icons.outlined.Key
import androidx.compose.material.icons.outlined.Palette
import androidx.compose.material.icons.outlined.Person
import androidx.compose.material.icons.outlined.PhonePaused
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.RadioButton
import androidx.compose.material3.RadioButtonDefaults
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.faithpoovathingal.airecorder.R
import com.faithpoovathingal.airecorder.data.gemini.GeminiTranscriber
import com.faithpoovathingal.airecorder.data.settings.RecordQuality
import com.faithpoovathingal.airecorder.data.settings.ThemeMode
import com.faithpoovathingal.airecorder.ui.components.AppHeader
import com.faithpoovathingal.airecorder.ui.components.DeveloperFooter
import com.faithpoovathingal.airecorder.ui.theme.LocalAccent
import com.faithpoovathingal.airecorder.ui.theme.Outline
import com.faithpoovathingal.airecorder.ui.theme.Surface
import com.faithpoovathingal.airecorder.ui.theme.SurfaceElevated
import com.faithpoovathingal.airecorder.ui.theme.TextPrimary
import com.faithpoovathingal.airecorder.ui.theme.TextSecondary

@Composable
fun SettingsScreen(
    uiState: SettingsUiState,
    onBack: () -> Unit,
    onOpenTheme: () -> Unit,
    onOpenAbout: () -> Unit,
    onSelectThemeMode: (ThemeMode) -> Unit = {},
    onSelectRecordQuality: (RecordQuality) -> Unit = {},
    onToggleAutoPause: (Boolean) -> Unit = {},
    onSaveApiKeys: (String) -> Unit = {},
    onSaveCloudSync: (String, String) -> Unit = { _, _ -> },
    onSelectLanguage: (com.faithpoovathingal.airecorder.data.settings.AppLanguage) -> Unit = {},
    modifier: Modifier = Modifier,
) {
    val context = LocalContext.current
    val uriHandler = LocalUriHandler.current
    val accent = LocalAccent.current

    var showThemeModeDialog by remember { mutableStateOf(false) }
    var showQualityDialog by remember { mutableStateOf(false) }
    var showApiKeyDialog by remember { mutableStateOf(false) }
    var showCloudSyncDialog by remember { mutableStateOf(false) }
    var showLanguageDialog by remember { mutableStateOf(false) }

    Column(
        modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.background)
            .windowInsetsPadding(WindowInsets.systemBars)
            .padding(horizontal = 20.dp),
    ) {
        AppHeader(onBack)

        Column(
            Modifier
                .weight(1f)
                .verticalScroll(rememberScrollState()),
        ) {
            Spacer(Modifier.height(8.dp))
            Text(stringResource(R.string.settings_title), style = MaterialTheme.typography.headlineMedium, color = TextPrimary)
            Spacer(Modifier.height(22.dp))

            // 1. Appearance
            GroupLabel(stringResource(R.string.settings_group_appearance))
            SettingRow(
                icon = Icons.Outlined.DarkMode,
                iconTint = accent.base,
                title = "Theme mode",
                subtitle = "Dark, Light, or follow System",
                value = uiState.themeMode.label,
                onClick = { showThemeModeDialog = true },
            )
            Spacer(Modifier.height(10.dp))
            SettingRow(
                icon = Icons.Outlined.Palette,
                iconTint = uiState.accent.base,
                title = stringResource(R.string.settings_theme_title),
                subtitle = stringResource(R.string.settings_theme_desc),
                value = uiState.accent.label,
                onClick = onOpenTheme,
            )

            // 2. Recording Customization
            Spacer(Modifier.height(24.dp))
            GroupLabel("Recording")
            SettingRow(
                icon = Icons.Outlined.GraphicEq,
                iconTint = accent.base,
                title = "Recording quality",
                subtitle = "Bitrate & clarity for interviews",
                value = uiState.recordQuality.label.substringBefore(" ·"),
                onClick = { showQualityDialog = true },
            )
            Spacer(Modifier.height(10.dp))
            ToggleSettingRow(
                icon = Icons.Outlined.PhonePaused,
                iconTint = accent.base,
                title = "Auto-pause on calls",
                subtitle = "Pause safely during incoming calls",
                checked = uiState.autoPauseOnCall,
                onCheckedChange = onToggleAutoPause,
            )

            // 3. AI Transcription
            Spacer(Modifier.height(24.dp))
            GroupLabel("Region & Language")
            SettingRow(
                icon = Icons.Outlined.GraphicEq,
                iconTint = accent.base,
                title = "Language & region",
                subtitle = "Transcription, keyboard, voice mic, AI Rewrite & OCR",
                value = "${uiState.appLanguage.name} (${uiState.appLanguage.speechLocale})",
                onClick = { showLanguageDialog = true },
            )
            Spacer(Modifier.height(24.dp))
            GroupLabel("AI Transcription")
            val keyCount = uiState.geminiApiKeys.size
            val maskedKey = if (keyCount == 1) {
                val k = uiState.geminiApiKeys.first()
                if (k.length > 12) "${k.take(7)}…${k.takeLast(4)}" else "Configured"
            } else {
                "${keyCount} keys configured"
            }
            SettingRow(
                icon = Icons.Outlined.Key,
                iconTint = accent.base,
                title = "Gemini API keys",
                subtitle = "Auto-switches when a key's limit is reached",
                value = maskedKey,
                onClick = { showApiKeyDialog = true },
            )
            Spacer(Modifier.height(10.dp))
            val syncStatus = if (uiState.syncServerUrl.isNotBlank() && uiState.syncApiKey.isNotBlank()) "Configured" else "Not set"
            SettingRow(
                icon = Icons.Outlined.Cloud,
                iconTint = accent.base,
                title = "Cloud Sync Server",
                subtitle = "Sync recordings & transcripts with PC",
                value = syncStatus,
                onClick = { showCloudSyncDialog = true },
            )

            // 4. Storage
            Spacer(Modifier.height(24.dp))
            GroupLabel(stringResource(R.string.settings_group_storage))
            SettingRow(
                icon = Icons.Outlined.FolderOpen,
                iconTint = TextSecondary,
                title = stringResource(R.string.settings_open_folder_title),
                subtitle = stringResource(R.string.settings_open_folder_desc),
                trailing = Icons.AutoMirrored.Outlined.OpenInNew,
                onClick = {
                    if (!openAIRecorderFolder(context)) {
                        Toast.makeText(context, R.string.settings_open_folder_failed, Toast.LENGTH_SHORT).show()
                    }
                },
            )

            // 5. Developer Details
            Spacer(Modifier.height(24.dp))
            GroupLabel("Developer")
            SettingRow(
                icon = Icons.Outlined.Person,
                iconTint = accent.base,
                title = stringResource(R.string.footer_developer_name),
                subtitle = "App creator & maintainer",
                trailing = Icons.AutoMirrored.Outlined.OpenInNew,
                onClick = { uriHandler.openUri(context.getString(R.string.repo_url)) },
            )
            Spacer(Modifier.height(10.dp))
            SettingRow(
                icon = Icons.Outlined.Code,
                iconTint = TextSecondary,
                title = "GitHub Repositories",
                subtitle = stringResource(R.string.about_github_desc),
                trailing = Icons.AutoMirrored.Outlined.OpenInNew,
                onClick = { uriHandler.openUri(context.getString(R.string.repo_url)) },
            )
            Spacer(Modifier.height(10.dp))
            SettingRow(
                icon = Icons.Outlined.Email,
                iconTint = TextSecondary,
                title = "Email",
                subtitle = "faithpoovathingal@gmail.com",
                trailing = Icons.AutoMirrored.Outlined.OpenInNew,
                onClick = { uriHandler.openUri("mailto:faithpoovathingal@gmail.com") },
            )

            // 6. About
            Spacer(Modifier.height(24.dp))
            GroupLabel(stringResource(R.string.settings_group_about))
            SettingRow(
                icon = Icons.Outlined.Info,
                iconTint = TextSecondary,
                title = stringResource(R.string.settings_about_title),
                subtitle = stringResource(R.string.settings_about_desc),
                onClick = onOpenAbout,
            )

            Spacer(Modifier.height(20.dp))
            DeveloperFooter()
            Spacer(Modifier.height(12.dp))
        }
    }

    if (showThemeModeDialog) {
        AlertDialog(
            onDismissRequest = { showThemeModeDialog = false },
            containerColor = Surface,
            title = { Text("Theme mode", color = TextPrimary) },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    ThemeMode.entries.forEach { mode ->
                        Row(
                            Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(12.dp))
                                .clickable {
                                    onSelectThemeMode(mode)
                                    showThemeModeDialog = false
                                }
                                .padding(horizontal = 8.dp, vertical = 10.dp),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            RadioButton(
                                selected = uiState.themeMode == mode,
                                onClick = {
                                    onSelectThemeMode(mode)
                                    showThemeModeDialog = false
                                },
                                colors = RadioButtonDefaults.colors(selectedColor = accent.base),
                            )
                            Spacer(Modifier.width(8.dp))
                            Text(mode.label, style = MaterialTheme.typography.bodyLarge, color = TextPrimary)
                        }
                    }
                }
            },
            confirmButton = {
                TextButton(onClick = { showThemeModeDialog = false }) {
                    Text("Close", color = accent.base)
                }
            },
        )
    }

    if (showQualityDialog) {
        AlertDialog(
            onDismissRequest = { showQualityDialog = false },
            containerColor = Surface,
            title = { Text("Recording quality", color = TextPrimary) },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    RecordQuality.entries.forEach { q ->
                        val selected = uiState.recordQuality == q
                        Row(
                            Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(12.dp))
                                .background(if (selected) accent.base.copy(alpha = 0.14f) else SurfaceElevated)
                                .clickable {
                                    onSelectRecordQuality(q)
                                    showQualityDialog = false
                                }
                                .padding(12.dp),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Column(Modifier.weight(1f)) {
                                Text(q.label, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold, color = TextPrimary)
                                Spacer(Modifier.height(2.dp))
                                Text(q.subtitle, style = MaterialTheme.typography.bodySmall, color = TextSecondary)
                            }
                            if (selected) {
                                Icon(Icons.Outlined.Check, null, tint = accent.base, modifier = Modifier.size(20.dp))
                            }
                        }
                    }
                }
            },
            confirmButton = {
                TextButton(onClick = { showQualityDialog = false }) {
                    Text("Close", color = accent.base)
                }
            },
        )
    }

    if (showLanguageDialog) {
        AlertDialog(
            onDismissRequest = { showLanguageDialog = false },
            containerColor = Surface,
            title = { Text("Region & Language", color = TextPrimary) },
            text = {
                Column(
                    Modifier
                        .fillMaxWidth()
                        .height(340.dp)
                        .verticalScroll(rememberScrollState()),
                    verticalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    com.faithpoovathingal.airecorder.data.settings.AppLanguage.ALL.forEach { lang ->
                        val selected = uiState.appLanguage.code == lang.code
                        Row(
                            Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(12.dp))
                                .background(if (selected) accent.base.copy(alpha = 0.14f) else SurfaceElevated)
                                .clickable {
                                    onSelectLanguage(lang)
                                    showLanguageDialog = false
                                }
                                .padding(horizontal = 12.dp, vertical = 10.dp),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Column(Modifier.weight(1f)) {
                                Text(
                                    "${lang.name} — ${lang.nativeName}",
                                    style = MaterialTheme.typography.bodyMedium,
                                    color = TextPrimary,
                                )
                                Text(
                                    "${lang.region} · ${lang.speechLocale}${lang.keyboardLabel?.let { " · $it" } ?: ""}",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = TextSecondary,
                                )
                            }
                            if (selected) {
                                Icon(Icons.Outlined.Check, null, tint = accent.base, modifier = Modifier.size(18.dp))
                            }
                        }
                    }
                }
            },
            confirmButton = {
                TextButton(onClick = { showLanguageDialog = false }) {
                    Text("Close", color = accent.base)
                }
            },
        )
    }

    if (showApiKeyDialog) {
        var keysDraft by remember(uiState.geminiApiKeys) {
            mutableStateOf(uiState.geminiApiKeys.joinToString("\n"))
        }
        AlertDialog(
            onDismissRequest = { showApiKeyDialog = false },
            containerColor = Surface,
            title = { Text("Gemini API keys", color = TextPrimary) },
            text = {
                Column {
                    Text(
                        "Paste one key per line. When a key's limit is reached, the next key is used automatically.",
                        style = MaterialTheme.typography.bodySmall,
                        color = TextSecondary,
                    )
                    Spacer(Modifier.height(12.dp))
                    OutlinedTextField(
                        value = keysDraft,
                        onValueChange = { keysDraft = it },
                        minLines = 4,
                        maxLines = 8,
                        modifier = Modifier.fillMaxWidth(),
                        colors = OutlinedTextFieldDefaults.colors(
                            focusedBorderColor = accent.base,
                            unfocusedBorderColor = Outline,
                            focusedTextColor = TextPrimary,
                            unfocusedTextColor = TextPrimary,
                        ),
                    )
                    Spacer(Modifier.height(8.dp))
                    val draftCount = keysDraft.split('\n', ',').map { it.trim() }.count { it.isNotBlank() }
                    Text(
                        "$draftCount key(s) will be saved · used in order",
                        style = MaterialTheme.typography.labelSmall,
                        color = TextSecondary,
                    )
                }
            },
            dismissButton = {
                TextButton(onClick = {
                    onSaveApiKeys("")
                    showApiKeyDialog = false
                }) {
                    Text("Reset Default", color = TextSecondary)
                }
            },
            confirmButton = {
                TextButton(onClick = {
                    onSaveApiKeys(keysDraft)
                    showApiKeyDialog = false
                }) {
                    Text("Save", color = accent.base)
                }
            },
        )
    }

    if (showCloudSyncDialog) {
        var urlDraft by remember(uiState.syncServerUrl) { mutableStateOf(uiState.syncServerUrl) }
        var keyDraft by remember(uiState.syncApiKey) { mutableStateOf(uiState.syncApiKey) }
        AlertDialog(
            onDismissRequest = { showCloudSyncDialog = false },
            containerColor = Surface,
            title = { Text("Cloud Sync Server", color = TextPrimary) },
            text = {
                Column {
                    Text(
                        "Enter your private sync server URL and API key. Stored only on this device.",
                        style = MaterialTheme.typography.bodySmall,
                        color = TextSecondary,
                    )
                    Spacer(Modifier.height(12.dp))
                    OutlinedTextField(
                        value = urlDraft,
                        onValueChange = { urlDraft = it },
                        label = { Text("Server URL") },
                        placeholder = { Text("http://your-server-ip/air-sync") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                        colors = OutlinedTextFieldDefaults.colors(
                            focusedBorderColor = accent.base,
                            unfocusedBorderColor = Outline,
                            focusedTextColor = TextPrimary,
                            unfocusedTextColor = TextPrimary,
                        ),
                    )
                    Spacer(Modifier.height(10.dp))
                    OutlinedTextField(
                        value = keyDraft,
                        onValueChange = { keyDraft = it },
                        label = { Text("Sync API Key") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                        colors = OutlinedTextFieldDefaults.colors(
                            focusedBorderColor = accent.base,
                            unfocusedBorderColor = Outline,
                            focusedTextColor = TextPrimary,
                            unfocusedTextColor = TextPrimary,
                        ),
                    )
                }
            },
            dismissButton = {
                TextButton(onClick = { showCloudSyncDialog = false }) {
                    Text("Cancel", color = TextSecondary)
                }
            },
            confirmButton = {
                TextButton(onClick = {
                    onSaveCloudSync(urlDraft.trim(), keyDraft.trim())
                    showCloudSyncDialog = false
                }) {
                    Text("Save", color = accent.base)
                }
            },
        )
    }
}

@Composable
private fun GroupLabel(text: String) {
    Text(text, style = MaterialTheme.typography.titleSmall, color = TextSecondary)
    Spacer(Modifier.height(10.dp))
}

@Composable
private fun SettingRow(
    icon: ImageVector,
    iconTint: Color,
    title: String,
    subtitle: String,
    value: String? = null,
    trailing: ImageVector = Icons.AutoMirrored.Outlined.KeyboardArrowRight,
    onClick: () -> Unit,
) {
    Row(
        Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(16.dp))
            .background(Surface)
            .border(1.dp, Outline, RoundedCornerShape(16.dp))
            .clickable(onClick = onClick)
            .padding(16.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Icon(icon, null, tint = iconTint, modifier = Modifier.size(22.dp))
        Spacer(Modifier.width(14.dp))
        Column(Modifier.weight(1f)) {
            Text(title, style = MaterialTheme.typography.titleMedium, color = TextPrimary)
            Spacer(Modifier.height(2.dp))
            Text(subtitle, style = MaterialTheme.typography.bodySmall, color = TextSecondary)
        }
        if (value != null) {
            Spacer(Modifier.width(10.dp))
            Text(value, style = MaterialTheme.typography.bodyMedium, color = TextSecondary, textAlign = TextAlign.End)
        }
        Spacer(Modifier.width(4.dp))
        Icon(trailing, null, tint = TextSecondary, modifier = Modifier.size(20.dp))
    }
}

@Composable
private fun ToggleSettingRow(
    icon: ImageVector,
    iconTint: Color,
    title: String,
    subtitle: String,
    checked: Boolean,
    onCheckedChange: (Boolean) -> Unit,
) {
    val accent = LocalAccent.current
    Row(
        Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(16.dp))
            .background(Surface)
            .border(1.dp, Outline, RoundedCornerShape(16.dp))
            .clickable { onCheckedChange(!checked) }
            .padding(horizontal = 16.dp, vertical = 12.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Icon(icon, null, tint = iconTint, modifier = Modifier.size(22.dp))
        Spacer(Modifier.width(14.dp))
        Column(Modifier.weight(1f)) {
            Text(title, style = MaterialTheme.typography.titleMedium, color = TextPrimary)
            Spacer(Modifier.height(2.dp))
            Text(subtitle, style = MaterialTheme.typography.bodySmall, color = TextSecondary)
        }
        Spacer(Modifier.width(10.dp))
        Switch(
            checked = checked,
            onCheckedChange = onCheckedChange,
            colors = SwitchDefaults.colors(
                checkedThumbColor = accent.onAccent,
                checkedTrackColor = accent.base,
            ),
        )
    }
}

private fun openAIRecorderFolder(context: Context): Boolean {
    val authority = "com.android.externalstorage.documents"
    val docIds = listOf("primary:AI Splitter", "primary:Music/AI Recorder", "primary:Music/Audio Splitter", "primary:Music")
    val candidates = buildList {
        for (id in docIds) {
            val docUri = DocumentsContract.buildDocumentUri(authority, id)
            val treeUri = DocumentsContract.buildTreeDocumentUri(authority, id)
            add(Intent(Intent.ACTION_VIEW).setDataAndType(docUri, DocumentsContract.Document.MIME_TYPE_DIR))
            add(Intent("android.provider.action.BROWSE").setData(treeUri))
        }
    }
    for (intent in candidates) {
        intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        try {
            context.startActivity(intent)
            return true
        } catch (_: Exception) {
        }
    }
    return false
}
