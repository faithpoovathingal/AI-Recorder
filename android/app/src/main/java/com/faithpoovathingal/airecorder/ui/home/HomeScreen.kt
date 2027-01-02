package com.faithpoovathingal.airecorder.ui.home

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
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
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.ArrowForward
import androidx.compose.material.icons.automirrored.outlined.LibraryBooks
import androidx.compose.material.icons.automirrored.outlined.OpenInNew
import androidx.compose.material.icons.outlined.AudioFile
import androidx.compose.material.icons.outlined.ContentCut
import androidx.compose.material.icons.outlined.Delete
import androidx.compose.material.icons.outlined.Description
import androidx.compose.material.icons.outlined.DocumentScanner
import androidx.compose.material.icons.outlined.Edit
import androidx.compose.material.icons.outlined.Folder
import androidx.compose.material.icons.outlined.FolderOpen
import androidx.compose.material.icons.outlined.GraphicEq
import androidx.compose.material.icons.outlined.Home
import androidx.compose.material.icons.outlined.Mic
import androidx.compose.material.icons.outlined.MoreVert
import androidx.compose.material.icons.outlined.Settings
import androidx.compose.material.icons.outlined.SmartDisplay
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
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
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.DpOffset
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.faithpoovathingal.airecorder.R
import com.faithpoovathingal.airecorder.data.settings.AppLanguage
import com.faithpoovathingal.airecorder.data.settings.SettingsStore
import com.faithpoovathingal.airecorder.ui.components.AIRecorderLogo
import com.faithpoovathingal.airecorder.ui.components.TypeChip
import com.faithpoovathingal.airecorder.ui.components.TypeIconTile
import com.faithpoovathingal.airecorder.ui.theme.AIRecorderTheme
import com.faithpoovathingal.airecorder.ui.theme.LocalAccent
import com.faithpoovathingal.airecorder.ui.theme.Outline
import com.faithpoovathingal.airecorder.ui.theme.Surface
import com.faithpoovathingal.airecorder.ui.theme.SurfaceElevated
import com.faithpoovathingal.airecorder.ui.theme.TextPrimary
import com.faithpoovathingal.airecorder.ui.theme.TextSecondary
import com.faithpoovathingal.airecorder.ui.theme.Warning
import com.faithpoovathingal.airecorder.ui.theme.groupedItemShape
import com.faithpoovathingal.airecorder.ui.theme.pressScale
import com.faithpoovathingal.airecorder.ui.theme.rememberPressMorphShape

