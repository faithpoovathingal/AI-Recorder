package com.faithpoovathingal.airecorder.ui.youtube
import com.faithpoovathingal.airecorder.ui.theme.LocalAccent

import android.Manifest
import android.content.pm.PackageManager
import android.os.Build
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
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
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.OpenInNew
import androidx.compose.material.icons.outlined.Cancel
import androidx.compose.material.icons.outlined.CheckCircle
import androidx.compose.material.icons.outlined.Close
import androidx.compose.material.icons.outlined.FileDownload
import androidx.compose.material.icons.outlined.GraphicEq
import androidx.compose.material.icons.outlined.Link
import androidx.compose.material.icons.outlined.VerifiedUser
import androidx.compose.material.icons.rounded.Pause
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.platform.LocalContext
import com.faithpoovathingal.airecorder.data.audio.VoiceQualityAnalyzer
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import com.faithpoovathingal.airecorder.R
import com.faithpoovathingal.airecorder.ui.components.AppHeader
import com.faithpoovathingal.airecorder.ui.components.DownloadOption
import com.faithpoovathingal.airecorder.ui.components.DownloadOptionsSheet
import com.faithpoovathingal.airecorder.ui.components.PlayableWaveform
import com.faithpoovathingal.airecorder.ui.components.PrimaryButton
import com.faithpoovathingal.airecorder.ui.theme.Background
import com.faithpoovathingal.airecorder.ui.theme.DownloadGreen
import com.faithpoovathingal.airecorder.ui.theme.Outline
import com.faithpoovathingal.airecorder.ui.theme.Surface
import com.faithpoovathingal.airecorder.ui.theme.TextPrimary
import com.faithpoovathingal.airecorder.ui.theme.TextSecondary
import com.faithpoovathingal.airecorder.ui.theme.YouTubeRed
import com.faithpoovathingal.airecorder.ui.theme.groupedItemShape
import com.faithpoovathingal.airecorder.ui.theme.pressScale
import com.faithpoovathingal.airecorder.ui.theme.rememberPressMorphShape
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.text.font.FontWeight

@Composable
fun YouTubeUrlScreen(
    uiState: YouTubeUiState,
    onBack: () -> Unit,
    onUrlChange: (String) -> Unit,
    onExtract: () -> Unit,
    onContinue: () -> Unit,
    onClearResult: () -> Unit,
    onPlayPause: () -> Unit,
    onSeek: (Float) -> Unit,
    onDownload: (DownloadOption) -> Unit,
    onMessageShown: () -> Unit,
    onClearRecents: () -> Unit,
    onOpenLink: (RecentLink) -> Unit,
    modifier: Modifier = Modifier,
) {
    var showDownloadSheet by remember { mutableStateOf(false) }
    val snackbarHostState = remember { SnackbarHostState() }
    LaunchedEffect(uiState.message) {
        uiState.message?.let {
            snackbarHostState.showSnackbar(it)
            onMessageShown()
        }
    }

    // Ask for notification permission (13+) so extraction progress/completion can show, then extract
    val context = LocalContext.current
    val notificationPermission = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) {}
    val extractAction = {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
            ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
        ) {
            notificationPermission.launch(Manifest.permission.POST_NOTIFICATIONS)
        }
        onExtract()
    }

    Box(modifier.fillMaxSize().background(MaterialTheme.colorScheme.background)) {
      Column(
        Modifier
            .fillMaxSize()
            .windowInsetsPadding(WindowInsets.systemBars)
            .padding(horizontal = 20.dp),
      ) {
        Column(
            Modifier
                .weight(1f)
                .fillMaxWidth()
                .verticalScroll(rememberScrollState()),
        ) {
            AppHeader(onBack, title = stringResource(R.string.youtube_title))
            Spacer(Modifier.height(4.dp))
            Text(stringResource(R.string.youtube_subtitle), style = MaterialTheme.typography.bodySmall, color = TextSecondary)
            Spacer(Modifier.height(16.dp))

            LinkCard(
                url = uiState.url,
                onUrlChange = onUrlChange,
                status = uiState.status,
                progress = uiState.progress,
                result = uiState.result,
                isPlaying = uiState.isPlaying,
                playbackProgress = uiState.playbackProgress,
                isSaving = uiState.isSaving,
                saveProgress = uiState.saveProgress,
                savedLabel = uiState.savedLabel,
                onExtract = extractAction,
                onContinue = onContinue,
                onClearResult = onClearResult,
                onPlayPause = onPlayPause,
                onSeek = onSeek,
                onDownload = { showDownloadSheet = true },
            )

            Spacer(Modifier.height(24.dp))
            RecentLinksSection(recents = uiState.recentLinks, onClearAll = onClearRecents, onOpenLink = onOpenLink)
        }

        Spacer(Modifier.height(16.dp))
        FooterNote()
        Spacer(Modifier.height(8.dp))
      }
      SnackbarHost(
          snackbarHostState,
          Modifier.align(Alignment.BottomCenter).windowInsetsPadding(WindowInsets.systemBars).padding(16.dp),
      )
    }

    if (showDownloadSheet) {
        DownloadOptionsSheet(
            onDismiss = { showDownloadSheet = false },
            onSelect = { option ->
                showDownloadSheet = false
                onDownload(option)
            },
        )
    }
}

