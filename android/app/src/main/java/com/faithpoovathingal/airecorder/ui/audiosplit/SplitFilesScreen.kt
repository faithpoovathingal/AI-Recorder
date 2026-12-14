package com.faithpoovathingal.airecorder.ui.audiosplit

import android.content.Context
import android.content.Intent
import android.widget.Toast
import androidx.activity.compose.BackHandler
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
import androidx.compose.material.icons.automirrored.outlined.ArrowForward
import androidx.compose.material.icons.outlined.CheckCircle
import androidx.compose.material.icons.outlined.Description
import androidx.compose.material.icons.outlined.Folder
import androidx.compose.material.icons.outlined.PlayArrow
import androidx.compose.material.icons.outlined.Share
import androidx.compose.material.icons.outlined.Stop
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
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
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.core.content.FileProvider
import androidx.media3.common.MediaItem
import androidx.media3.exoplayer.ExoPlayer
import com.faithpoovathingal.airecorder.data.audio.SplitClipFile
import com.faithpoovathingal.airecorder.data.audio.SplitFolder
import com.faithpoovathingal.airecorder.data.audio.SplitsRepository
import com.faithpoovathingal.airecorder.ui.components.AppHeader
import com.faithpoovathingal.airecorder.ui.components.DeveloperFooter
import com.faithpoovathingal.airecorder.ui.theme.Background
import com.faithpoovathingal.airecorder.ui.theme.DownloadGreen
import com.faithpoovathingal.airecorder.ui.theme.InstrumentalTeal
import com.faithpoovathingal.airecorder.ui.theme.LocalAccent
import com.faithpoovathingal.airecorder.ui.theme.Outline
import com.faithpoovathingal.airecorder.ui.theme.Surface
import com.faithpoovathingal.airecorder.ui.theme.SurfaceElevated
import com.faithpoovathingal.airecorder.ui.theme.TextPrimary
import com.faithpoovathingal.airecorder.ui.theme.TextSecondary
import java.io.File
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