@Composable
fun HomeScreen(
    recents: List<RecentAudio>,
    modifier: Modifier = Modifier,
    syncStatus: SyncBannerState = SyncBannerState.Idle,
    onRefreshSync: () -> Unit = {},
    onRecordInterview: () -> Unit = {},
    onChooseFile: () -> Unit = {},
    onYouTubeUrl: () -> Unit = {},
    onYouTubeTranscribe: () -> Unit = {},
    onScanOcr: () -> Unit = {},
    onMergeDocs: () -> Unit = {},
    onOpenLibrary: () -> Unit = {},
    onOpenSplits: () -> Unit = {},
    onOpenSettings: () -> Unit = {},
    onRecentClick: (RecentAudio) -> Unit = {},
    onRecentDelete: (RecentAudio) -> Unit = {},
    onRecentRename: (RecentAudio, String) -> Unit = { _, _ -> },
) {
    var renameTarget by remember { mutableStateOf<RecentAudio?>(null) }
    var renameText by remember { mutableStateOf("") }
    var deleteTarget by remember { mutableStateOf<RecentAudio?>(null) }
    val accent = LocalAccent.current
    val context = LocalContext.current
    val appLanguage by remember(context) { SettingsStore(context).appLanguage }
        .collectAsState(initial = AppLanguage.MALAYALAM)

    Column(
        modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.background)
            .windowInsetsPadding(WindowInsets.systemBars)
            .padding(horizontal = 18.dp),
    ) {
        // Calm, uncluttered top header
        TopBar(appLanguage, onOpenSettings)

        LazyColumn(
            modifier = Modifier.weight(1f),
            contentPadding = PaddingValues(top = 6.dp, bottom = 14.dp),
        ) {
            item {
                // Primary Actions — one confident filled CTA + clean tonal companion
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    val recInteraction = remember { MutableInteractionSource() }
                    val recShape = rememberPressMorphShape(recInteraction, restingRadius = 29.dp, pressedRadius = 14.dp)
                    Row(
                        modifier = Modifier
                            .weight(1.35f)
                            .height(58.dp)
                            .pressScale(recInteraction, pressedScale = 0.965f)
                            .clip(recShape)
                            .background(accent.base)
                            .clickable(interactionSource = recInteraction, indication = null, onClick = onRecordInterview)
                            .padding(horizontal = 16.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.Center,
                    ) {
                        Icon(Icons.Outlined.Mic, null, tint = accent.onAccent, modifier = Modifier.size(21.dp))
                        Spacer(Modifier.width(9.dp))
                        Text(
                            "Record",
                            style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.SemiBold),
                            color = accent.onAccent,
                        )
                    }

                    val impInteraction = remember { MutableInteractionSource() }
                    val impShape = rememberPressMorphShape(impInteraction, restingRadius = 29.dp, pressedRadius = 14.dp)
                    Row(
                        modifier = Modifier
                            .weight(1f)
                            .height(58.dp)
                            .pressScale(impInteraction, pressedScale = 0.965f)
                            .clip(impShape)
                            .background(Surface)
                            .clickable(interactionSource = impInteraction, indication = null, onClick = onChooseFile)
                            .padding(horizontal = 14.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.Center,
                    ) {
                        Icon(Icons.Outlined.AudioFile, null, tint = TextPrimary, modifier = Modifier.size(19.dp))
                        Spacer(Modifier.width(7.dp))
                        Text(
                            "Import",
                            style = MaterialTheme.typography.titleMedium,
                            color = TextPrimary,
                            maxLines = 1,
                        )
                    }
                }

                Spacer(Modifier.height(14.dp))

                // Compact, purposeful tool strip — pure tonal containment (no wireframe border)
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(20.dp))
                        .background(Surface)
                        .padding(horizontal = 4.dp, vertical = 6.dp),
                    horizontalArrangement = Arrangement.SpaceEvenly,
                ) {
                    QuickToolTile(Icons.Outlined.ContentCut, "Split", onChooseFile, Modifier.weight(1f))
                    QuickToolTile(Icons.Outlined.SmartDisplay, "YT Split", onYouTubeUrl, Modifier.weight(1f))
                    QuickToolTile(Icons.Outlined.Description, "YT Text", onYouTubeTranscribe, Modifier.weight(1f))
                    QuickToolTile(Icons.Outlined.DocumentScanner, "Scan", onScanOcr, Modifier.weight(1f))
                    QuickToolTile(Icons.AutoMirrored.Outlined.LibraryBooks, "Merge", onMergeDocs, Modifier.weight(1f))
                }

                Spacer(Modifier.height(22.dp))
                RecentsHeader(
                    showViewAll = recents.isNotEmpty(),
                    syncStatus = syncStatus,
                    onRefreshSync = onRefreshSync,
                    onViewAll = onOpenLibrary,
                )
                Spacer(Modifier.height(8.dp))
            }

            if (recents.isEmpty()) {
                item {
                    EmptyRecents(Modifier.fillMaxWidth().padding(vertical = 48.dp))
                }
            } else {
                itemsIndexed(recents, key = { _, it -> it.id }) { index, item ->
                    val rowShape = groupedItemShape(index, recents.size, outer = 20.dp, inner = 6.dp)
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(rowShape)
                            .background(Surface),
                    ) {
                        RecentRow(
                            item = item,
                            onClick = { onRecentClick(item) },
                            onRename = {
                                renameTarget = item
                                renameText = item.title
                            },
                            onDelete = { deleteTarget = item },
                        )
                    }
                    if (index < recents.lastIndex) {
                        Spacer(Modifier.height(2.5.dp))
                    }
                }
            }
        }

        // Sleek 4-destination Bottom Navigation Dock matching the Transcript dock
        HomeBottomDock(
            onOpenLibrary = onOpenLibrary,
            onOpenSplits = onOpenSplits,
            onOpenSettings = onOpenSettings,
        )
        Spacer(Modifier.height(6.dp))
    }

    renameTarget?.let { target ->
        AlertDialog(
            onDismissRequest = { renameTarget = null },
            title = { Text("Rename") },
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
                    if (newName.isNotBlank() && newName != target.title) onRecentRename(target, newName)
                }) { Text("Rename") }
            },
            dismissButton = { TextButton(onClick = { renameTarget = null }) { Text("Cancel") } },
        )
    }

    deleteTarget?.let { target ->
        AlertDialog(
            onDismissRequest = { deleteTarget = null },
            title = { Text("Delete \"${target.title}\"?") },
            text = { Text("This permanently deletes the file from your device.") },
            confirmButton = {
                TextButton(onClick = {
                    deleteTarget = null
                    onRecentDelete(target)
                }) { Text("Delete", color = Warning) }
            },
            dismissButton = { TextButton(onClick = { deleteTarget = null }) { Text("Cancel") } },
        )
    }
}

