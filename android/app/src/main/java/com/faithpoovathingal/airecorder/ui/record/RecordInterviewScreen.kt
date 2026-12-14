package com.faithpoovathingal.airecorder.ui.record

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.animation.AnimatedVisibility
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
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Check
import androidx.compose.material.icons.outlined.ContentCut
import androidx.compose.material.icons.outlined.Description
import androidx.compose.material.icons.outlined.FolderOpen
import androidx.compose.material.icons.outlined.Mic
import androidx.compose.material.icons.outlined.Pause
import androidx.compose.material.icons.outlined.PlayArrow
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
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.faithpoovathingal.airecorder.R
import com.faithpoovathingal.airecorder.data.audio.RecordingService
import com.faithpoovathingal.airecorder.ui.components.AppHeader
import com.faithpoovathingal.airecorder.ui.components.DeveloperFooter
import com.faithpoovathingal.airecorder.ui.components.PrimaryButton
import com.faithpoovathingal.airecorder.ui.theme.DownloadGreen
import com.faithpoovathingal.airecorder.ui.theme.InstrumentalTeal
import com.faithpoovathingal.airecorder.ui.theme.LocalAccent
import com.faithpoovathingal.airecorder.ui.theme.Outline
import com.faithpoovathingal.airecorder.ui.theme.Surface
import com.faithpoovathingal.airecorder.ui.theme.SurfaceElevated
import com.faithpoovathingal.airecorder.data.cloudsync.CloudSyncManager
import com.faithpoovathingal.airecorder.ui.theme.TextPrimary
import com.faithpoovathingal.airecorder.ui.theme.TextSecondary
import com.faithpoovathingal.airecorder.ui.theme.YouTubeRed
import java.io.File
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

