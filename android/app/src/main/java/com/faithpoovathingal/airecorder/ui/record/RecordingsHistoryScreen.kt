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
import androidx.compose.material.icons.outlined.Delete
import androidx.compose.material.icons.outlined.Description
import androidx.compose.material.icons.outlined.Edit
import androidx.compose.material.icons.outlined.Mic
import androidx.compose.material.icons.outlined.MoreVert
import androidx.compose.material.icons.outlined.PlayArrow
import androidx.compose.material.icons.outlined.Search
import androidx.compose.material.icons.outlined.Share
import androidx.compose.material.icons.outlined.Stop
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.IconButton
import androidx.compose.material3.TextButton
import androidx.core.content.FileProvider
import android.widget.Toast
import androidx.compose.runtime.rememberCoroutineScope
import com.faithpoovathingal.airecorder.ui.theme.Warning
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
import com.faithpoovathingal.airecorder.ui.theme.groupedItemShape
import com.faithpoovathingal.airecorder.ui.theme.pressScale
import com.faithpoovathingal.airecorder.ui.theme.rememberPressMorphShape
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.style.TextOverflow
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
    val scope = rememberCoroutineScope()

    var allRecordings by remember { mutableStateOf<List<RecordingItem>>(emptyList()) }
    var filter by remember { mutableStateOf(RecordingFilter.ALL) }
    var searchQuery by remember { mutableStateOf("") }
    var renameTarget by remember { mutableStateOf<RecordingItem?>(null) }
    var renameText by remember { mutableStateOf("") }
    var deleteTarget by remember { mutableStateOf<RecordingItem?>(null) }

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
            AppHeader(
                onBack = onBack,
                title = "All Recordings",
                actions = {
                    Row(
                        modifier = Modifier
                            .clip(RoundedCornerShape(50))
                            .background(Surface)
                            .clickable(onClick = onOpenSplits)
                            .padding(horizontal = 12.dp, vertical = 7.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Icon(Icons.Outlined.ContentCut, null, tint = accent.base, modifier = Modifier.size(16.dp))
                        Spacer(Modifier.width(6.dp))
                        Text("Splits", style = MaterialTheme.typography.labelLarge, color = TextPrimary)
                    }
                },
            )
            Text(
                "Saved & imported audio recordings",
                style = MaterialTheme.typography.bodySmall,
                color = TextSecondary,
            )

            if (!hasAllFilesAccess) {
                Spacer(Modifier.height(12.dp))
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(20.dp))
                        .background(accent.base.copy(alpha = 0.14f))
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
            Spacer(Modifier.height(12.dp))

            // Full-pill borderless M3E Search Bar
            OutlinedTextField(
                value = searchQuery,
                onValueChange = { searchQuery = it },
                placeholder = { Text("Search recordings…", color = TextSecondary) },
                leadingIcon = { Icon(Icons.Outlined.Search, null, tint = TextSecondary, modifier = Modifier.size(20.dp)) },
                singleLine = true,
                shape = RoundedCornerShape(28.dp),
                modifier = Modifier.fillMaxWidth(),
                colors = OutlinedTextFieldDefaults.colors(
                    focusedContainerColor = Surface,
                    unfocusedContainerColor = Surface,
                    focusedBorderColor = accent.base.copy(alpha = 0.4f),
                    unfocusedBorderColor = Color.Transparent,
                    cursorColor = accent.base,
                ),
            )

            Spacer(Modifier.height(10.dp))

            // Connected M3E Filter Button Group
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(2.dp),
            ) {
                val miuiCount = allRecordings.count { it.isMiui }
                val appCount = allRecordings.count { !it.isMiui }
                SegmentedFilterChip("All (${allRecordings.size})", filter == RecordingFilter.ALL, 0, 3, Modifier.weight(1f)) { filter = RecordingFilter.ALL }
                SegmentedFilterChip("App ($appCount)", filter == RecordingFilter.APP_ONLY, 1, 3, Modifier.weight(1f)) { filter = RecordingFilter.APP_ONLY }
                SegmentedFilterChip("MIUI ($miuiCount)", filter == RecordingFilter.MIUI_ONLY, 2, 3, Modifier.weight(1f)) { filter = RecordingFilter.MIUI_ONLY }
            }

            Spacer(Modifier.height(14.dp))

            if (filteredList.isEmpty()) {
                Box(Modifier.weight(1f).fillMaxWidth(), contentAlignment = Alignment.Center) {
                    Text("No recordings found", style = MaterialTheme.typography.bodyMedium, color = TextSecondary)
                }
            } else {
                LazyColumn(
                    modifier = Modifier.weight(1f),
                    verticalArrangement = Arrangement.spacedBy(2.5.dp),
                    contentPadding = androidx.compose.foundation.layout.PaddingValues(bottom = 18.dp),
                ) {
                    itemsIndexed(filteredList, key = { _, it -> it.filePath }) { idx, item ->
                        RecordingCard(
                            item = item,
                            shape = groupedItemShape(idx, filteredList.size, outer = 22.dp, inner = 6.dp),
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
                            onRename = {
                                renameTarget = item
                                renameText = item.title
                            },
                            onShare = {
                                runCatching {
                                    val file = File(item.filePath)
                                    val uri = FileProvider.getUriForFile(context, "${context.packageName}.fileprovider", file)
                                    val intent = Intent(Intent.ACTION_SEND).apply {
                                        type = "audio/*"
                                        putExtra(Intent.EXTRA_STREAM, uri)
                                        addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                                    }
                                    context.startActivity(Intent.createChooser(intent, "Share ${item.title}"))
                                }.onFailure {
                                    Toast.makeText(context, "Could not share file", Toast.LENGTH_SHORT).show()
                                }
                            },
                            onDelete = { deleteTarget = item },
                        )
                    }
                }
            }

        }

        // Rename dialog
        renameTarget?.let { target ->
            AlertDialog(
                onDismissRequest = { renameTarget = null },
                title = { Text("Rename Recording") },
                text = {
                    OutlinedTextField(
                        value = renameText,
                        onValueChange = { renameText = it },
                        singleLine = true,
                        label = { Text("New name") },
                        modifier = Modifier.fillMaxWidth(),
                    )
                },
                confirmButton = {
                    TextButton(onClick = {
                        val newName = renameText.trim()
                        renameTarget = null
                        if (newName.isNotBlank() && newName != target.title) {
                            scope.launch {
                                val res = withContext(Dispatchers.IO) {
                                    RecordingsRepository.renameWithTwins(context, target.filePath, newName)
                                }
                                res.fold(
                                    onSuccess = {
                                        Toast.makeText(context, "Renamed to ${it.nameWithoutExtension} ✓", Toast.LENGTH_SHORT).show()
                                        reloadRecordings()
                                    },
                                    onFailure = {
                                        Toast.makeText(context, it.message ?: "Rename failed", Toast.LENGTH_SHORT).show()
                                    },
                                )
                            }
                        }
                    }) { Text("Rename") }
                },
                dismissButton = { TextButton(onClick = { renameTarget = null }) { Text("Cancel") } },
            )
        }

        // Delete confirmation dialog
        deleteTarget?.let { target ->
            AlertDialog(
                onDismissRequest = { deleteTarget = null },
                title = { Text("Delete Recording?") },
                text = { Text("Permanently delete \"${target.title}\" from this device?") },
                confirmButton = {
                    TextButton(onClick = {
                        deleteTarget = null
                        if (playingPath == target.filePath) {
                            player.stop()
                            playingPath = null
                        }
                        scope.launch {
                            val ok = withContext(Dispatchers.IO) {
                                RecordingsRepository.deleteFile(context, target.filePath, deleteTranscriptTwins = false)
                            }
                            Toast.makeText(context, if (ok) "Deleted" else "Could not delete file", Toast.LENGTH_SHORT).show()
                            reloadRecordings()
                        }
                    }) { Text("Delete", color = Warning) }
                },
                dismissButton = { TextButton(onClick = { deleteTarget = null }) { Text("Cancel") } },
            )
        }
    }
}

