package com.faithpoovathingal.airecorder.ui.record

import android.Manifest
import android.content.pm.PackageManager
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.animation.expandVertically
import androidx.compose.animation.shrinkVertically
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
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
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.HelpOutline
import androidx.compose.material.icons.outlined.BookmarkAdd
import androidx.compose.material.icons.outlined.ContentCut
import androidx.compose.material.icons.outlined.Delete
import androidx.compose.material.icons.outlined.Description
import androidx.compose.material.icons.outlined.FolderOpen
import androidx.compose.material.icons.outlined.Mic
import androidx.compose.material.icons.outlined.Pause
import androidx.compose.material.icons.outlined.PersonAdd
import androidx.compose.material.icons.outlined.PlayArrow
import androidx.compose.material.icons.outlined.Stop
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import android.widget.Toast
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.workDataOf
import com.faithpoovathingal.airecorder.data.audio.AIRecorderStorage
import com.faithpoovathingal.airecorder.data.audio.CaptureEngine
import com.faithpoovathingal.airecorder.data.audio.RecordingsRepository
import com.faithpoovathingal.airecorder.data.cloudsync.CloudSyncManager
import com.faithpoovathingal.airecorder.data.cloudsync.SessionSyncWorker
import com.faithpoovathingal.airecorder.data.db.MarkerEntity
import com.faithpoovathingal.airecorder.data.db.SessionDatabase
import com.faithpoovathingal.airecorder.data.db.SessionEntity
import com.faithpoovathingal.airecorder.data.stt.LiveSpeechRecognizer
import com.faithpoovathingal.airecorder.ui.components.AppHeader
import com.faithpoovathingal.airecorder.ui.theme.AirMotion
import com.faithpoovathingal.airecorder.ui.theme.DownloadGreen
import com.faithpoovathingal.airecorder.ui.theme.LocalAccent
import com.faithpoovathingal.airecorder.ui.theme.ShareBlue
import com.faithpoovathingal.airecorder.ui.theme.Surface
import com.faithpoovathingal.airecorder.ui.theme.SurfaceElevated
import com.faithpoovathingal.airecorder.ui.theme.TextPrimary
import com.faithpoovathingal.airecorder.ui.theme.TextSecondary
import com.faithpoovathingal.airecorder.ui.theme.VocalsAmber
import com.faithpoovathingal.airecorder.ui.theme.YouTubeRed
import com.faithpoovathingal.airecorder.ui.theme.groupedItemShape
import com.faithpoovathingal.airecorder.ui.theme.pressScale
import com.faithpoovathingal.airecorder.ui.theme.rememberPressMorphShape
import java.io.File
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.UUID
import kotlin.math.PI
import kotlin.math.max
import kotlin.math.sin
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import org.json.JSONArray
import org.json.JSONObject