@Composable
fun RecordInterviewScreen(
    onBack: () -> Unit,
    onTranscribe: (title: String, sourcePath: String) -> Unit,
    onSplit: (title: String, sourcePath: String) -> Unit,
    onOpenHistory: () -> Unit = {},
    modifier: Modifier = Modifier,
) {
    val context = LocalContext.current
    val accent = LocalAccent.current

    val defaultTitle = remember {
        "Interview_" + SimpleDateFormat("dd_MMM_yyyy_HHmm", Locale.US).format(Date())
    }
    var title by remember { mutableStateOf(defaultTitle) }

    val serviceState by RecordingService.state.collectAsStateWithLifecycle()
    val isRecording = serviceState.isRecording
    val isPaused = serviceState.isPaused
    val elapsedSeconds = serviceState.elapsedSeconds
    val recordedFile = serviceState.outputFile

    LaunchedEffect(serviceState.isRecording, serviceState.title) {
        if (serviceState.isRecording && serviceState.title.isNotBlank()) {
            title = serviceState.title
        }
    }

    var hasMicPermission by remember {
        mutableStateOf(
            ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED,
        )
    }

    val permissionLauncher = rememberLauncherForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { grants ->
        val micGranted = grants[Manifest.permission.RECORD_AUDIO]
            ?: (ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED)
        hasMicPermission = micGranted
        if (micGranted) {
            RecordingService.start(context, title)
        }
    }
    Box(modifier.fillMaxSize().background(MaterialTheme.colorScheme.background)) {
        Column(
            Modifier
                .fillMaxSize()
                .windowInsetsPadding(WindowInsets.systemBars)
                .padding(horizontal = 20.dp),
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                AppHeader(onBack = onBack, modifier = Modifier.weight(1f))
                Row(
                    modifier = Modifier
                        .clip(RoundedCornerShape(50))
                        .background(SurfaceElevated)
                        .clickable(onClick = onOpenHistory)
                        .padding(horizontal = 14.dp, vertical = 8.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Icon(Icons.Outlined.FolderOpen, null, tint = accent.base, modifier = Modifier.size(18.dp))
                    Spacer(Modifier.width(6.dp))
                    Text("Recordings", style = MaterialTheme.typography.labelLarge, color = TextPrimary)
                }
            }

            Spacer(Modifier.height(8.dp))
            Text(
                "Record Interview",
                style = MaterialTheme.typography.headlineMedium,
                color = TextPrimary,
            )
            Spacer(Modifier.height(4.dp))
            Text(
                "High quality recording for interview discussions",
                style = MaterialTheme.typography.bodyMedium,
                color = TextSecondary,
            )

            Spacer(Modifier.height(24.dp))

            // Interview Name input
            OutlinedTextField(
                value = title,
                onValueChange = { title = it },
                label = { Text("Interview Name / Title") },
                singleLine = true,
                enabled = !isRecording,
                modifier = Modifier.fillMaxWidth(),
                colors = OutlinedTextFieldDefaults.colors(
                    focusedBorderColor = accent.base,
                    unfocusedBorderColor = Outline,
                    focusedTextColor = TextPrimary,
                    unfocusedTextColor = TextPrimary,
                ),
            )

            Spacer(Modifier.height(36.dp))

            // Timer display
            Column(
                modifier = Modifier.fillMaxWidth(),
                horizontalAlignment = Alignment.CenterHorizontally,
            ) {
                val h = elapsedSeconds / 3600
                val m = (elapsedSeconds % 3600) / 60
                val s = elapsedSeconds % 60
                val timeString = if (h > 0) "%02d:%02d:%02d".format(h, m, s) else "%02d:%02d".format(m, s)

                Text(
                    timeString,
                    fontSize = 48.sp,
                    fontWeight = FontWeight.Bold,
                    color = if (isRecording && !isPaused) accent.base else TextPrimary,
                )
                Spacer(Modifier.height(8.dp))
                val statusText = when {
                    serviceState.error != null -> serviceState.error!!
                    !serviceState.statusNote.isNullOrBlank() -> serviceState.statusNote!!
                    isPaused -> "Paused"
                    isRecording -> "Recording discussion in background..."
                    recordedFile != null -> "Saved to Music/AI Recorder/Recordings"
                    else -> "Ready to record"
                }
                Text(
                    statusText,
                    style = MaterialTheme.typography.bodyMedium,
                    color = when {
                        serviceState.error != null -> YouTubeRed
                        isRecording && !isPaused -> YouTubeRed
                        else -> TextSecondary
                    },
                )
            }

            Spacer(Modifier.height(36.dp))

            // Recording Controls
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.Center,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                if (isRecording) {
                    // Pause / Resume Button
                    Box(
                        modifier = Modifier
                            .size(56.dp)
                            .clip(CircleShape)
                            .background(SurfaceElevated)
                            .clickable {
                                if (isPaused) {
                                    RecordingService.resume(context)
                                } else {
                                    RecordingService.pause(context)
                                }
                            },
                    ) {
                        Icon(
                            if (isPaused) Icons.Outlined.PlayArrow else Icons.Outlined.Pause,
                            contentDescription = if (isPaused) "Resume" else "Pause",
                            tint = accent.base,
                            modifier = Modifier.size(28.dp),
                        )
                    }

                    Spacer(Modifier.width(28.dp))

                    // Stop Button
                    Box(
                        modifier = Modifier
                            .size(76.dp)
                            .clip(CircleShape)
                            .background(YouTubeRed)
                            .clickable {
                                RecordingService.stop(context)
                            },
                    ) {
                        Icon(
                            Icons.Outlined.Stop,
                            contentDescription = "Stop",
                            tint = Color.White,
                            modifier = Modifier.size(36.dp),
                        )
                    }
                } else {
                    // Start Recording Button
                    Box(
                        modifier = Modifier
                            .size(80.dp)
                            .clip(CircleShape)
                            .background(accent.base)
                            .clickable {
                                val perms = buildList {
                                    if (!hasMicPermission) add(Manifest.permission.RECORD_AUDIO)
                                    if (ContextCompat.checkSelfPermission(context, Manifest.permission.READ_PHONE_STATE) != PackageManager.PERMISSION_GRANTED) {
                                        add(Manifest.permission.READ_PHONE_STATE)
                                    }
                                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
                                        ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
                                    ) {
                                        add(Manifest.permission.POST_NOTIFICATIONS)
                                    }
                                }
                                if (!hasMicPermission) {
                                    permissionLauncher.launch(perms.toTypedArray())
                                } else {
                                    if (perms.isNotEmpty()) {
                                        permissionLauncher.launch(perms.toTypedArray())
                                    } else {
                                        RecordingService.start(context, title)
                                    }
                                }
                            },
                        contentAlignment = Alignment.Center,
                    ) {
                        Icon(
                            Icons.Outlined.Mic,
                            contentDescription = "Record",
                            tint = Color.Black,
                            modifier = Modifier.size(40.dp),
                        )
                    }
                }
            }

            Spacer(Modifier.height(28.dp))

            // Post-recording actions
            AnimatedVisibility(visible = recordedFile != null && !isRecording) {
                recordedFile?.let { file ->
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(16.dp))
                            .background(Surface)
                            .border(1.dp, Outline, RoundedCornerShape(16.dp))
                            .padding(16.dp),
                    ) {
                        Text(
                            "Recording Complete",
                            style = MaterialTheme.typography.titleMedium,
                            color = TextPrimary,
                        )
                        Spacer(Modifier.height(4.dp))
                        Text(
                            file.name,
                            style = MaterialTheme.typography.bodySmall,
                            color = TextSecondary,
                        )
                        Spacer(Modifier.height(4.dp))
                        // Cloud sync status (Google Photos-style: upload starts automatically)
                        val scope = rememberCoroutineScope()
                        var cloudState by remember(file.absolutePath) { mutableStateOf("Syncing to cloud…") }
                        LaunchedEffect(file.absolutePath) {
                            scope.launch(Dispatchers.IO) {
                                val result = CloudSyncManager.upload(
                                    context = context,
                                    file = file,
                                    title = file.nameWithoutExtension,
                                    kind = file.extension.lowercase(),
                                    origin = "phone",
                                )
                                cloudState = result.fold(
                                    onSuccess = { "Synced to cloud ✓ — available on your PC" },
                                    onFailure = { "Cloud sync pending (will retry)" },
                                )
                            }
                        }
                        Text(
                            cloudState,
                            style = MaterialTheme.typography.labelSmall,
                            color = DownloadGreen,
                        )
                        Spacer(Modifier.height(16.dp))

                        // Transcribe to Malayalam Docs button
                        PrimaryButton(
                            text = "Transcribe to Malayalam Docs (.docx)",
                            onClick = { onTranscribe(title, file.absolutePath) },
                        )

                        Spacer(Modifier.height(10.dp))

                        // Split Audio button
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(12.dp))
                                .background(SurfaceElevated)
                                .clickable { onSplit(title, file.absolutePath) }
                                .padding(14.dp),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Icon(Icons.Outlined.ContentCut, null, tint = accent.base, modifier = Modifier.size(20.dp))
                            Spacer(Modifier.width(12.dp))
                            Text("Split Audio into Parts", style = MaterialTheme.typography.titleSmall, color = TextPrimary)
                        }
                    }
                }
            }

        }
    }
}