@Composable
private fun SegmentedFilterChip(
    label: String,
    selected: Boolean,
    index: Int,
    count: Int,
    modifier: Modifier = Modifier,
    onClick: () -> Unit,
) {
    val accent = LocalAccent.current
    val shape = if (selected) RoundedCornerShape(24.dp) else groupedItemShape(index, count, outer = 20.dp, inner = 6.dp)
    val intSrc = remember { MutableInteractionSource() }
    Box(
        modifier = modifier
            .height(40.dp)
            .pressScale(intSrc, 0.95f)
            .clip(shape)
            .background(if (selected) accent.base.copy(alpha = 0.20f) else Surface)
            .clickable(interactionSource = intSrc, indication = null, onClick = onClick),
        contentAlignment = Alignment.Center,
    ) {
        Text(
            text = label,
            style = MaterialTheme.typography.labelMedium.copy(fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Medium),
            color = if (selected) accent.base else TextSecondary,
            maxLines = 1,
        )
    }
}

@Composable
private fun RecordingCard(
    item: RecordingItem,
    shape: androidx.compose.ui.graphics.Shape,
    isPlaying: Boolean,
    onPlayToggle: () -> Unit,
    onTranscribe: () -> Unit,
    onSplit: () -> Unit,
    onRename: () -> Unit,
    onShare: () -> Unit,
    onDelete: () -> Unit,
) {
    val accent = LocalAccent.current
    var menuOpen by remember { mutableStateOf(false) }

    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clip(shape)
            .background(if (isPlaying) accent.base.copy(alpha = 0.12f) else Surface)
            .clickable(onClick = onTranscribe)
            .padding(start = 12.dp, end = 4.dp, top = 12.dp, bottom = 12.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        val playInt = remember { MutableInteractionSource() }
        Box(
            modifier = Modifier
                .size(42.dp)
                .pressScale(playInt, 0.90f)
                .clip(rememberPressMorphShape(playInt, 21.dp, 12.dp))
                .background(if (isPlaying) accent.base else SurfaceElevated)
                .clickable(interactionSource = playInt, indication = null, onClick = onPlayToggle),
            contentAlignment = Alignment.Center,
        ) {
            Icon(
                if (isPlaying) Icons.Outlined.Stop else Icons.Outlined.PlayArrow,
                contentDescription = if (isPlaying) "Stop" else "Play",
                tint = if (isPlaying) accent.onAccent else accent.base,
                modifier = Modifier.size(21.dp),
            )
        }

        Spacer(Modifier.width(12.dp))

        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
            Text(
                item.title,
                style = MaterialTheme.typography.titleMedium.copy(fontSize = 14.5.sp),
                color = TextPrimary,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
            val meta = buildList {
                if (item.formattedDuration.isNotBlank()) add(item.formattedDuration)
                add(item.formattedSize)
                if (item.hasTranscript) add("Done ✓")
            }.joinToString(" · ")
            Text(
                text = meta,
                style = MaterialTheme.typography.labelSmall,
                color = if (item.hasTranscript) DownloadGreen else TextSecondary,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
        }

        Box {
            IconButton(onClick = { menuOpen = true }, modifier = Modifier.size(38.dp)) {
                Icon(Icons.Outlined.MoreVert, contentDescription = "More options", tint = TextSecondary, modifier = Modifier.size(19.dp))
            }
            DropdownMenu(expanded = menuOpen, onDismissRequest = { menuOpen = false }) {
                DropdownMenuItem(
                    text = { Text(if (item.hasTranscript) "Open Transcript" else "Transcribe") },
                    leadingIcon = { Icon(if (item.hasTranscript) Icons.Outlined.CheckCircle else Icons.Outlined.Description, null, modifier = Modifier.size(18.dp)) },
                    onClick = { menuOpen = false; onTranscribe() },
                )
                DropdownMenuItem(
                    text = { Text("Split Audio") },
                    leadingIcon = { Icon(Icons.Outlined.ContentCut, null, modifier = Modifier.size(18.dp)) },
                    onClick = { menuOpen = false; onSplit() },
                )
                DropdownMenuItem(
                    text = { Text("Rename") },
                    leadingIcon = { Icon(Icons.Outlined.Edit, null, modifier = Modifier.size(18.dp)) },
                    onClick = { menuOpen = false; onRename() },
                )
                DropdownMenuItem(
                    text = { Text("Share audio") },
                    leadingIcon = { Icon(Icons.Outlined.Share, null, modifier = Modifier.size(18.dp)) },
                    onClick = { menuOpen = false; onShare() },
                )
                DropdownMenuItem(
                    text = { Text("Delete", color = Warning) },
                    leadingIcon = { Icon(Icons.Outlined.Delete, null, tint = Warning, modifier = Modifier.size(18.dp)) },
                    onClick = { menuOpen = false; onDelete() },
                )
            }
        }
    }
}