private const val WAVE_BARS = 44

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
        "Interview_" + SimpleDateFormat("dd_MMM_HHmm", Locale.US).format(Date())
    }
    var title by remember { mutableStateOf(defaultTitle) }
    var distanceMode by remember { mutableStateOf(CaptureEngine.DistanceMode.NORMAL) }

    var isRecording by remember { mutableStateOf(false) }
    var isPaused by remember { mutableStateOf(false) }
    var elapsedSeconds by remember { mutableLongStateOf(0L) }
    var recordedFile by remember { mutableStateOf<File?>(null) }
    var showDeleteConfirm by remember { mutableStateOf(false) }
    var sessionId by remember { mutableStateOf("") }
    var engineError by remember { mutableStateOf<String?>(null) }

    // Real-time amplitude buffer for live scrolling waveform
    val amplitudes = remember { mutableStateListOf<Float>().apply { repeat(WAVE_BARS) { add(0.06f) } } }
    var latestAmp by remember { mutableIntStateOf(0) }

    // Live STT
    var livePartial by remember { mutableStateOf("") }
    var liveSegments by remember { mutableStateOf(listOf<LiveSpeechRecognizer.LiveSegment>()) }
    var sttState by remember { mutableStateOf(LiveSpeechRecognizer.State.IDLE) }
    var currentSpeaker by remember { mutableStateOf("വ്യക്തി 1") }
    var speakerCount by remember { mutableIntStateOf(1) }

    // Markers
    var markers by remember { mutableStateOf(listOf<Triple<Long, String, String>>()) }

    var hasMicPermission by remember {
        mutableStateOf(ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED)
    }

    val engine = remember { mutableStateOf<CaptureEngine?>(null) }
    var micSilentWarning by remember { mutableStateOf(false) }
    val stt = remember {
        LiveSpeechRecognizer(
            context = context,
            scope = scope,
            onSegment = { seg -> liveSegments = liveSegments + seg },
            onPartial = { partial -> livePartial = partial },
            onStateChange = { sttState = it },
        )
    }

    // Feed real mic amplitude into scrolling waveform at ~18fps while recording
    LaunchedEffect(isRecording, isPaused) {
        while (isRecording && !isPaused) {
            val normalized = ((latestAmp / 14000f).coerceIn(0f, 1f)).let { raw ->
                max(0.06f, raw * 0.92f + 0.06f)
            }
            amplitudes.add(normalized)
            if (amplitudes.size > WAVE_BARS) amplitudes.removeAt(0)
            latestAmp = (latestAmp * 0.45f).toInt()
            delay(55)
        }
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

                val workRequest = OneTimeWorkRequestBuilder<SessionSyncWorker>()
                    .setInputData(workDataOf(SessionSyncWorker.KEY_SESSION_ID to sid))
                    .build()
                WorkManager.getInstance(context).enqueue(workRequest)
            }
        }
    }

    val startRecordingFn: () -> Unit = {
        val clean = AIRecorderStorage.sanitize(title).ifBlank { "Interview_${System.currentTimeMillis()}" }
        val dir = CloudSyncManager.writableRecordingsDir(context)
        var file = File(dir, "$clean.m4a")
        var suffix = 1
        while (file.exists()) {
            file = File(dir, "${clean}_$suffix.m4a")
            suffix++
        }
        sessionId = "sess_" + SimpleDateFormat("yyyyMMdd_HHmmss", Locale.US).format(Date())
        liveSegments = emptyList()
        markers = emptyList()
        livePartial = ""
        elapsedSeconds = 0L
        micSilentWarning = false
        engineError = null
        recordedFile = file
        amplitudes.clear()
        repeat(WAVE_BARS) { amplitudes.add(0.06f) }

        val eng = CaptureEngine(
            context = context,
            outputFile = file,
            distanceMode = distanceMode,
            onAmplitude = { amp -> if (amp > latestAmp) latestAmp = amp },
            onSilenceWarning = { silent -> micSilentWarning = silent },
            onError = { err -> engineError = err },
        )
        if (eng.start()) {
            engine.value = eng
            isRecording = true
            isPaused = false
            stt.resetSession()
            stt.start()
        } else {
            recordedFile = null
            engineError = "Could not start microphone"
        }
    }

    val stopRecordingFn: () -> Unit = {
        val saved = engine.value?.stop()
        val hadAudio = (engine.value?.peakLevelOverall ?: 0) >= 40
        engine.value = null
        stt.stop()
        isRecording = false
        isPaused = false
        if (saved != null && saved.exists()) {
            recordedFile = saved
            persistSessionFn()
            if (!hadAudio) {
                engineError = "Saved, but mic was silent (check input)"
            }
        }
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
            delay(1000)
            elapsedSeconds += 1
        }
    }

    Box(modifier.fillMaxSize().background(MaterialTheme.colorScheme.background)) {
        Column(
            Modifier
                .fillMaxSize()
                .windowInsetsPadding(WindowInsets.systemBars)
                .padding(horizontal = 18.dp),
        ) {
            // Single compact top header (left Back + title + quiet Recordings pill)
            AppHeader(
                onBack = onBack,
                title = "Record",
                actions = {
                    val histInt = remember { MutableInteractionSource() }
                    Row(
                        modifier = Modifier
                            .pressScale(histInt, pressedScale = 0.94f)
                            .clip(RoundedCornerShape(50))
                            .background(Surface)
                            .clickable(interactionSource = histInt, indication = null, onClick = onOpenHistory)
                            .padding(horizontal = 12.dp, vertical = 7.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Icon(Icons.Outlined.FolderOpen, null, tint = accent.base, modifier = Modifier.size(16.dp))
                        Spacer(Modifier.width(6.dp))
                        Text("Files", style = MaterialTheme.typography.labelLarge, color = TextPrimary)
                    }
                },
            )

            Spacer(Modifier.height(10.dp))

            // Clean borderless tonal title input
            OutlinedTextField(
                value = title,
                onValueChange = { title = it },
                placeholder = { Text("Session title", color = TextSecondary) },
                singleLine = true,
                enabled = !isRecording,
                shape = RoundedCornerShape(16.dp),
                modifier = Modifier.fillMaxWidth(),
                colors = OutlinedTextFieldDefaults.colors(
                    focusedContainerColor = Surface,
                    unfocusedContainerColor = Surface,
                    disabledContainerColor = Surface.copy(alpha = 0.6f),
                    focusedBorderColor = accent.base.copy(alpha = 0.4f),
                    unfocusedBorderColor = Color.Transparent,
                    disabledBorderColor = Color.Transparent,
                    focusedTextColor = TextPrimary,
                    unfocusedTextColor = TextPrimary,
                    disabledTextColor = TextSecondary,
                ),
            )

            Spacer(Modifier.height(10.dp))

            // M3 Expressive Connected Button Group for Distance Mode (2dp gap, outer 24dp / inner 6dp, active pill!)
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(2.dp),
            ) {
                DistanceSegmentButton(
                    label = "Close Mic",
                    selected = distanceMode == CaptureEngine.DistanceMode.NORMAL,
                    enabled = !isRecording,
                    isLeft = true,
                    accentColor = accent.base,
                    onAccent = accent.onAccent,
                    onClick = { distanceMode = CaptureEngine.DistanceMode.NORMAL },
                    modifier = Modifier.weight(1f),
                )
                DistanceSegmentButton(
                    label = "Far-Field Boost",
                    selected = distanceMode == CaptureEngine.DistanceMode.FAR_FIELD,
                    enabled = !isRecording,
                    isLeft = false,
                    accentColor = accent.base,
                    onAccent = accent.onAccent,
                    onClick = { distanceMode = CaptureEngine.DistanceMode.FAR_FIELD },
                    modifier = Modifier.weight(1f),
                )
            }

            Spacer(Modifier.height(18.dp))

            // Calm tonal Waveform + Hero Timer card (no wireframe borders!)
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(28.dp))
                    .background(Surface)
                    .padding(horizontal = 20.dp, vertical = 22.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
            ) {
                // Status pill
                val (statusText, statusColor) = when {
                    engineError != null -> engineError!! to YouTubeRed
                    isRecording && micSilentWarning -> "No mic input detected" to VocalsAmber
                    sttState == LiveSpeechRecognizer.State.RESTARTING -> "Reconnecting live draft…" to VocalsAmber
                    isPaused -> "Paused" to VocalsAmber
                    isRecording -> "Recording" to YouTubeRed
                    recordedFile != null -> "Saved to library" to DownloadGreen
                    else -> "Ready" to TextSecondary
                }
                Row(
                    modifier = Modifier
                        .clip(RoundedCornerShape(50))
                        .background(statusColor.copy(alpha = 0.14f))
                        .padding(horizontal = 12.dp, vertical = 5.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    Box(
                        Modifier
                            .size(7.dp)
                            .clip(CircleShape)
                            .background(statusColor),
                    )
                    Text(
                        statusText,
                        style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.SemiBold),
                        color = statusColor,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                }

                Spacer(Modifier.height(14.dp))

                // Hero tabular numeral timer
                val h = elapsedSeconds / 3600
                val m = (elapsedSeconds % 3600) / 60
                val s = elapsedSeconds % 60
                Text(
                    text = if (h > 0) "%02d:%02d:%02d".format(h, m, s) else "%02d:%02d".format(m, s),
                    style = MaterialTheme.typography.displaySmall.copy(
                        fontSize = 52.sp,
                        lineHeight = 56.sp,
                        letterSpacing = (-1.2).sp,
                        fontFeatureSettings = "tnum",
                        fontWeight = FontWeight.SemiBold,
                    ),
                    color = if (isRecording && !isPaused) TextPrimary else TextPrimary.copy(alpha = 0.9f),
                )

                Spacer(Modifier.height(18.dp))

                // Real-time 60fps Canvas Audio Waveform
                LiveAmplitudeWaveform(
                    amplitudes = amplitudes,
                    isRecording = isRecording,
                    isPaused = isPaused,
                    isSilent = micSilentWarning,
                    barColor = when {
                        micSilentWarning -> VocalsAmber
                        isRecording && !isPaused -> accent.base
                        else -> TextSecondary.copy(alpha = 0.45f)
                    },
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(74.dp),
                )
            }

            Spacer(Modifier.height(16.dp))

            // Post-recording actions (when finished) OR Live Draft Panel
            if (recordedFile != null && !isRecording) {
                recordedFile?.let { file ->
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(24.dp))
                            .background(Surface)
                            .padding(16.dp),
                        verticalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        Text(
                            file.nameWithoutExtension,
                            style = MaterialTheme.typography.titleMedium,
                            color = TextPrimary,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                        )
                        Row(horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxWidth()) {
                            val txInt = remember { MutableInteractionSource() }
                            Row(
                                modifier = Modifier
                                    .weight(1.2f)
                                    .height(50.dp)
                                    .pressScale(txInt, pressedScale = 0.96f)
                                    .clip(rememberPressMorphShape(txInt, 25.dp, 12.dp))
                                    .background(accent.base)
                                    .clickable(interactionSource = txInt, indication = null) {
                                        onTranscribe(title, file.absolutePath)
                                    },
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.Center,
                            ) {
                                Icon(Icons.Outlined.Description, null, tint = accent.onAccent, modifier = Modifier.size(18.dp))
                                Spacer(Modifier.width(7.dp))
                                Text("Transcribe", style = MaterialTheme.typography.labelLarge, color = accent.onAccent)
                            }

                            val spInt = remember { MutableInteractionSource() }
                            Row(
                                modifier = Modifier
                                    .weight(0.95f)
                                    .height(50.dp)
                                    .pressScale(spInt, pressedScale = 0.96f)
                                    .clip(rememberPressMorphShape(spInt, 25.dp, 12.dp))
                                    .background(SurfaceElevated)
                                    .clickable(interactionSource = spInt, indication = null) {
                                        onSplit(title, file.absolutePath)
                                    },
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.Center,
                            ) {
                                Icon(Icons.Outlined.ContentCut, null, tint = TextPrimary, modifier = Modifier.size(18.dp))
                                Spacer(Modifier.width(6.dp))
                                Text("Split", style = MaterialTheme.typography.labelLarge, color = TextPrimary)
                            }

                            val delInt = remember { MutableInteractionSource() }
                            Box(
                                modifier = Modifier
                                    .size(50.dp)
                                    .pressScale(delInt, pressedScale = 0.92f)
                                    .clip(rememberPressMorphShape(delInt, 25.dp, 12.dp))
                                    .background(YouTubeRed.copy(alpha = 0.14f))
                                    .clickable(interactionSource = delInt, indication = null) {
                                        showDeleteConfirm = true
                                    },
                                contentAlignment = Alignment.Center,
                            ) {
                                Icon(
                                    Icons.Outlined.Delete,
                                    contentDescription = "Delete recording",
                                    tint = YouTubeRed,
                                    modifier = Modifier.size(20.dp),
                                )
                            }
                        }
                    }
                }
                Spacer(Modifier.weight(1f))
            } else if (isRecording || liveSegments.isNotEmpty()) {
                val listState = rememberLazyListState()
                LaunchedEffect(liveSegments.size, livePartial) {
                    if (liveSegments.isNotEmpty() || livePartial.isNotBlank()) {
                        listState.animateScrollToItem(maxOf(0, liveSegments.size - 1))
                    }
                }
                Text(
                    "Live draft · $currentSpeaker" + if (markers.isNotEmpty()) " · ${markers.size} mark${if (markers.size == 1) "" else "s"}" else "",
                    style = MaterialTheme.typography.labelMedium,
                    color = TextSecondary,
                    modifier = Modifier.padding(start = 4.dp, bottom = 6.dp),
                )
                LazyColumn(
                    state = listState,
                    modifier = Modifier
                        .weight(1f)
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(22.dp))
                        .background(Surface)
                        .padding(14.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    itemsIndexed(liveSegments) { _, seg ->
                        Text(
                            "${seg.startMs / 1000}s · ${seg.text}",
                            style = MaterialTheme.typography.bodyMedium.copy(lineHeight = 22.sp),
                            color = TextPrimary,
                        )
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
                                if (sttState == LiveSpeechRecognizer.State.RESTARTING) "Restarting live draft…"
                                else "Listening — spoken words appear here in real time.",
                                style = MaterialTheme.typography.bodySmall,
                                color = TextSecondary,
                            )
                        }
                    }
                }
                Spacer(Modifier.height(12.dp))
            } else {
                Spacer(Modifier.weight(1f))
            }

            // Labeled Marker Strip (visible while recording)
            AnimatedVisibility(
                visible = isRecording,
                enter = fadeIn(AirMotion.effectsFast()) + expandVertically(AirMotion.spatialDefaultStandard()),
                exit = fadeOut(AirMotion.effectsFast()) + shrinkVertically(AirMotion.spatialDefaultStandard()),
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(bottom = 12.dp)
                        .clip(RoundedCornerShape(18.dp))
                        .background(Surface)
                        .padding(horizontal = 4.dp, vertical = 4.dp),
                    horizontalArrangement = Arrangement.SpaceEvenly,
                ) {
                    MarkerDockItem(
                        icon = Icons.Outlined.PersonAdd,
                        label = "Speaker",
                        tint = ShareBlue,
                        modifier = Modifier.weight(1f),
                    ) {
                        speakerCount++
                        currentSpeaker = "വ്യക്തി $speakerCount"
                        stt.setSpeaker(currentSpeaker)
                        addMarkerFn("new_speaker", currentSpeaker)
                    }
                    MarkerDockItem(
                        icon = Icons.Outlined.BookmarkAdd,
                        label = "Key Story",
                        tint = VocalsAmber,
                        modifier = Modifier.weight(1f),
                    ) { addMarkerFn("key_story", "") }
                    MarkerDockItem(
                        icon = Icons.AutoMirrored.Outlined.HelpOutline,
                        label = "Check Name",
                        tint = DownloadGreen,
                        modifier = Modifier.weight(1f),
                    ) { addMarkerFn("check_name", "") }
                }
            }

            // Primary M3 Expressive Morphing Record / Pause / Stop Dock
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(bottom = 18.dp),
                horizontalArrangement = Arrangement.Center,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                if (isRecording) {
                    val pauseInt = remember { MutableInteractionSource() }
                    Box(
                        modifier = Modifier
                            .size(58.dp)
                            .pressScale(pauseInt, pressedScale = 0.92f)
                            .clip(rememberPressMorphShape(pauseInt, 29.dp, 16.dp))
                            .background(SurfaceElevated)
                            .clickable(interactionSource = pauseInt, indication = null) {
                                isPaused = !isPaused
                                engine.value?.setPaused(isPaused)
                            },
                        contentAlignment = Alignment.Center,
                    ) {
                        Icon(
                            if (isPaused) Icons.Outlined.PlayArrow else Icons.Outlined.Pause,
                            contentDescription = if (isPaused) "Resume" else "Pause",
                            tint = TextPrimary,
                            modifier = Modifier.size(28.dp),
                        )
                    }

                    Spacer(Modifier.width(24.dp))

                    val stopInt = remember { MutableInteractionSource() }
                    Box(
                        modifier = Modifier
                            .size(80.dp)
                            .pressScale(stopInt, pressedScale = 0.93f)
                            .clip(rememberPressMorphShape(stopInt, 28.dp, 16.dp))
                            .background(YouTubeRed)
                            .clickable(interactionSource = stopInt, indication = null) { stopRecordingFn() },
                        contentAlignment = Alignment.Center,
                    ) {
                        Icon(Icons.Outlined.Stop, contentDescription = "Stop", tint = Color.White, modifier = Modifier.size(36.dp))
                    }

                    Spacer(Modifier.width(82.dp)) // optical symmetry so Stop stays perfectly centered
                } else {
                    val startInt = remember { MutableInteractionSource() }
                    Row(
                        modifier = Modifier
                            .height(66.dp)
                            .pressScale(startInt, pressedScale = 0.95f)
                            .clip(rememberPressMorphShape(startInt, 33.dp, 18.dp))
                            .background(accent.base)
                            .clickable(interactionSource = startInt, indication = null) {
                                if (!hasMicPermission) {
                                    permissionLauncher.launch(arrayOf(
                                        Manifest.permission.RECORD_AUDIO,
                                        Manifest.permission.READ_PHONE_STATE,
                                    ))
                                } else startRecordingFn()
                            }
                            .padding(horizontal = 32.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.Center,
                    ) {
                        Icon(Icons.Outlined.Mic, contentDescription = "Start recording", tint = accent.onAccent, modifier = Modifier.size(26.dp))
                        Spacer(Modifier.width(10.dp))
                        Text(
                            if (recordedFile != null) "Record Again" else "Start Recording",
                            style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.SemiBold, fontSize = 16.sp),
                            color = accent.onAccent,
                        )
                    }
                }
            }
        }

        if (showDeleteConfirm && recordedFile != null) {
            val fileToDelete = recordedFile!!
            AlertDialog(
                onDismissRequest = { showDeleteConfirm = false },
                title = { Text("Delete this recording?") },
                text = { Text("Permanently remove \"${fileToDelete.nameWithoutExtension}\" from this device.") },
                confirmButton = {
                    TextButton(onClick = {
                        showDeleteConfirm = false
                        val sid = sessionId
                        val path = fileToDelete.absolutePath
                        scope.launch(Dispatchers.IO) {
                            runCatching { WorkManager.getInstance(context).cancelAllWorkByTag(sid) }
                            RecordingsRepository.deleteFile(context, path, deleteTranscriptTwins = false)
                            if (sid.isNotBlank()) runCatching { db.markerDao().deleteForSession(sid) }
                        }
                        recordedFile = null
                        sessionId = ""
                        elapsedSeconds = 0L
                        liveSegments = emptyList()
                        markers = emptyList()
                        livePartial = ""
                        micSilentWarning = false
                        engineError = null
                        amplitudes.clear()
                        repeat(WAVE_BARS) { amplitudes.add(0.06f) }
                        title = "Interview_" + SimpleDateFormat("dd_MMM_HHmm", Locale.US).format(Date())
                        Toast.makeText(context, "Recording deleted", Toast.LENGTH_SHORT).show()
                    }) { Text("Delete", color = YouTubeRed) }
                },
                dismissButton = {
                    TextButton(onClick = { showDeleteConfirm = false }) { Text("Cancel") }
                },
            )
        }
    }
}