@Composable
fun SplitFilesScreen(
    onBack: () -> Unit,
    onTranscribe: (title: String, sourcePath: String) -> Unit,
    modifier: Modifier = Modifier,
) {
    val context = LocalContext.current
    val accent = LocalAccent.current

    var folders by remember { mutableStateOf<List<SplitFolder>>(emptyList()) }
    var selectedFolder by remember { mutableStateOf<SplitFolder?>(null) }

    val player = remember { ExoPlayer.Builder(context).build() }
    var playingPath by remember { mutableStateOf<String?>(null) }

    LaunchedEffect(Unit) {
        val initial = withContext(Dispatchers.IO) {
            SplitsRepository.scanSplitFolders(context)
        }
        folders = initial

        if (initial.any { it.totalDurationFormatted.isBlank() || it.clips.any { c -> c.durationMs <= 0L } }) {
            val mutable = initial.toMutableList()
            withContext(Dispatchers.IO) {
                for (idx in mutable.indices) {
                    val folder = mutable[idx]
                    if (folder.totalDurationFormatted.isBlank() || folder.clips.any { it.durationMs <= 0L }) {
                        val resolved = SplitsRepository.resolveFolderDurations(context, folder)
                        mutable[idx] = resolved
                        folders = mutable.toList()
                        if (selectedFolder?.folderPath == resolved.folderPath) {
                            selectedFolder = resolved
                        }
                    }
                }
            }
        }
    }

    DisposableEffect(Unit) {
        onDispose { player.release() }
    }

    BackHandler(enabled = selectedFolder != null) {
        player.stop()
        playingPath = null
        selectedFolder = null
    }

    Box(modifier.fillMaxSize().background(MaterialTheme.colorScheme.background)) {
        Column(
            Modifier
                .fillMaxSize()
                .windowInsetsPadding(WindowInsets.systemBars)
                .padding(horizontal = 20.dp),
        ) {
            AppHeader(onBack = {
                if (selectedFolder != null) {
                    player.stop()
                    playingPath = null
                    selectedFolder = null
                } else {
                    onBack()
                }
            })

            Spacer(Modifier.height(8.dp))

            val current = selectedFolder
            if (current == null) {
                Text(
                    "Split Files",
                    style = MaterialTheme.typography.headlineMedium,
                    color = TextPrimary,
                )
                Spacer(Modifier.height(4.dp))
                Text(
                    "Saved in Internal storage > AI Splitter",
                    style = MaterialTheme.typography.bodyMedium,
                    color = TextSecondary,
                )
                Spacer(Modifier.height(16.dp))

                if (folders.isEmpty()) {
                    Box(Modifier.weight(1f).fillMaxWidth(), contentAlignment = Alignment.Center) {
                        Text(
                            "No split files found yet.\nSplit any audio to see parts here.",
                            style = MaterialTheme.typography.bodyMedium,
                            color = TextSecondary,
                        )
                    }
                } else {
                    LazyColumn(
                        modifier = Modifier.weight(1f),
                        verticalArrangement = Arrangement.spacedBy(12.dp),
                    ) {
                        items(folders, key = { it.folderPath }) { folder ->
                            SplitFolderCard(folder) {
                                selectedFolder = folder
                            }
                        }
                    }
                }
            } else {
                Text(
                    current.name,
                    style = MaterialTheme.typography.headlineSmall,
                    color = TextPrimary,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis,
                )
                Spacer(Modifier.height(4.dp))
                val subInfo = buildString {
                    if (current.totalDurationFormatted.isNotBlank()) {
                        append("${current.totalDurationFormatted} · ")
                    }
                    append("${current.clips.size} split files · ${current.totalSizeFormatted} · Tap Share to send to Gemini app")
                }
                Text(
                    subInfo,
                    style = MaterialTheme.typography.bodySmall,
                    color = TextSecondary,
                )
                Spacer(Modifier.height(16.dp))

                LazyColumn(
                    modifier = Modifier.weight(1f),
                    verticalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    items(current.clips, key = { it.filePath }) { clip ->
                        SplitClipCard(
                            clip = clip,
                            isPlaying = playingPath == clip.filePath,
                            onPlayToggle = {
                                if (playingPath == clip.filePath) {
                                    player.stop()
                                    playingPath = null
                                } else {
                                    player.stop()
                                    player.setMediaItem(MediaItem.fromUri(android.net.Uri.fromFile(File(clip.filePath))))
                                    player.prepare()
                                    player.play()
                                    playingPath = clip.filePath
                                }
                            },
                            onShare = {
                                shareClipToApp(context, File(clip.filePath), clip.mimeType)
                            },
                            onTranscribe = {
                                onTranscribe(clip.title, clip.filePath)
                            },
                        )
                    }
                }
            }

        }
    }
}

@Composable
private fun SplitFolderCard(folder: SplitFolder, onClick: () -> Unit) {
    val accent = LocalAccent.current
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(16.dp))
            .background(Surface)
            .border(1.dp, Outline, RoundedCornerShape(16.dp))
            .clickable(onClick = onClick)
            .padding(16.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Box(
            modifier = Modifier
                .size(46.dp)
                .clip(RoundedCornerShape(12.dp))
                .background(InstrumentalTeal.copy(alpha = 0.16f)),
            contentAlignment = Alignment.Center,
        ) {
            Icon(Icons.Outlined.Folder, null, tint = InstrumentalTeal, modifier = Modifier.size(24.dp))
        }

        Spacer(Modifier.width(14.dp))

        Column(Modifier.weight(1f)) {
            Text(
                folder.name,
                style = MaterialTheme.typography.titleMedium,
                fontWeight = FontWeight.SemiBold,
                color = TextPrimary,
                maxLines = 2,
                overflow = TextOverflow.Ellipsis,
            )
            Spacer(Modifier.height(4.dp))
            Row(verticalAlignment = Alignment.CenterVertically) {
                if (folder.totalDurationFormatted.isNotBlank()) {
                    Text(folder.totalDurationFormatted, style = MaterialTheme.typography.labelSmall, fontWeight = FontWeight.SemiBold, color = accent.base)
                    Text("  ·  ", style = MaterialTheme.typography.labelSmall, color = TextSecondary)
                }
                Text(
                    "${folder.clips.size} clips  ·  ${folder.totalSizeFormatted}  ·  ${folder.formattedDate}",
                    style = MaterialTheme.typography.labelSmall,
                    color = TextSecondary,
                )
            }
        }

        Spacer(Modifier.width(8.dp))
        Icon(Icons.AutoMirrored.Outlined.ArrowForward, null, tint = accent.base, modifier = Modifier.size(20.dp))
    }
}

