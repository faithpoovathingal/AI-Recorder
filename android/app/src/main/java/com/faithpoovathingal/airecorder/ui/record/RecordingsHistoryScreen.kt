package com.faithpoovathingal.airecorder.ui.record

import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.Settings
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
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.ContentCut
import androidx.compose.material.icons.outlined.CheckCircle
import androidx.compose.material.icons.outlined.Description
import androidx.compose.material.icons.outlined.Mic
import androidx.compose.material.icons.outlined.PlayArrow
import androidx.compose.material.icons.outlined.Search
import androidx.compose.material.icons.outlined.Stop
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.media3.common.MediaItem
import androidx.media3.exoplayer.ExoPlayer
import com.faithpoovathingal.airecorder.data.audio.RecordingItem
import com.faithpoovathingal.airecorder.data.audio.RecordingsRepository
import com.faithpoovathingal.airecorder.ui.components.AppHeader
import com.faithpoovathingal.airecorder.ui.components.DeveloperFooter
import com.faithpoovathingal.airecorder.ui.formatClock
import com.faithpoovathingal.airecorder.ui.theme.Background
import com.faithpoovathingal.airecorder.ui.theme.DownloadGreen
import com.faithpoovathingal.airecorder.ui.theme.LocalAccent
import com.faithpoovathingal.airecorder.ui.theme.Outline
import com.faithpoovathingal.airecorder.ui.theme.Surface
import com.faithpoovathingal.airecorder.ui.theme.SurfaceElevated
import com.faithpoovathingal.airecorder.ui.theme.TextPrimary
import com.faithpoovathingal.airecorder.ui.theme.TextSecondary
import java.io.File
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

enum class RecordingFilter { ALL, APP_ONLY, MIUI_ONLY }