@Composable
private fun LinkCard(
    url: String,
    onUrlChange: (String) -> Unit,
    status: ExtractionStatus,
    progress: Int,
    result: ExtractedAudio?,
    isPlaying: Boolean,
    playbackProgress: Float,
    isSaving: Boolean,
    saveProgress: Int,
    savedLabel: String?,
    onExtract: () -> Unit,
    onContinue: () -> Unit,
    onClearResult: () -> Unit,
    onPlayPause: () -> Unit,
    onSeek: (Float) -> Unit,
    onDownload: () -> Unit,
) {
    val editable = status != ExtractionStatus.Processing
    val accent = LocalAccent.current
    val clipboard = LocalClipboardManager.current
    Column(modifier = Modifier.fillMaxWidth()) {
        // Direct borderless tonal URL pill bar with inline Paste action (no nested card-in-card!)
        OutlinedTextField(
            value = url,
            onValueChange = onUrlChange,
            enabled = editable,
            singleLine = true,
            shape = RoundedCornerShape(28.dp),
            modifier = Modifier.fillMaxWidth(),
            placeholder = { Text(stringResource(R.string.youtube_url_hint), style = MaterialTheme.typography.bodyMedium, maxLines = 1, overflow = TextOverflow.Ellipsis) },
            leadingIcon = { Icon(Icons.Outlined.Link, null, tint = accent.base, modifier = Modifier.size(20.dp)) },
            trailingIcon = {
                if (url.isNotEmpty() && editable) {
                    IconButton(onClick = { onUrlChange("") }) {
                        Icon(Icons.Outlined.Cancel, stringResource(R.string.cd_clear), tint = TextSecondary, modifier = Modifier.size(20.dp))
                    }
                } else if (editable) {
                    Text(
                        "Paste",
                        style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.SemiBold),
                        color = accent.base,
                        modifier = Modifier
                            .padding(end = 8.dp)
                            .clip(RoundedCornerShape(50))
                            .background(accent.base.copy(alpha = 0.14f))
                            .clickable {
                                clipboard.getText()?.text?.trim()?.takeIf { it.isNotBlank() }?.let(onUrlChange)
                            }
                            .padding(horizontal = 12.dp, vertical = 6.dp),
                    )
                }
            },
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Uri),
            colors = OutlinedTextFieldDefaults.colors(
                focusedBorderColor = accent.base.copy(alpha = 0.45f),
                unfocusedBorderColor = Color.Transparent,
                disabledBorderColor = Color.Transparent,
                focusedContainerColor = Surface,
                unfocusedContainerColor = Surface,
                disabledContainerColor = Surface.copy(alpha = 0.6f),
                cursorColor = accent.base,
                focusedTextColor = TextPrimary,
                unfocusedTextColor = TextPrimary,
                disabledTextColor = TextSecondary,
                focusedPlaceholderColor = TextSecondary,
                unfocusedPlaceholderColor = TextSecondary,
            ),
        )
        Spacer(Modifier.height(12.dp))

        val extInt = remember { MutableInteractionSource() }
        val extEnabled = url.isNotBlank() && status != ExtractionStatus.Processing
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .height(54.dp)
                .pressScale(extInt, 0.96f)
                .clip(rememberPressMorphShape(extInt, 27.dp, 14.dp))
                .background(if (extEnabled) accent.base else Surface)
                .clickable(interactionSource = extInt, indication = null, enabled = extEnabled, onClick = onExtract),
            contentAlignment = Alignment.Center,
        ) {
            Text(
                text = if (status == ExtractionStatus.Processing) "Extracting…" else stringResource(R.string.extract_audio),
                style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.SemiBold),
                color = if (extEnabled) accent.onAccent else TextSecondary.copy(alpha = 0.5f),
            )
        }

        if (status == ExtractionStatus.Processing) {
            Spacer(Modifier.height(16.dp))
            ProcessingIndicator(progress)
        }
        if (status == ExtractionStatus.Done && result != null) {
            Spacer(Modifier.height(16.dp))
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(
                    result.title,
                    style = MaterialTheme.typography.titleMedium,
                    color = TextPrimary,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.weight(1f),
                )
                Spacer(Modifier.width(8.dp))
                IconButton(onClick = onClearResult, modifier = Modifier.size(28.dp)) {
                    Icon(Icons.Outlined.Close, stringResource(R.string.cd_remove_audio), tint = TextSecondary, modifier = Modifier.size(18.dp))
                }
            }
            Spacer(Modifier.height(10.dp))
            ResultRow(result, isPlaying, playbackProgress, isSaving, saveProgress, onPlayPause, onSeek, onDownload)
            // Analyze extracted YouTube voice quality (near/far + SNR → Offline TinyASR vs Online Gemini hint)
            val ytContext = LocalContext.current
            var qaReport by remember(result.localPath) { mutableStateOf<VoiceQualityAnalyzer.Report?>(null) }
            LaunchedEffect(result.localPath) {
                qaReport = withContext(Dispatchers.IO) {
                    VoiceQualityAnalyzer.analyze(ytContext, result.localPath, isYouTube = true)
                }
            }
            qaReport?.let { qa ->
                val isOff = qa.recommended == VoiceQualityAnalyzer.Recommendation.OFFLINE
                val pillColor = if (isOff) DownloadGreen else LocalAccent.current.base
                Spacer(Modifier.height(10.dp))
                Column(
                    Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(12.dp))
                        .background(pillColor.copy(alpha = 0.10f))
                        .border(1.dp, pillColor.copy(alpha = 0.38f), RoundedCornerShape(12.dp))
                        .padding(horizontal = 12.dp, vertical = 9.dp),
                ) {
                    Text(
                        if (isOff) "✓ Offline Recommended (TinyASR)" else "✦ Online Recommended (Gemini)",
                        style = MaterialTheme.typography.labelLarge,
                        color = pillColor,
                    )
                    Spacer(Modifier.height(2.dp))
                    Text(
                        "${qa.distance.label} · Clarity ${qa.clarityScore}/100 · SNR ${qa.snrDb.toInt()} dB",
                        style = MaterialTheme.typography.bodySmall,
                        color = TextSecondary,
                    )
                }
            }
            if (isSaving) {
                Spacer(Modifier.height(8.dp))
                Text(
                    if (saveProgress > 0) stringResource(R.string.saving_audio_progress, saveProgress) else stringResource(R.string.saving_audio),
                    style = MaterialTheme.typography.bodySmall,
                    color = TextSecondary,
                )
            } else if (savedLabel != null) {
                Spacer(Modifier.height(8.dp))
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Icon(Icons.Outlined.CheckCircle, null, tint = DownloadGreen, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.width(6.dp))
                    Text(savedLabel, style = MaterialTheme.typography.bodySmall, color = DownloadGreen)
                }
            }
            Spacer(Modifier.height(16.dp))
            PrimaryButton(text = stringResource(R.string.continue_action), onClick = onContinue)
        }
    }
}

