package com.faithpoovathingal.airecorder.ui.record

import android.Manifest
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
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
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.BookmarkAdd
import androidx.compose.material.icons.outlined.HelpOutline
import androidx.compose.material.icons.outlined.Mic
import androidx.compose.material.icons.outlined.Pause
import androidx.compose.material.icons.outlined.PersonAdd
import androidx.compose.material.icons.outlined.PlayArrow
import androidx.compose.material.icons.outlined.Stop
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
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
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.workDataOf
import com.faithpoovathingal.airecorder.data.audio.CaptureEngine
import com.faithpoovathingal.airecorder.data.audio.AIRecorderStorage
import com.faithpoovathingal.airecorder.data.cloudsync.SessionSyncWorker
import com.faithpoovathingal.airecorder.data.db.MarkerEntity
import com.faithpoovathingal.airecorder.data.db.SessionDatabase
import com.faithpoovathingal.airecorder.data.db.SessionEntity
import com.faithpoovathingal.airecorder.data.stt.LiveSpeechRecognizer
import com.faithpoovathingal.airecorder.ui.components.AppHeader
import com.faithpoovathingal.airecorder.ui.theme.DownloadGreen
import com.faithpoovathingal.airecorder.ui.theme.LocalAccent
import com.faithpoovathingal.airecorder.ui.theme.Outline
import com.faithpoovathingal.airecorder.ui.theme.ShareBlue
import com.faithpoovathingal.airecorder.ui.theme.Surface
import com.faithpoovathingal.airecorder.ui.theme.SurfaceElevated
import com.faithpoovathingal.airecorder.ui.theme.TextPrimary
import com.faithpoovathingal.airecorder.ui.theme.TextSecondary
import com.faithpoovathingal.airecorder.ui.theme.VocalsAmber
import com.faithpoovathingal.airecorder.ui.theme.YouTubeRed
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.UUID