@Composable
fun RecordingsHistoryScreen(
    onBack: () -> Unit,
    onTranscribe: (title: String, sourcePath: String) -> Unit,
    onSplit: (title: String, sourcePath: String) -> Unit,
    onOpenSplits: () -> Unit = {},
    modifier: Modifier = Modifier,
) {
    val context = LocalContext.current
    val accent = LocalAccent.current

    var allRecordings by remember { mutableStateOf<List<RecordingItem>>(emptyList()) }
    var filter by remember { mutableStateOf(RecordingFilter.ALL) }
    var searchQuery by remember { mutableStateOf("") }

    val player = remember { ExoPlayer.Builder(context).build() }
    var playingPath by remember { mutableStateOf<String?>(null) }

    var hasAllFilesAccess by remember {
        mutableStateOf(
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                Environment.isExternalStorageManager()
            } else true,
        )
    }

    val reloadRecordings: () -> Unit = {
        hasAllFilesAccess = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            Environment.isExternalStorageManager()
        } else true
        kotlinx.coroutines.CoroutineScope(Dispatchers.IO).launch {
            val list = RecordingsRepository.scanAllRecordings(context)
            allRecordings = list
        }
    }

    LaunchedEffect(Unit) {
        val list = withContext(Dispatchers.IO) {
            RecordingsRepository.scanAllRecordings(context)
        }
        allRecordings = list

        if (list.any { it.durationMs <= 0L }) {
            val mutable = list.toMutableList()
            withContext(Dispatchers.IO) {
                var changed = 0
                for (idx in mutable.indices) {
                    val item = mutable[idx]
                    if (item.durationMs <= 0L) {
                        val dur = RecordingsRepository.resolveDurationMs(context, item)
                        if (dur > 0L) {
                            mutable[idx] = item.copy(durationMs = dur, formattedDuration = formatClock(dur))
                            changed++
                            if (changed % 10 == 0) {
                                allRecordings = mutable.toList()
                            }
                        }
                    }
                }
                if (changed > 0) {
                    allRecordings = mutable.toList()
                }
            }
        }
    }
    DisposableEffect(Unit) {
        onDispose {
            player.release()
        }
    }

    val filteredList = remember(allRecordings, filter, searchQuery) {
        allRecordings.filter { item ->
            val matchesFilter = when (filter) {
                RecordingFilter.ALL -> true
                RecordingFilter.APP_ONLY -> !item.isMiui
                RecordingFilter.MIUI_ONLY -> item.isMiui
            }
            val matchesSearch = searchQuery.isBlank() || item.title.contains(searchQuery, ignoreCase = true)
            matchesFilter && matchesSearch
        }
    }

    Box(modifier.fillMaxSize().background(MaterialTheme.colorScheme.background)) {
        Column(
            Modifier
                .fillMaxSize()
                .windowInsetsPadding(WindowInsets.systemBars)
                .padding(horizontal = 20.dp),
        ) {
            AppHeader(onBack)

            Spacer(Modifier.height(8.dp))
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(
                    "All Recordings",
                    style = MaterialTheme.typography.headlineMedium,
                    color = TextPrimary,
                )
                Row(
                    modifier = Modifier
                        .clip(RoundedCornerShape(50))
                        .background(SurfaceElevated)
                        .clickable(onClick = onOpenSplits)
                        .padding(horizontal = 12.dp, vertical = 7.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Icon(Icons.Outlined.ContentCut, null, tint = accent.base, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.width(6.dp))
                    Text("Split Files", style = MaterialTheme.typography.labelLarge, color = TextPrimary)
                }
            }
            Text(
                "MIUI Sound Recorder & AI Recorder recordings",
                style = MaterialTheme.typography.bodyMedium,
                color = TextSecondary,
            )

            if (!hasAllFilesAccess) {
                Spacer(Modifier.height(14.dp))
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(12.dp))
                        .background(accent.base.copy(alpha = 0.14f))
                        .border(1.dp, accent.base.copy(alpha = 0.4f), RoundedCornerShape(12.dp))
                        .padding(14.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween,
                ) {
                    Column(Modifier.weight(1f)) {
                        Text("Allow Storage Access", style = MaterialTheme.typography.titleSmall, color = TextPrimary)
                        Text("Needed to read recordings from MIUI sound_recorder folder", style = MaterialTheme.typography.bodySmall, color = TextSecondary)
                    }
                    Spacer(Modifier.width(8.dp))
                    Text(
                        "Grant",
                        style = MaterialTheme.typography.labelLarge,
                        color = Background,
                        modifier = Modifier
                            .clip(RoundedCornerShape(8.dp))
                            .background(accent.base)
                            .clickable {
                                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                                    val intent = Intent(Settings.ACTION_MANAGE_APP_ALL_FILES_ACCESS_PERMISSION).apply {
                                        data = Uri.parse("package:${context.packageName}")
                                    }
                                    context.startActivity(intent)
                                }
                            }
                            .padding(horizontal = 14.dp, vertical = 8.dp),
                    )
                }
            }
            Spacer(Modifier.height(16.dp))

            // Search Bar
            OutlinedTextField(
                value = searchQuery,
                onValueChange = { searchQuery = it },
                placeholder = { Text("Search recordings by name...") },
                leadingIcon = { Icon(Icons.Outlined.Search, null, tint = TextSecondary) },
                singleLine = true,
                modifier = Modifier.fillMaxWidth(),
                colors = OutlinedTextFieldDefaults.colors(
                    focusedBorderColor = accent.base,
                    unfocusedBorderColor = Outline,
                ),
            )

            Spacer(Modifier.height(12.dp))

            // Filter Chips
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                val miuiCount = allRecordings.count { it.isMiui }
                val appCount = allRecordings.count { !it.isMiui }

                FilterChip("All (${allRecordings.size})", filter == RecordingFilter.ALL) { filter = RecordingFilter.ALL }
                FilterChip("MIUI Recorder ($miuiCount)", filter == RecordingFilter.MIUI_ONLY) { filter = RecordingFilter.MIUI_ONLY }
                FilterChip("App ($appCount)", filter == RecordingFilter.APP_ONLY) { filter = RecordingFilter.APP_ONLY }
            }

            Spacer(Modifier.height(16.dp))

            if (filteredList.isEmpty()) {
                Box(Modifier.weight(1f).fillMaxWidth(), contentAlignment = Alignment.Center) {
                    Text("No recordings found", style = MaterialTheme.typography.bodyMedium, color = TextSecondary)
                }
            } else {
                LazyColumn(
                    modifier = Modifier.weight(1f),
                    verticalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    items(filteredList, key = { it.filePath }) { item ->
                        RecordingCard(
                            item = item,
                            isPlaying = playingPath == item.filePath,
                            onPlayToggle = {
                                if (playingPath == item.filePath) {
                                    player.stop()
                                    playingPath = null
                                } else {
                                    player.stop()
                                    player.setMediaItem(MediaItem.fromUri(android.net.Uri.fromFile(File(item.filePath))))
                                    player.prepare()
                                    player.play()
                                    playingPath = item.filePath
                                }
                            },
                            onTranscribe = { onTranscribe(item.title, item.filePath) },
                            onSplit = { onSplit(item.title, item.filePath) },
                        )
                    }
                }
            }

        }
    }
}

@Composable
private fun FilterChip(label: String, selected: Boolean, onClick: () -> Unit) {
    val accent = LocalAccent.current
    Text(
        text = label,
        style = MaterialTheme.typography.labelMedium,
        color = if (selected) Background else TextSecondary,
        modifier = Modifier
            .clip(RoundedCornerShape(50))
            .background(if (selected) accent.base else SurfaceElevated)
            .clickable(onClick = onClick)
            .padding(horizontal = 14.dp, vertical = 7.dp),
    )
}