@Composable
private fun ProcessingIndicator(progress: Int) {
    Row(
        Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(18.dp))
            .background(Surface)
            .padding(horizontal = 16.dp, vertical = 14.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        CircularProgressIndicator(modifier = Modifier.size(20.dp), strokeWidth = 2.dp, color = LocalAccent.current.base)
        Spacer(Modifier.width(14.dp))
        Text(
            stringResource(if (progress > 0) R.string.extracting_audio else R.string.preparing_audio),
            style = MaterialTheme.typography.bodyMedium,
            color = TextPrimary,
        )
        if (progress > 0) {
            Spacer(Modifier.weight(1f))
            Text("$progress%", style = MaterialTheme.typography.labelLarge, color = TextSecondary)
        }
    }
}

@Composable
private fun ResultRow(
    result: ExtractedAudio,
    isPlaying: Boolean,
    progress: Float,
    isSaving: Boolean,
    saveProgress: Int,
    onPlayPause: () -> Unit,
    onSeek: (Float) -> Unit,
    onDownload: () -> Unit,
) {
    Row(
        Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(18.dp))
            .background(Surface)
            .padding(12.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Box(
            Modifier.size(44.dp).clip(CircleShape).background(LocalAccent.current.base).clickable(onClick = onPlayPause),
            contentAlignment = Alignment.Center,
        ) {
            Icon(
                if (isPlaying) Icons.Rounded.Pause else Icons.Rounded.PlayArrow,
                stringResource(R.string.cd_play),
                tint = LocalAccent.current.onAccent,
                modifier = Modifier.size(26.dp),
            )
        }
        Spacer(Modifier.width(14.dp))
        PlayableWaveform(
            bars = result.waveform,
            progress = progress,
            playedColor = LocalAccent.current.glow,
            pendingColor = LocalAccent.current.base.copy(alpha = 0.3f),
            onSeek = onSeek,
            modifier = Modifier.weight(1f).height(40.dp),
        )
        Spacer(Modifier.width(10.dp))
        if (isSaving) {
            Box(Modifier.size(48.dp), contentAlignment = Alignment.Center) {
                if (saveProgress > 0) {
                    CircularProgressIndicator(progress = { saveProgress / 100f }, modifier = Modifier.size(22.dp), strokeWidth = 2.dp, color = DownloadGreen)
                } else {
                    CircularProgressIndicator(modifier = Modifier.size(22.dp), strokeWidth = 2.dp, color = DownloadGreen)
                }
            }
        } else {
            IconButton(onClick = onDownload) {
                Icon(Icons.Outlined.FileDownload, stringResource(R.string.cd_download), tint = DownloadGreen, modifier = Modifier.size(22.dp))
            }
        }
    }
}