@Composable
fun RecordScreenV2(
    onBack: () -> Unit,
    onTranscribe: (title: String, sourcePath: String) -> Unit,
    onSplit: (title: String, sourcePath: String) -> Unit,
    onOpenHistory: () -> Unit = {},
    modifier: Modifier = Modifier,
) {
    val context = LocalContext.current
    val accent = LocalAccent.current
    val scope = rememberCoroutineScope()
    val db = remember { SessionDatabase.get(context) }

    val defaultTitle = remember {
        "Interview_" + SimpleDateFormat("dd_MMM_yyyy_HHmm", Locale.US).format(Date())
    }
    var title by remember { mutableStateOf(defaultTitle) }
    var distanceMode by remember { mutableStateOf(CaptureEngine.DistanceMode.NORMAL) }

    var isRecording by remember { mutableStateOf(false) }
    var isPaused by remember { mutableStateOf(false) }
    var elapsedSeconds by remember { mutableLongStateOf(0L) }
    var recordedFile by remember { mutableStateOf<File?>(null) }
    var sessionId by remember { mutableStateOf("") }
    var engineError by remember { mutableStateOf<String?>(null) }

    // Live STT
    var livePartial by remember { mutableStateOf("") }
    var liveSegments by remember { mutableStateOf(listOf<LiveSpeechRecognizer.LiveSegment>()) }
    var sttState by remember { mutableStateOf(LiveSpeechRecognizer.State.IDLE) }
    var currentSpeaker by remember { mutableStateOf("വ്യക്തി 1") }
    var speakerCount by remember { mutableIntStateOf(1) }

    // Markers
    var markers by remember { mutableStateOf(listOf<Triple<Long, String, String>>()) } // (ts, type, note)

    var hasMicPermission by remember {
        mutableStateOf(ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED)
    }

    // CaptureEngine + LiveSpeechRecognizer instances
    val engine = remember { mutableStateOf<CaptureEngine?>(null) }
    val stt = remember {
        LiveSpeechRecognizer(
            context = context,
            scope = scope,
            onSegment = { seg ->
                liveSegments = liveSegments + seg
            },
            onPartial = { partial -> livePartial = partial },
            onStateChange = { sttState = it },
        )
    }

    val persistSessionFn: () -> Unit = {
        val file = recordedFile
        if (file != null) {
        val sid = sessionId.ifBlank { "interview_" + SimpleDateFormat("yyyyMMdd_HHmmss", Locale.US).format(Date()) }
        sessionId = sid
        scope.launch(Dispatchers.IO) {
            val liveDraftJson = JSONArray().apply {
                for (seg in liveSegments) {
                    put(JSONObject().apply {
                        put("start_ms", seg.startMs)
                        put("end_ms", seg.endMs)
                        put("speaker", currentSpeaker)
                        put("text", seg.text)
                        put("is_final", seg.isFinal)
                    })
                }
            }.toString()

            db.sessionDao().upsert(SessionEntity(
                sessionId = sid,
                title = title,
                audioMasterPath = file.absolutePath,
                distanceMode = distanceMode.name,
                createdAt = System.currentTimeMillis() - elapsedSeconds * 1000,
                updatedAt = System.currentTimeMillis(),
                durationMs = elapsedSeconds * 1000L,
                pipelineStatus = "recorded",
                syncStatus = "pending",
                liveDraftJson = liveDraftJson,
            ))

            // Markers
            db.markerDao().deleteForSession(sid)
            for ((ts, type, note) in markers) {
                db.markerDao().upsert(MarkerEntity(
                    sessionId = sid,
                    markerId = UUID.randomUUID().toString().take(12),
                    timestampMs = ts,
                    type = type,
                    note = note,
                    createdAt = System.currentTimeMillis(),
                ))
            }

            // Enqueue background upload to Oracle
            val workRequest = OneTimeWorkRequestBuilder<SessionSyncWorker>()
                .setInputData(workDataOf(SessionSyncWorker.KEY_SESSION_ID to sid))
                .build()
            WorkManager.getInstance(context).enqueue(workRequest)
        }
        }
    }

    val startRecordingFn: () -> Unit = {
        val clean = AIRecorderStorage.sanitize(title).ifBlank { "Interview_${System.currentTimeMillis()}" }
        val dir = File("/storage/emulated/0/Music/${AIRecorderStorage.recordings}").apply { mkdirs() }
        val file = File(dir, "$clean.m4a")
        sessionId = "sess_" + SimpleDateFormat("yyyyMMdd_HHmmss", Locale.US).format(Date())
        liveSegments = emptyList()
        markers = emptyList()
        livePartial = ""
        engineError = null

        val eng = CaptureEngine(
            context = context,
            outputFile = file,
            distanceMode = distanceMode,
            onAmplitude = { /* waveform UI hook if needed */ },
            onError = { err -> engineError = err },
        )
        if (eng.start()) {
            engine.value = eng
            isRecording = true
            isPaused = false
            recordedFile = null
            stt.resetSession()
            stt.start()
        } else {
            engineError = "Could not start microphone"
        }
    }

    val stopRecordingFn: () -> Unit = {
        engine.value?.stop()
        engine.value = null
        stt.stop()
        isRecording = false
        isPaused = false
        // recordedFile will be set from the engine output; use predicted path
        val clean = AIRecorderStorage.sanitize(title)
        recordedFile = File("/storage/emulated/0/Music/${AIRecorderStorage.recordings}/$clean.m4a")
        persistSessionFn()
    }

    val addMarkerFn: (String, String) -> Unit = { type, note ->
        markers = markers + Triple(elapsedSeconds * 1000L, type, note)
    }

    val permissionLauncher = rememberLauncherForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { grants ->
        hasMicPermission = grants[Manifest.permission.RECORD_AUDIO]
            ?: (ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED)
        if (hasMicPermission && !isRecording) startRecordingFn()
    }

    LaunchedEffect(isRecording, isPaused) {
        while (isRecording && !isPaused) {
            kotlinx.coroutines.delay(1000)
            elapsedSeconds += 1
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
                    Icon(Icons.Outlined.Mic, null, tint = accent.base, modifier = Modifier.size(18.dp))
                    Spacer(Modifier.width(6.dp))
                    Text("Recordings", style = MaterialTheme.typography.labelLarge, color = TextPrimary)
                }
            }

            Spacer(Modifier.height(8.dp))
            Text("Record Interview", style = MaterialTheme.typography.headlineMedium, color = TextPrimary)
            Spacer(Modifier.height(4.dp))
            Text("Noise-resilient · Live Malayalam draft · Cloud sync", style = MaterialTheme.typography.bodyMedium, color = TextSecondary)

            Spacer(Modifier.height(16.dp))

            // Title + Distance Mode
            OutlinedTextField(
                value = title,
                onValueChange = { title = it },
                label = { Text("Interview Name / Title") },
                singleLine = true,
                enabled = !isRecording,
                modifier = Modifier.fillMaxWidth(),
                colors = OutlinedTextFieldDefaults.colors(
                    focusedBorderColor = accent.base, unfocusedBorderColor = Outline,
                    focusedTextColor = TextPrimary, unfocusedTextColor = TextPrimary,
                ),
            )

            Spacer(Modifier.height(10.dp))

            // Distance Mode toggle
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(12.dp))
                    .background(Surface)
                    .border(1.dp, Outline, RoundedCornerShape(12.dp))
                    .clickable(enabled = !isRecording) {
                        distanceMode = if (distanceMode == CaptureEngine.DistanceMode.NORMAL)
                            CaptureEngine.DistanceMode.FAR_FIELD else CaptureEngine.DistanceMode.NORMAL
                    }
                    .padding(14.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Icon(Icons.Outlined.Mic, null, tint = accent.base, modifier = Modifier.size(20.dp))
                Spacer(Modifier.width(12.dp))
                Column(Modifier.weight(1f)) {
                    Text("Distance / Room Mode", style = MaterialTheme.typography.titleSmall, color = TextPrimary)
                    Text(
                        if (distanceMode == CaptureEngine.DistanceMode.FAR_FIELD)
                            "Far-Field Boost: AGC ↑ · rumble cut ↑ · sensitive VAD"
                        else "Normal: balanced for close mic",
                        style = MaterialTheme.typography.bodySmall, color = TextSecondary,
                    )
                }
                // Toggle indicator
                Box(
                    Modifier
                        .size(20.dp)
                        .clip(CircleShape)
                        .background(if (distanceMode == CaptureEngine.DistanceMode.FAR_FIELD) accent.base else SurfaceElevated)
                        .border(2.dp, Outline, CircleShape),
                )
            }

            Spacer(Modifier.height(18.dp))

            // Timer + status
            Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally) {
                val h = elapsedSeconds / 3600
                val m = (elapsedSeconds % 3600) / 60
                val s = elapsedSeconds % 60
                Text(
                    if (h > 0) "%02d:%02d:%02d".format(h, m, s) else "%02d:%02d".format(m, s),
                    fontSize = 42.sp, fontWeight = FontWeight.Bold,
                    color = if (isRecording && !isPaused) accent.base else TextPrimary,
                )
                Spacer(Modifier.height(4.dp))
                Text(
                    when {
                        engineError != null -> engineError!!
                        sttState == LiveSpeechRecognizer.State.RESTARTING -> "Live STT restarting…"
                        isPaused -> "Paused"
                        isRecording -> "● Recording · live draft active"
                        recordedFile != null -> "Saved + queued for cloud sync"
                        else -> "Ready — ${distanceMode.label} mode"
                    },
                    style = MaterialTheme.typography.bodySmall,
                    color = when {
                        engineError != null -> YouTubeRed
                        isRecording && !isPaused -> YouTubeRed
                        else -> TextSecondary
                    },
                )
            }

            Spacer(Modifier.height(14.dp))

            // Controls
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.Center, verticalAlignment = Alignment.CenterVertically) {
                if (isRecording) {
                    // Pause/Resume
                    Box(Modifier.size(52.dp).clip(CircleShape).background(SurfaceElevated)
                        .clickable { isPaused = !isPaused }, contentAlignment = Alignment.Center) {
                        Icon(if (isPaused) Icons.Outlined.PlayArrow else Icons.Outlined.Pause,
                            null, tint = accent.base, modifier = Modifier.size(26.dp))
                    }
                    Spacer(Modifier.width(22.dp))
                    // Stop
                    Box(Modifier.size(72.dp).clip(CircleShape).background(YouTubeRed)
                        .clickable { stopRecordingFn() }, contentAlignment = Alignment.Center) {
                        Icon(Icons.Outlined.Stop, "Stop", tint = Color.White, modifier = Modifier.size(34.dp))
                    }
                    Spacer(Modifier.width(22.dp))
                    // New Speaker
                    Box(Modifier.size(52.dp).clip(CircleShape).background(ShareBlue.copy(alpha = 0.2f))
                        .clickable {
                            speakerCount++
                            currentSpeaker = "വ്യക്തി $speakerCount"
                            stt.setSpeaker(currentSpeaker)
                            addMarkerFn("new_speaker", currentSpeaker)
                        }, contentAlignment = Alignment.Center) {
                        Icon(Icons.Outlined.PersonAdd, "New Speaker", tint = ShareBlue, modifier = Modifier.size(24.dp))
                    }
                    Spacer(Modifier.width(12.dp))
                    // Key Story
                    Box(Modifier.size(52.dp).clip(CircleShape).background(VocalsAmber.copy(alpha = 0.2f))
                        .clickable { addMarkerFn("key_story", "") }, contentAlignment = Alignment.Center) {
                        Icon(Icons.Outlined.BookmarkAdd, "Key Story", tint = VocalsAmber, modifier = Modifier.size(24.dp))
                    }
                    Spacer(Modifier.width(12.dp))
                    // Check Name/Place
                    Box(Modifier.size(52.dp).clip(CircleShape).background(DownloadGreen.copy(alpha = 0.2f))
                        .clickable { addMarkerFn("check_name", "") }, contentAlignment = Alignment.Center) {
                        Icon(Icons.Outlined.HelpOutline, "Check Name", tint = DownloadGreen, modifier = Modifier.size(24.dp))
                    }
                } else {
                    // Start
                    Box(Modifier.size(76.dp).clip(CircleShape).background(accent.base)
                        .clickable {
                            if (!hasMicPermission) {
                                permissionLauncher.launch(arrayOf(
                                    Manifest.permission.RECORD_AUDIO,
                                    Manifest.permission.READ_PHONE_STATE,
                                ))
                            } else startRecordingFn()
                        }, contentAlignment = Alignment.Center) {
                        Icon(Icons.Outlined.Mic, "Record", tint = Color.Black, modifier = Modifier.size(38.dp))
                    }
                }
            }

            Spacer(Modifier.height(12.dp))

            // Live draft panel
            if (isRecording || liveSegments.isNotEmpty()) {
                Text(
                    "Live Malayalam Draft ${if (currentSpeaker.isNotBlank()) "· $currentSpeaker" else ""}",
                    style = MaterialTheme.typography.titleSmall, color = TextSecondary,
                )
                Spacer(Modifier.height(6.dp))
                val listState = rememberLazyListState()
                LaunchedEffect(liveSegments.size, livePartial) {
                    if (liveSegments.isNotEmpty() || livePartial.isNotBlank()) {
                        listState.animateScrollToItem(maxOf(0, liveSegments.size - 1))
                    }
                }
                LazyColumn(
                    state = listState,
                    modifier = Modifier
                        .weight(1f)
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(14.dp))
                        .background(Surface)
                        .border(1.dp, Outline, RoundedCornerShape(14.dp))
                        .padding(12.dp),
                ) {
                    items(liveSegments) { seg ->
                        Text(
                            buildString {
                                append("${seg.startMs / 1000}s · ")
                                append(seg.text)
                            },
                            style = MaterialTheme.typography.bodyMedium.copy(lineHeight = 22.sp),
                            color = TextPrimary,
                        )
                        Spacer(Modifier.height(6.dp))
                    }
                    if (livePartial.isNotBlank()) {
                        item {
                            Text(
                                livePartial,
                                style = MaterialTheme.typography.bodyMedium.copy(lineHeight = 22.sp),
                                color = TextSecondary,
                            )
                        }
                    }
                    if (liveSegments.isEmpty() && livePartial.isBlank() && isRecording) {
                        item {
                            Text(
                                if (sttState == LiveSpeechRecognizer.State.RESTARTING) "Live STT restarting…"
                                else "Listening… Malayalam words appear here in real time.",
                                style = MaterialTheme.typography.bodySmall, color = TextSecondary,
                            )
                        }
                    }
                }
            } else {
                Spacer(Modifier.weight(1f))
            }

            Spacer(Modifier.height(8.dp))
        }
    }
}