@Composable
private fun TopBar(
    appLanguage: AppLanguage,
    onOpenSettings: () -> Unit,
) {
    val accent = LocalAccent.current
    val regionShort = when (appLanguage.speechLocale.substringAfter('-', "")) {
        "" -> appLanguage.region.take(2).uppercase()
        else -> appLanguage.speechLocale.substringAfter('-').uppercase()
    }
    Row(
        Modifier
            .fillMaxWidth()
            .padding(top = 8.dp, bottom = 10.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        AIRecorderLogo(modifier = Modifier.height(34.dp))
        Spacer(Modifier.weight(1f))
        Row(
            modifier = Modifier
                .clip(RoundedCornerShape(50))
                .background(Surface)
                .clickable(onClick = onOpenSettings)
                .padding(horizontal = 12.dp, vertical = 6.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Box(
                Modifier
                    .size(6.dp)
                    .clip(CircleShape)
                    .background(accent.base),
            )
            Spacer(Modifier.width(6.dp))
            Text(
                "${appLanguage.code.uppercase()} · $regionShort",
                style = MaterialTheme.typography.labelSmall.copy(fontWeight = FontWeight.SemiBold),
                color = TextPrimary,
            )
        }
    }
}

@Composable
private fun QuickToolTile(
    icon: ImageVector,
    label: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val interactionSource = remember { MutableInteractionSource() }
    Column(
        modifier = modifier
            .pressScale(interactionSource, pressedScale = 0.92f)
            .clip(RoundedCornerShape(12.dp))
            .clickable(interactionSource = interactionSource, indication = null, onClick = onClick)
            .padding(vertical = 8.dp, horizontal = 2.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(5.dp),
    ) {
        Box(
            Modifier
                .size(34.dp)
                .clip(RoundedCornerShape(10.dp))
                .background(SurfaceElevated),
            contentAlignment = Alignment.Center,
        ) {
            Icon(icon, label, tint = TextPrimary, modifier = Modifier.size(17.dp))
        }
        Text(
            label,
            style = MaterialTheme.typography.labelSmall.copy(fontSize = 10.5.sp),
            color = TextSecondary,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
        )
    }
}

@Composable
private fun HomeBottomDock(
    onOpenLibrary: () -> Unit,
    onOpenSplits: () -> Unit,
    onOpenSettings: () -> Unit,
) {
    val accent = LocalAccent.current
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(22.dp))
            .background(Surface)
            .padding(horizontal = 4.dp, vertical = 4.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        HomeDockItem(Icons.Outlined.Home, "Home", active = true, accentColor = accent.base, onClick = {}, modifier = Modifier.weight(1f))
        HomeDockItem(Icons.Outlined.FolderOpen, "Files", active = false, accentColor = accent.base, onClick = onOpenLibrary, modifier = Modifier.weight(1f))
        HomeDockItem(Icons.Outlined.Folder, "Splits", active = false, accentColor = accent.base, onClick = onOpenSplits, modifier = Modifier.weight(1f))
        HomeDockItem(Icons.Outlined.Settings, "Settings", active = false, accentColor = accent.base, onClick = onOpenSettings, modifier = Modifier.weight(1f))
    }
}

@Composable
private fun HomeDockItem(
    icon: ImageVector,
    label: String,
    active: Boolean,
    accentColor: Color,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val interactionSource = remember { MutableInteractionSource() }
    val tint = if (active) accentColor else TextSecondary
    Column(
        modifier = modifier
            .pressScale(interactionSource, pressedScale = 0.93f)
            .clip(RoundedCornerShape(12.dp))
            .background(if (active) accentColor.copy(alpha = 0.14f) else Color.Transparent)
            .clickable(interactionSource = interactionSource, indication = null, onClick = onClick)
            .padding(vertical = 8.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Icon(icon, label, tint = tint, modifier = Modifier.size(19.dp))
        Spacer(Modifier.height(3.dp))
        Text(
            label,
            style = MaterialTheme.typography.labelSmall.copy(
                fontSize = 10.5.sp,
                fontWeight = if (active) FontWeight.SemiBold else FontWeight.Medium,
            ),
            color = tint,
            maxLines = 1,
        )
    }
}

@Composable
private fun RecentsHeader(
    showViewAll: Boolean,
    syncStatus: SyncBannerState,
    onRefreshSync: () -> Unit,
    onViewAll: () -> Unit,
) {
    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
        Text(
            stringResource(R.string.recents),
            style = MaterialTheme.typography.titleMedium.copy(fontSize = 16.sp, fontWeight = FontWeight.SemiBold),
            color = TextPrimary,
        )
        Spacer(Modifier.width(8.dp))
        when (syncStatus) {
            SyncBannerState.Idle -> {}
            SyncBannerState.Syncing -> Text(
                "Syncing…",
                style = MaterialTheme.typography.labelSmall,
                color = TextSecondary,
            )
            is SyncBannerState.Synced -> Text(
                "Synced",
                style = MaterialTheme.typography.labelSmall,
                color = com.faithpoovathingal.airecorder.ui.theme.DownloadGreen,
                modifier = Modifier
                    .clip(RoundedCornerShape(50))
                    .background(com.faithpoovathingal.airecorder.ui.theme.DownloadGreen.copy(alpha = 0.12f))
                    .clickable(onClick = onRefreshSync)
                    .padding(horizontal = 8.dp, vertical = 2.dp),
            )
            is SyncBannerState.Error -> Text(
                "Offline · Retry",
                style = MaterialTheme.typography.labelSmall,
                color = com.faithpoovathingal.airecorder.ui.theme.VocalsAmber,
                modifier = Modifier
                    .clip(RoundedCornerShape(50))
                    .background(com.faithpoovathingal.airecorder.ui.theme.VocalsAmber.copy(alpha = 0.14f))
                    .clickable(onClick = onRefreshSync)
                    .padding(horizontal = 8.dp, vertical = 2.dp),
            )
        }
        Spacer(Modifier.weight(1f))
        if (showViewAll) {
            Row(
                Modifier
                    .clip(RoundedCornerShape(50))
                    .clickable(onClick = onViewAll)
                    .padding(horizontal = 6.dp, vertical = 4.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(stringResource(R.string.view_all), style = MaterialTheme.typography.labelMedium, color = TextSecondary)
                Spacer(Modifier.width(3.dp))
                Icon(Icons.AutoMirrored.Outlined.ArrowForward, null, tint = TextSecondary, modifier = Modifier.size(14.dp))
            }
        }
    }
}

@Composable
private fun RecentRow(
    item: RecentAudio,
    onClick: () -> Unit,
    onRename: () -> Unit,
    onDelete: () -> Unit,
) {
    var menuExpanded by remember { mutableStateOf(false) }
    Row(
        Modifier
            .fillMaxWidth()
            .clickable(onClick = onClick)
            .padding(start = 12.dp, end = 6.dp, top = 11.dp, bottom = 11.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        TypeIconTile(item.type)
        Spacer(Modifier.width(12.dp))
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
            Text(
                item.title,
                style = MaterialTheme.typography.titleMedium.copy(fontSize = 14.5.sp),
                color = TextPrimary,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                TypeChip(item.type)
                Text(
                    "${item.duration} · ${item.timeAgo}",
                    style = MaterialTheme.typography.labelSmall,
                    color = TextSecondary,
                    maxLines = 1,
                )
            }
        }
        Box {
            IconButton(onClick = { menuExpanded = true }, modifier = Modifier.size(36.dp)) {
                Icon(
                    Icons.Outlined.MoreVert,
                    stringResource(R.string.cd_more_options),
                    tint = TextSecondary,
                    modifier = Modifier.size(18.dp),
                )
            }
            DropdownMenu(
                expanded = menuExpanded,
                onDismissRequest = { menuExpanded = false },
                offset = DpOffset(0.dp, 6.dp),
                shape = RoundedCornerShape(16.dp),
                containerColor = SurfaceElevated,
                border = BorderStroke(1.dp, Outline),
                tonalElevation = 0.dp,
                shadowElevation = 12.dp,
            ) {
                RecentMenuItem(stringResource(R.string.action_open), Icons.AutoMirrored.Outlined.OpenInNew, LocalAccent.current.base, TextPrimary) {
                    menuExpanded = false
                    onClick()
                }
                RecentMenuItem("Rename", Icons.Outlined.Edit, TextSecondary, TextPrimary) {
                    menuExpanded = false
                    onRename()
                }
                HorizontalDivider(Modifier.padding(horizontal = 12.dp), color = Outline)
                RecentMenuItem(stringResource(R.string.action_delete), Icons.Outlined.Delete, Warning, Warning) {
                    menuExpanded = false
                    onDelete()
                }
            }
        }
    }
}

@Composable
private fun RecentMenuItem(
    label: String,
    icon: ImageVector,
    iconTint: Color,
    textColor: Color,
    onClick: () -> Unit,
) {
    DropdownMenuItem(
        text = { Text(label, style = MaterialTheme.typography.bodyMedium, color = textColor) },
        leadingIcon = { Icon(icon, null, tint = iconTint, modifier = Modifier.size(20.dp)) },
        onClick = onClick,
        contentPadding = PaddingValues(horizontal = 14.dp, vertical = 2.dp),
    )
}

@Composable
private fun EmptyRecents(modifier: Modifier = Modifier) {
    Column(
        modifier.fillMaxWidth(),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center,
    ) {
        Icon(Icons.Outlined.GraphicEq, null, tint = TextSecondary.copy(alpha = 0.45f), modifier = Modifier.size(38.dp))
        Spacer(Modifier.height(10.dp))
        Text(stringResource(R.string.recents_empty_title), style = MaterialTheme.typography.titleMedium, color = TextPrimary)
        Spacer(Modifier.height(4.dp))
        Text(
            stringResource(R.string.recents_empty_subtitle),
            style = MaterialTheme.typography.bodyMedium,
            color = TextSecondary,
            textAlign = TextAlign.Center,
        )
    }
}

internal val sampleRecents = listOf(
    RecentAudio("1", "Kochi Harbour Interview", "03:45", "2h ago", ProcessType.VOCAL_REMOVAL),
    RecentAudio("2", "Morning Meeting Notes", "04:18", "1d ago", ProcessType.AUDIO_SPLIT),
)

@Preview(showBackground = true, backgroundColor = 0xFF070708)
@Composable
private fun HomeScreenPreview() {
    AIRecorderTheme { HomeScreen(recents = sampleRecents) }
}