@Composable
private fun RecentLinksSection(
    recents: List<RecentLink>,
    onClearAll: () -> Unit,
    onOpenLink: (RecentLink) -> Unit,
) {
    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
        Text(stringResource(R.string.recent_links), style = MaterialTheme.typography.titleLarge, color = TextPrimary)
        Spacer(Modifier.weight(1f))
        if (recents.isNotEmpty()) {
            Text(
                stringResource(R.string.clear_all),
                style = MaterialTheme.typography.labelLarge,
                color = LocalAccent.current.base,
                modifier = Modifier.clip(RoundedCornerShape(50)).clickable(onClick = onClearAll).padding(horizontal = 8.dp, vertical = 4.dp),
            )
        }
    }
    Spacer(Modifier.height(12.dp))
    if (recents.isEmpty()) {
        RecentLinksEmpty()
    } else {
        val visible = recents.take(10)
        Column(verticalArrangement = Arrangement.spacedBy(2.5.dp)) {
            visible.forEachIndexed { idx, link ->
                RecentLinkRow(link, groupedItemShape(idx, visible.size, outer = 20.dp, inner = 6.dp), onOpenLink)
            }
        }
    }
}

@Composable
private fun RecentLinkRow(
    link: RecentLink,
    shape: androidx.compose.ui.graphics.Shape,
    onOpenLink: (RecentLink) -> Unit,
) {
    val hasSavedTranscript = remember(link.title) {
        val clean = com.faithpoovathingal.airecorder.data.audio.AIRecorderStorage
            .sanitize(link.title).ifBlank { "Transcript" }
        val dir = java.io.File(
            android.os.Environment.getExternalStoragePublicDirectory(android.os.Environment.DIRECTORY_DOCUMENTS),
            com.faithpoovathingal.airecorder.data.audio.AIRecorderStorage.transcripts,
        )
        java.io.File(dir, "$clean.txt").let { it.exists() && it.length() > 0L }
    }
    Row(
        Modifier
            .fillMaxWidth()
            .clip(shape)
            .background(Surface)
            .clickable { onOpenLink(link) }
            .padding(horizontal = 14.dp, vertical = 12.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Box(
            Modifier.size(32.dp).clip(RoundedCornerShape(10.dp)).background(YouTubeRed.copy(alpha = 0.16f)),
            contentAlignment = Alignment.Center,
        ) {
            Icon(Icons.Rounded.PlayArrow, null, tint = YouTubeRed, modifier = Modifier.size(18.dp))
        }
        Spacer(Modifier.width(12.dp))
        Column(Modifier.weight(1f)) {
            Text(link.title, style = MaterialTheme.typography.titleMedium.copy(fontSize = 14.5.sp), color = TextPrimary, maxLines = 1, overflow = TextOverflow.Ellipsis)
            Spacer(Modifier.height(2.dp))
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                Text(link.duration, style = MaterialTheme.typography.labelSmall, color = TextSecondary)
                if (hasSavedTranscript) {
                    Text(
                        "· Transcript ✓",
                        style = MaterialTheme.typography.labelSmall,
                        color = com.faithpoovathingal.airecorder.ui.theme.DownloadGreen,
                    )
                }
            }
        }
        Spacer(Modifier.width(8.dp))
        Icon(Icons.AutoMirrored.Outlined.OpenInNew, stringResource(R.string.cd_open_link), tint = TextSecondary, modifier = Modifier.size(18.dp))
    }
}

@Composable
private fun RecentLinksEmpty() {
    Box(
        Modifier
            .fillMaxWidth()
            .padding(vertical = 32.dp),
        contentAlignment = Alignment.Center,
    ) {
        Text(stringResource(R.string.recent_links_empty), style = MaterialTheme.typography.bodyMedium, color = TextSecondary.copy(alpha = 0.7f))
    }
}

@Composable
private fun FooterNote() {
    Row(
        Modifier.fillMaxWidth().padding(vertical = 6.dp),
        horizontalArrangement = Arrangement.Center,
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Icon(Icons.Outlined.VerifiedUser, null, tint = TextSecondary, modifier = Modifier.size(13.dp))
        Spacer(Modifier.width(6.dp))
        Text(stringResource(R.string.tos_title), style = MaterialTheme.typography.labelMedium, color = TextSecondary)
    }
}