@Composable
private fun RecordingCard(
    item: RecordingItem,
    isPlaying: Boolean,
    onPlayToggle: () -> Unit,
    onTranscribe: () -> Unit,
    onSplit: () -> Unit,
) {
    val accent = LocalAccent.current

    Column(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(16.dp))
            .background(Surface)
            .border(1.dp, Outline, RoundedCornerShape(16.dp))
            .padding(16.dp),
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Box(
                modifier = Modifier
                    .size(40.dp)
                    .clip(CircleShape)
                    .background(if (isPlaying) accent.base else SurfaceElevated)
                    .clickable(onClick = onPlayToggle),
                contentAlignment = Alignment.Center,
            ) {
                Icon(
                    if (isPlaying) Icons.Outlined.Stop else Icons.Outlined.PlayArrow,
                    contentDescription = if (isPlaying) "Stop" else "Play",
                    tint = if (isPlaying) Background else accent.base,
                    modifier = Modifier.size(22.dp),
                )
            }

            Spacer(Modifier.width(12.dp))

            Column(Modifier.weight(1f)) {
                Text(
                    item.title,
                    style = MaterialTheme.typography.titleMedium,
                    fontWeight = FontWeight.SemiBold,
                    color = TextPrimary,
                    maxLines = 2,
                )
                Spacer(Modifier.height(2.dp))
                Row(verticalAlignment = Alignment.CenterVertically) {
                    if (item.formattedDuration.isNotBlank()) {
                        Text(item.formattedDuration, style = MaterialTheme.typography.labelSmall, fontWeight = FontWeight.SemiBold, color = accent.base)
                        Text("  ·  ", style = MaterialTheme.typography.labelSmall, color = TextSecondary)
                    }
                    Text(item.formattedSize, style = MaterialTheme.typography.labelSmall, color = TextSecondary)
                    Text("  ·  ", style = MaterialTheme.typography.labelSmall, color = TextSecondary)
                    Text(item.formattedDate, style = MaterialTheme.typography.labelSmall, color = TextSecondary)
                }
            }

            // Badge: Transcript Done or Folder source
            if (item.hasTranscript) {
                Text(
                    "Transcript Done ✓",
                    style = MaterialTheme.typography.labelSmall,
                    fontWeight = FontWeight.Bold,
                    color = DownloadGreen,
                    modifier = Modifier
                        .clip(RoundedCornerShape(6.dp))
                        .background(DownloadGreen.copy(alpha = 0.16f))
                        .padding(horizontal = 8.dp, vertical = 3.dp),
                )
            } else {
                Text(
                    item.sourceFolder,
                    style = MaterialTheme.typography.labelSmall,
                    color = if (item.isMiui) DownloadGreen else accent.base,
                    modifier = Modifier
                        .clip(RoundedCornerShape(6.dp))
                        .background((if (item.isMiui) DownloadGreen else accent.base).copy(alpha = 0.12f))
                        .padding(horizontal = 8.dp, vertical = 3.dp),
                )
            }
        }

        Spacer(Modifier.height(14.dp))

        // Action Buttons: Transcribe & Split
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            // Transcribe Button
            // Transcribe / View Transcript Button
            Row(
                modifier = Modifier
                    .weight(1.3f)
                    .clip(RoundedCornerShape(10.dp))
                    .background(if (item.hasTranscript) DownloadGreen.copy(alpha = 0.20f) else accent.base.copy(alpha = 0.15f))
                    .clickable(onClick = onTranscribe)
                    .padding(vertical = 10.dp, horizontal = 12.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.Center,
            ) {
                Icon(
                    if (item.hasTranscript) Icons.Outlined.CheckCircle else Icons.Outlined.Description,
                    null,
                    tint = if (item.hasTranscript) DownloadGreen else accent.base,
                    modifier = Modifier.size(16.dp),
                )
                Spacer(Modifier.width(6.dp))
                Text(
                    if (item.hasTranscript) "View Transcript" else "Transcribe to Docs",
                    style = MaterialTheme.typography.labelLarge,
                    fontWeight = if (item.hasTranscript) FontWeight.Bold else FontWeight.Medium,
                    color = TextPrimary,
                )
            }
            // Split Button
            Row(
                modifier = Modifier
                    .weight(0.8f)
                    .clip(RoundedCornerShape(10.dp))
                    .background(SurfaceElevated)
                    .clickable(onClick = onSplit)
                    .padding(vertical = 10.dp, horizontal = 12.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.Center,
            ) {
                Icon(Icons.Outlined.ContentCut, null, tint = TextSecondary, modifier = Modifier.size(16.dp))
                Spacer(Modifier.width(6.dp))
                Text("Split", style = MaterialTheme.typography.labelLarge, color = TextSecondary)
            }
        }
    }
}