@Composable
private fun DistanceSegmentButton(
    label: String,
    selected: Boolean,
    enabled: Boolean,
    isLeft: Boolean,
    accentColor: Color,
    onAccent: Color,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val shape = when {
        selected -> RoundedCornerShape(24.dp)
        isLeft -> RoundedCornerShape(topStart = 20.dp, bottomStart = 20.dp, topEnd = 6.dp, bottomEnd = 6.dp)
        else -> RoundedCornerShape(topStart = 6.dp, bottomStart = 6.dp, topEnd = 20.dp, bottomEnd = 20.dp)
    }
    val interactionSource = remember { MutableInteractionSource() }
    Box(
        modifier = modifier
            .height(44.dp)
            .pressScale(interactionSource, pressedScale = 0.96f)
            .clip(shape)
            .background(if (selected) accentColor.copy(alpha = 0.18f) else Surface)
            .clickable(interactionSource = interactionSource, indication = null, enabled = enabled, onClick = onClick),
        contentAlignment = Alignment.Center,
    ) {
        Text(
            text = label,
            style = MaterialTheme.typography.labelLarge.copy(fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Medium),
            color = if (selected) accentColor else TextSecondary,
            maxLines = 1,
        )
    }
}

@Composable
private fun MarkerDockItem(
    icon: ImageVector,
    label: String,
    tint: Color,
    modifier: Modifier = Modifier,
    onClick: () -> Unit,
) {
    val intSrc = remember { MutableInteractionSource() }
    Column(
        modifier = modifier
            .pressScale(intSrc, pressedScale = 0.92f)
            .clip(RoundedCornerShape(14.dp))
            .clickable(interactionSource = intSrc, indication = null, onClick = onClick)
            .padding(vertical = 8.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(3.dp),
    ) {
        Icon(icon, label, tint = tint, modifier = Modifier.size(19.dp))
        Text(label, style = MaterialTheme.typography.labelSmall.copy(fontSize = 10.5.sp), color = TextPrimary, maxLines = 1)
    }
}

@Composable
private fun LiveAmplitudeWaveform(
    amplitudes: List<Float>,
    isRecording: Boolean,
    isPaused: Boolean,
    isSilent: Boolean,
    barColor: Color,
    modifier: Modifier = Modifier,
) {
    val infinite = rememberInfiniteTransition(label = "wave_idle")
    val phase by infinite.animateFloat(
        initialValue = 0f,
        targetValue = (2 * PI).toFloat(),
        animationSpec = infiniteRepeatable(tween(2400, easing = LinearEasing), RepeatMode.Restart),
        label = "wave_phase",
    )
    Canvas(modifier = modifier) {
        val count = amplitudes.size.coerceAtLeast(WAVE_BARS)
        val gap = 4.dp.toPx()
        val barWidth = ((size.width - gap * (count - 1)) / count).coerceAtLeast(2.dp.toPx())
        val cy = size.height / 2f
        val maxH = size.height * 0.88f
        for (i in 0 until count) {
            val frac = i.toFloat() / (count - 1).coerceAtLeast(1)
            val edgeFade = sin(PI * frac).toFloat().coerceIn(0.22f, 1f)
            val amp = if (isRecording && !isPaused) {
                amplitudes.getOrElse(i) { 0.06f }
            } else if (isPaused) {
                amplitudes.getOrElse(i) { 0.06f } * 0.65f
            } else {
                // Subtle calm breathing idle wave
                0.08f + 0.09f * (0.5f + 0.5f * sin(phase + i * 0.42f))
            }
            val h = (amp * maxH * edgeFade).coerceAtLeast(5.dp.toPx())
            val x = i * (barWidth + gap)
            drawRoundRect(
                color = barColor.copy(alpha = (if (isSilent) 0.5f else 0.9f) * edgeFade.coerceAtLeast(0.35f)),
                topLeft = Offset(x, cy - h / 2f),
                size = Size(barWidth, h),
                cornerRadius = CornerRadius(barWidth / 2f, barWidth / 2f),
            )
        }
    }
}