@Composable
private fun SplitClipCard(
    clip: SplitClipFile,
    isPlaying: Boolean,
    onPlayToggle: () -> Unit,
    onShare: () -> Unit,
    onTranscribe: () -> Unit,
) {
    val accent = LocalAccent.current

    Column(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(16.dp))
            .background(Surface)
            .border(1.dp, Outline, RoundedCornerShape(16.dp))
            .padding(14.dp),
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
                    clip.name,
                    style = MaterialTheme.typography.titleMedium,
                    fontWeight = FontWeight.SemiBold,
                    color = TextPrimary,
                )
                Spacer(Modifier.height(2.dp))
                Row(verticalAlignment = Alignment.CenterVertically) {
                    if (clip.formattedDuration.isNotBlank()) {
                        Text(clip.formattedDuration, style = MaterialTheme.typography.labelSmall, fontWeight = FontWeight.SemiBold, color = accent.base)
                        Text("  ·  ", style = MaterialTheme.typography.labelSmall, color = TextSecondary)
                    }
                    Text(
                        clip.formattedSize,
                        style = MaterialTheme.typography.labelSmall,
                        color = TextSecondary,
                    )
                }
            }

            if (clip.hasTranscript) {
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
            }
        }

        Spacer(Modifier.height(12.dp))

        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            // Share to Gemini / WhatsApp
            Row(
                modifier = Modifier
                    .weight(1f)
                    .clip(RoundedCornerShape(10.dp))
                    .background(accent.base.copy(alpha = 0.18f))
                    .clickable(onClick = onShare)
                    .padding(vertical = 10.dp, horizontal = 12.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.Center,
            ) {
                Icon(Icons.Outlined.Share, null, tint = accent.base, modifier = Modifier.size(16.dp))
                Spacer(Modifier.width(6.dp))
                Text("Share (Gemini)", style = MaterialTheme.typography.labelLarge, fontWeight = FontWeight.SemiBold, color = TextPrimary)
            }

            // Transcribe / View Transcript
            Row(
                modifier = Modifier
                    .weight(1f)
                    .clip(RoundedCornerShape(10.dp))
                    .background(if (clip.hasTranscript) DownloadGreen.copy(alpha = 0.18f) else SurfaceElevated)
                    .clickable(onClick = onTranscribe)
                    .padding(vertical = 10.dp, horizontal = 12.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.Center,
            ) {
                Icon(
                    if (clip.hasTranscript) Icons.Outlined.CheckCircle else Icons.Outlined.Description,
                    null,
                    tint = if (clip.hasTranscript) DownloadGreen else TextSecondary,
                    modifier = Modifier.size(16.dp),
                )
                Spacer(Modifier.width(6.dp))
                Text(
                    if (clip.hasTranscript) "View Transcript" else "Transcribe",
                    style = MaterialTheme.typography.labelLarge,
                    color = if (clip.hasTranscript) TextPrimary else TextSecondary,
                )
            }
        }
    }
}

private fun shareClipToApp(context: Context, file: File, mimeType: String) {
    try {
        val uri = FileProvider.getUriForFile(context, "${context.packageName}.fileprovider", file)
        val intent = Intent(Intent.ACTION_SEND).apply {
            type = mimeType
            putExtra(Intent.EXTRA_STREAM, uri)
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }
        context.startActivity(Intent.createChooser(intent, "Share ${file.name} to Gemini or WhatsApp"))
    } catch (t: Throwable) {
        Toast.makeText(context, "Could not share clip: ${t.message}", Toast.LENGTH_SHORT).show()
    }
}
