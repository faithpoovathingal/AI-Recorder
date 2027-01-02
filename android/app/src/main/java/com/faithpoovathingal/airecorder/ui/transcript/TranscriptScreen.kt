package com.faithpoovathingal.airecorder.ui.transcript

import android.Manifest
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.media.MediaPlayer
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.widget.Toast
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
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
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.AccessTime
import androidx.compose.material.icons.outlined.AutoAwesome
import androidx.compose.material.icons.outlined.CheckCircle
import androidx.compose.material.icons.automirrored.outlined.ArrowBack
import androidx.compose.material.icons.automirrored.outlined.ArrowForward
import androidx.compose.material.icons.automirrored.outlined.MergeType
import androidx.compose.material.icons.automirrored.outlined.Undo
import androidx.compose.material.icons.outlined.Computer
import androidx.compose.material.icons.outlined.ContentCopy
import androidx.compose.material.icons.outlined.Description
import androidx.compose.material.icons.outlined.Delete
import androidx.compose.material.icons.outlined.Edit
import androidx.compose.material.icons.outlined.ErrorOutline
import androidx.compose.material.icons.outlined.MergeType
import androidx.compose.material.icons.outlined.Mic
import androidx.compose.material.icons.outlined.MoreHoriz
import androidx.compose.material.icons.outlined.MoreVert
import androidx.compose.material.icons.outlined.Pause
import androidx.compose.material.icons.outlined.PictureAsPdf
import androidx.compose.material.icons.outlined.PlayArrow
import androidx.compose.material.icons.outlined.Refresh
import androidx.compose.material.icons.outlined.Share
import androidx.compose.material.icons.outlined.Stop
import androidx.compose.material.icons.outlined.Translate
import androidx.compose.material.icons.outlined.Undo
import androidx.compose.material.icons.outlined.Visibility
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Checkbox
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextRange
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.OffsetMapping
import androidx.compose.ui.text.input.TextFieldValue
import androidx.compose.ui.text.input.TransformedText
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import com.faithpoovathingal.airecorder.data.asr.TinyAsrEngine
import androidx.compose.foundation.BorderStroke
import androidx.compose.material3.OutlinedButton
import com.faithpoovathingal.airecorder.data.audio.AIRecorderStorage
import com.faithpoovathingal.airecorder.data.audio.RecordingsRepository
import com.faithpoovathingal.airecorder.data.audio.VoiceQualityAnalyzer
import com.faithpoovathingal.airecorder.data.docx.DocxWriter
import com.faithpoovathingal.airecorder.data.gemini.GeminiTranscriber
import com.faithpoovathingal.airecorder.data.cloudsync.CloudSyncManager
import com.faithpoovathingal.airecorder.data.pcsync.PCSyncSender
import com.faithpoovathingal.airecorder.data.settings.SettingsStore
import com.faithpoovathingal.airecorder.data.gemini.QuotaExceededException
import com.faithpoovathingal.airecorder.data.pdf.PdfDocumentExporter
import com.faithpoovathingal.airecorder.data.stt.LiveSpeechRecognizer
import com.faithpoovathingal.airecorder.data.stt.ManglishTransliterator
import com.faithpoovathingal.airecorder.ui.components.AppHeader
import com.faithpoovathingal.airecorder.ui.components.DeveloperFooter
import com.faithpoovathingal.airecorder.ui.components.PrimaryButton
import com.faithpoovathingal.airecorder.ui.theme.Background
import com.faithpoovathingal.airecorder.ui.theme.DownloadGreen
import com.faithpoovathingal.airecorder.ui.theme.LocalAccent
import com.faithpoovathingal.airecorder.ui.theme.Outline
import com.faithpoovathingal.airecorder.ui.theme.groupedItemShape
import com.faithpoovathingal.airecorder.ui.theme.pressScale
import com.faithpoovathingal.airecorder.ui.theme.rememberPressMorphShape
import com.faithpoovathingal.airecorder.ui.theme.ShareBlue
import com.faithpoovathingal.airecorder.ui.theme.Surface
import com.faithpoovathingal.airecorder.ui.theme.SurfaceElevated
import com.faithpoovathingal.airecorder.ui.theme.TextPrimary
import com.faithpoovathingal.airecorder.ui.theme.TextSecondary
import com.faithpoovathingal.airecorder.ui.theme.VocalsAmber
import com.faithpoovathingal.airecorder.ui.theme.YouTubeRed
import java.io.File
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

sealed interface TranscriptState {
    data class Loading(val message: String, val partialText: String? = null) : TranscriptState
    data class ChooseMode(val report: VoiceQualityAnalyzer.Report?) : TranscriptState
    data class QuotaLimit(val secondsLeft: Long, val details: String) : TranscriptState
    data class Success(val transcript: String, val docxFile: File, val pdfFile: File) : TranscriptState
    data class Error(val message: String) : TranscriptState
}

@Composable
fun TranscriptScreen(
    title: String,
    sourcePath: String,
    onBack: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val context = LocalContext.current
    val accent = LocalAccent.current
    val scope = rememberCoroutineScope()
    val clipboard = LocalClipboardManager.current

    var state by remember { mutableStateOf<TranscriptState>(TranscriptState.Loading("Initializing audio upload...")) }
    var editorValue by remember { mutableStateOf(TextFieldValue("")) }
    var currentDocx by remember { mutableStateOf<File?>(null) }
    var currentPdf by remember { mutableStateOf<File?>(null) }
    var currentTxt by remember { mutableStateOf<File?>(null) }
    var retryTrigger by remember { mutableIntStateOf(0) }
    var selectedMode by remember { mutableStateOf<VoiceQualityAnalyzer.Recommendation?>(null) }
    var saveStatus by remember { mutableStateOf("") }
    var hasPendingEdit by remember { mutableStateOf(false) }

    // Manglish / Phonetic keyboard & Mic editor state (ON by default for transliteration languages)
    val appLanguage by remember { SettingsStore(context).appLanguage }
        .collectAsState(initial = com.faithpoovathingal.airecorder.data.settings.AppLanguage.MALAYALAM)
    val activeItc = appLanguage.inputToolsCode
    val activeKbLabel = appLanguage.keyboardLabel ?: "Translit"
    var manglishOn by remember { mutableStateOf(true) }
    var manglishWord by remember { mutableStateOf("") }
    var manglishWordRange by remember { mutableStateOf<IntRange?>(null) }
    var manglishSuggestions by remember { mutableStateOf<List<String>>(emptyList()) }
    var manglishSuggestionsForWord by remember { mutableStateOf("") }

    var micListening by remember { mutableStateOf(false) }
    var micPartial by remember { mutableStateOf("") }
    var undoRewriteText by remember { mutableStateOf<String?>(null) }
    var aiRewriting by remember { mutableStateOf(false) }
    var rewritingRange by remember { mutableStateOf<IntRange?>(null) }
    var showMoreMenu by remember { mutableStateOf(false) }
    var showMergeDialog by remember { mutableStateOf(false) }
    var showShareDialog by remember { mutableStateOf(false) }
    var showLinkAudioDialog by remember { mutableStateOf(false) }
    var showFullRewriteConfirm by remember { mutableStateOf(false) }
    var showRevertOriginalConfirm by remember { mutableStateOf(false) }
    var showRenameDialog by remember { mutableStateOf(false) }
    var renameDraft by remember { mutableStateOf(title) }
    var showDeleteConfirm by remember { mutableStateOf(false) }
    var displayTitle by remember(title) { mutableStateOf(title) }

    // Preview vs Editor mode + Audio Player state
    var previewMode by remember { mutableStateOf(true) }
    var linkedAudioFile by remember { mutableStateOf<File?>(null) }
    var mediaPlayer by remember { mutableStateOf<MediaPlayer?>(null) }
    var isPlaying by remember { mutableStateOf(false) }
    var audioPosMs by remember { mutableLongStateOf(0L) }
    var audioDurationMs by remember { mutableLongStateOf(0L) }
    var playbackSpeed by remember { mutableFloatStateOf(1f) }

    val cleanTitle = remember(title) { AIRecorderStorage.sanitize(title).ifBlank { "Transcript" } }
    val docsDir = remember {
        File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOCUMENTS), "${AIRecorderStorage.transcripts}").apply { mkdirs() }
    }
    val origBackupFile = remember(cleanTitle) {
        val dir = File(docsDir, ".originals").apply { mkdirs() }
        File(dir, "$cleanTitle.txt")
    }
    LaunchedEffect(state, origBackupFile) {
        val s = state
        if (s is TranscriptState.Success && s.transcript.isNotBlank() && !origBackupFile.exists()) {
            runCatching { origBackupFile.writeText(s.transcript) }
        }
    }
    val audioLinkPrefs = remember { context.getSharedPreferences("transcript_audio_links", Context.MODE_PRIVATE) }

    // Resolve local, user-linked, or cloud-synced audio file for this transcript
    LaunchedEffect(sourcePath, cleanTitle) {
        val savedPath = audioLinkPrefs.getString(cleanTitle, null)
        val savedFile = savedPath?.let { File(it) }?.takeIf { it.exists() && it.length() > 0L }
        if (savedFile != null) {
            linkedAudioFile = savedFile
            return@LaunchedEffect
        }
        val srcFile = runCatching { File(sourcePath) }.getOrNull()
        val isLocalAudio = srcFile != null && srcFile.exists() &&
            !srcFile.extension.equals("txt", ignoreCase = true)
        if (isLocalAudio) {
            linkedAudioFile = srcFile
            return@LaunchedEffect
        }
        val cloudOrDocs = CloudSyncManager.findOrPullAudio(context, cleanTitle)
        if (cloudOrDocs != null) {
            linkedAudioFile = cloudOrDocs
            return@LaunchedEffect
        }
        val scanned = withContext(Dispatchers.IO) {
            RecordingsRepository.scanAllRecordings(context)
                .firstOrNull { AIRecorderStorage.sanitize(it.title).equals(cleanTitle, ignoreCase = true) }
                ?.let { File(it.filePath) }
                ?.takeIf { it.exists() }
        }
        linkedAudioFile = scanned
    }

    // Prepare/release MediaPlayer when linkedAudioFile changes
    DisposableEffect(linkedAudioFile) {
        val file = linkedAudioFile
        var mp: MediaPlayer? = null
        if (file != null && file.exists()) {
            runCatching {
                mp = MediaPlayer().apply {
                    setDataSource(file.absolutePath)
                    prepare()
                    setOnCompletionListener {
                        isPlaying = false
                        audioPosMs = 0L
                        runCatching { seekTo(0) }
                    }
                }
                audioDurationMs = mp?.duration?.toLong()?.coerceAtLeast(0L) ?: 0L
                mediaPlayer = mp
            }
        } else {
            mediaPlayer = null
            audioDurationMs = 0L
        }
        onDispose {
            isPlaying = false
            runCatching { mp?.stop() }
            runCatching { mp?.release() }
            if (mediaPlayer === mp) mediaPlayer = null
        }
    }

    // Poll playback position while playing for real-time segment highlighting
    LaunchedEffect(isPlaying, mediaPlayer) {
        while (isPlaying) {
            mediaPlayer?.let { mp ->
                runCatching { audioPosMs = mp.currentPosition.toLong() }
            }
            delay(150)
        }
    }

    // Live Malayalam mic recognizer for dictation at cursor
    val speechRecognizer = remember {
        LiveSpeechRecognizer(
            context = context,
            scope = scope,
            onSegment = { seg ->
                if (seg.isFinal && seg.text.isNotBlank()) {
                    val cur = editorValue
                    val start = cur.selection.start.coerceIn(0, cur.text.length)
                    val end = cur.selection.end.coerceIn(start, cur.text.length)
                    val prefixNeedsSpace = start > 0 && !cur.text[start - 1].isWhitespace()
                    val insertion = (if (prefixNeedsSpace) " " else "") + seg.text.trim() + " "
                    val nextText = cur.text.replaceRange(start, end, insertion)
                    val nextCursor = start + insertion.length
                    editorValue = TextFieldValue(nextText, TextRange(nextCursor))
                    hasPendingEdit = true
                    micPartial = ""
                }
            },
            onPartial = { partial -> micPartial = partial },
            onStateChange = { st ->
                micListening = st == LiveSpeechRecognizer.State.LISTENING || st == LiveSpeechRecognizer.State.RESTARTING
            },
            onError = { errMsg ->
                micListening = false
                micPartial = ""
                Toast.makeText(context, errMsg, Toast.LENGTH_LONG).show()
            },
            languageProvider = { appLanguage.speechLocale },
        )
    }
    DisposableEffect(Unit) {
        onDispose { speechRecognizer.stop() }
    }

    val micPermissionLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { granted ->
        if (granted) {
            speechRecognizer.start()
        } else {
            Toast.makeText(context, "Microphone permission is needed for voice typing", Toast.LENGTH_SHORT).show()
        }
    }

    // Debounced auto-save to TXT, DOCX, PDF + Cloud Sync
    LaunchedEffect(editorValue.text, hasPendingEdit) {
        if (!hasPendingEdit) return@LaunchedEffect
        saveStatus = "Saving..."
        delay(800)
        val txt = currentTxt ?: File(docsDir, "$cleanTitle.txt")
        val docx = currentDocx ?: File(docsDir, "$cleanTitle.docx")
        val pdf = currentPdf ?: File(docsDir, "$cleanTitle.pdf")
        withContext(Dispatchers.IO) {
            txt.writeText(editorValue.text)
            DocxWriter.write(editorValue.text, docx, title)
            PdfDocumentExporter.exportToPdf(cleanTitle, "", editorValue.text, pdf)
        }
        saveStatus = "Saved"
        hasPendingEdit = false
        launch {
            CloudSyncManager.autoUploadTranscript(context, txt, cleanTitle)
        }
    }

    // Fetch phonetic transliteration suggestions for selected language
    LaunchedEffect(manglishOn, manglishWord, activeItc) {
        val itc = activeItc
        if (!manglishOn || itc.isNullOrBlank() || manglishWord.isBlank()) {
            manglishSuggestions = emptyList()
            manglishSuggestionsForWord = ""
            return@LaunchedEffect
        }
        val query = manglishWord
        val cached = ManglishTransliterator.getCached(query, itc)
        if (cached != null) {
            manglishSuggestions = cached
            manglishSuggestionsForWord = query.lowercase()
            return@LaunchedEffect
        }
        delay(40)
        val fetched = ManglishTransliterator.suggest(query, itc)
        if (manglishWord.equals(query, ignoreCase = true)) {
            manglishSuggestions = fetched
            manglishSuggestionsForWord = if (fetched.isNotEmpty()) query.lowercase() else ""
        }
    }

    LaunchedEffect(sourcePath, retryTrigger, selectedMode) {
        val docxFile = File(docsDir, "$cleanTitle.docx")
        val pdfFile = File(docsDir, "$cleanTitle.pdf")
        val txtFile = File(docsDir, "$cleanTitle.txt")
        val segFile = File(docsDir, "${cleanTitle}_segments.json")

        // If opening an existing transcript (not manual retry), load from disk instantly!
        if (retryTrigger == 0 && selectedMode == null && txtFile.exists()) {
            val cachedText = runCatching { txtFile.readText() }.getOrDefault("")
            if (cachedText.isNotBlank()) {
                withContext(Dispatchers.IO) {
                    if (!docxFile.exists()) DocxWriter.write(cachedText, docxFile, title)
                    if (!pdfFile.exists()) PdfDocumentExporter.exportToPdf(cleanTitle, "", cachedText, pdfFile)
                }
                editorValue = TextFieldValue(cachedText)
                currentTxt = txtFile
                currentDocx = docxFile
                currentPdf = pdfFile
                state = TranscriptState.Success(cachedText, docxFile, pdfFile)
                return@LaunchedEffect
            }
        }

        // First analyze voice clarity & distance (near vs far) and suggest Offline (TinyASR) vs Online (Gemini)
        if (selectedMode == null) {
            state = TranscriptState.Loading("Analyzing voice clarity & mic distance...")
            val isYt = sourcePath.contains("extraction", ignoreCase = true) || sourcePath.contains("youtube", ignoreCase = true)
            val report = withContext(Dispatchers.IO) {
                VoiceQualityAnalyzer.analyze(context, sourcePath, isYouTube = isYt)
            }
            state = TranscriptState.ChooseMode(report)
            return@LaunchedEffect
        }

        val mode = selectedMode!!
        state = TranscriptState.Loading(
            if (mode == VoiceQualityAnalyzer.Recommendation.OFFLINE) "Preparing offline TinyASR..."
            else "Preparing audio file..."
        )
        withContext(Dispatchers.IO) {
            val res: Result<String> = if (mode == VoiceQualityAnalyzer.Recommendation.OFFLINE) {
                TinyAsrEngine.transcribe(
                    context = context,
                    source = sourcePath,
                    language = appLanguage,
                    contextTitle = cleanTitle,
                    onProgress = { msg -> state = TranscriptState.Loading(msg) },
                ).map { out ->
                    if (out.segmentsJson.isNotBlank() && out.segmentsJson != "[]") {
                        runCatching { segFile.writeText(out.segmentsJson) }
                    }
                    out.text
                }
            } else {
                val apiKeys = runCatching { SettingsStore(context).geminiApiKeys.first() }
                    .getOrDefault(listOf(GeminiTranscriber.DEFAULT_API_KEY))
                GeminiTranscriber.transcribe(
                    context = context,
                    source = sourcePath,
                    apiKeys = apiKeys,
                    language = appLanguage,
                    onProgress = { msg, partial ->
                        state = TranscriptState.Loading(msg, partial)
                    },
                )
            }

            res.fold(
                onSuccess = { transcriptText ->
                    DocxWriter.write(transcriptText, docxFile, title)
                    PdfDocumentExporter.exportToPdf(cleanTitle, "", transcriptText, pdfFile)
                    txtFile.writeText(transcriptText)

                    // Copy YouTube/external audio into permanent Documents/AI Recorder/Recordings/ so it never expires
                    val audioDir = File(
                        Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOCUMENTS),
                        AIRecorderStorage.recordings,
                    ).apply { mkdirs() }
                    val srcAudio = runCatching { File(sourcePath) }.getOrNull()
                    val permanentAudio = if (srcAudio != null && srcAudio.exists() && !srcAudio.extension.equals("txt", ignoreCase = true)) {
                        val ext = srcAudio.extension.lowercase().ifBlank { "m4a" }
                        val dest = File(audioDir, "$cleanTitle.$ext")
                        if (srcAudio.absolutePath != dest.absolutePath && (!dest.exists() || dest.length() != srcAudio.length())) {
                            runCatching { srcAudio.copyTo(dest, overwrite = true) }
                        }
                        if (dest.exists()) dest else srcAudio
                    } else null

                    // Google Photos-style: auto-push the finished transcript & audio to Oracle cloud
                    launch {
                        CloudSyncManager.autoUploadTranscript(context, txtFile, cleanTitle)
                        if (permanentAudio != null && permanentAudio.exists()) {
                            val store = SettingsStore(context)
                            if (store.cloudSyncEnabled.first()) {
                                CloudSyncManager.upload(
                                    context = context,
                                    file = permanentAudio,
                                    title = cleanTitle,
                                    kind = permanentAudio.extension.lowercase().ifBlank { "m4a" },
                                    origin = "phone",
                                )
                            }
                        }
                    }

                    if (permanentAudio != null) linkedAudioFile = permanentAudio
                    editorValue = TextFieldValue(transcriptText)
                    currentTxt = txtFile
                    currentDocx = docxFile
                    currentPdf = pdfFile
                    state = TranscriptState.Success(transcriptText, docxFile, pdfFile)
                },
                onFailure = { err ->
                    if (err is QuotaExceededException) {
                        state = TranscriptState.QuotaLimit(err.retryAfterSeconds, err.detailedMessage)
                    } else {
                        state = TranscriptState.Error(err.message ?: "Transcription failed")
                    }
                },
            )
        }
    }

    Box(modifier.fillMaxSize().background(MaterialTheme.colorScheme.background)) {
        Column(
            Modifier
                .fillMaxSize()
                .windowInsetsPadding(WindowInsets.systemBars)
                .padding(horizontal = 18.dp),
        ) {
            // Single compact editorial header (replaces 3 stacked headers & reclaims ~100dp of reading space)
            val wordCount = remember(editorValue.text) {
                editorValue.text.trim().split(Regex("\\s+")).count { it.isNotBlank() }
            }
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(top = 6.dp, bottom = 10.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                IconButton(onClick = onBack, modifier = Modifier.size(38.dp)) {
                    Icon(
                        Icons.AutoMirrored.Outlined.ArrowBack,
                        contentDescription = "Back",
                        tint = TextPrimary,
                    )
                }
                Spacer(Modifier.width(4.dp))
                Column(
                    modifier = Modifier
                        .weight(1f)
                        .clip(RoundedCornerShape(10.dp))
                        .clickable(enabled = state is TranscriptState.Success) {
                            renameDraft = displayTitle
                            showRenameDialog = true
                        }
                        .padding(horizontal = 6.dp, vertical = 2.dp),
                ) {
                    Text(
                        text = displayTitle,
                        style = MaterialTheme.typography.titleMedium.copy(fontSize = 16.sp, fontWeight = FontWeight.SemiBold),
                        color = TextPrimary,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                    val metaParts = buildList {
                        add(appLanguage.name.substringBefore(" ("))
                        if (state is TranscriptState.Success && wordCount > 0) add("$wordCount words")
                        if (saveStatus.isNotBlank()) add(saveStatus)
                    }
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text(
                            text = metaParts.joinToString(" · "),
                            style = MaterialTheme.typography.labelSmall,
                            color = if (saveStatus == "Saved") com.faithpoovathingal.airecorder.ui.theme.DownloadGreen else TextSecondary,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                        )
                    }
                }
                if (aiRewriting) {
                    Spacer(Modifier.width(8.dp))
                    CircularProgressIndicator(
                        modifier = Modifier.size(16.dp),
                        strokeWidth = 2.dp,
                        color = Color(0xFFEC4899),
                    )
                }
            }

            when (val s = state) {
                is TranscriptState.ChooseMode -> {
                    val qa = s.report
                    val rec = qa?.recommended ?: VoiceQualityAnalyzer.Recommendation.ONLINE
                    val isRecOffline = rec == VoiceQualityAnalyzer.Recommendation.OFFLINE
                    val badgeColor = if (isRecOffline) DownloadGreen else accent.base
                    Column(
                        modifier = Modifier
                            .weight(1f)
                            .fillMaxWidth()
                            .verticalScroll(rememberScrollState()),
                        verticalArrangement = Arrangement.spacedBy(14.dp),
                    ) {
                        Column(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(18.dp))
                                .background(badgeColor.copy(alpha = 0.09f))
                                .border(1.dp, badgeColor.copy(alpha = 0.42f), RoundedCornerShape(18.dp))
                                .padding(18.dp),
                            verticalArrangement = Arrangement.spacedBy(8.dp),
                        ) {
                            Text(
                                text = if (isRecOffline) "✓ Offline Recommended (TinyASR)" else "✦ Online Recommended (Gemini)",
                                style = MaterialTheme.typography.titleMedium,
                                color = badgeColor,
                                fontWeight = FontWeight.SemiBold,
                            )
                            if (qa != null) {
                                Text(
                                    text = "${qa.distance.label} · Clarity ${qa.clarityScore}/100 · SNR ${qa.snrDb.toInt()} dB",
                                    style = MaterialTheme.typography.labelLarge,
                                    color = TextPrimary,
                                )
                                Text(
                                    text = qa.reason,
                                    style = MaterialTheme.typography.bodyMedium,
                                    color = TextSecondary,
                                )
                            } else {
                                Text(
                                    text = "Choose how to transcribe this audio. Online Gemini handles noisy or multi-speaker interviews best; Offline TinyASR is fast, free & private.",
                                    style = MaterialTheme.typography.bodyMedium,
                                    color = TextSecondary,
                                )
                            }
                        }

                        // Offline (TinyASR) button
                        if (isRecOffline) {
                            PrimaryButton(
                                text = "Offline · TinyASR (Recommended)",
                                onClick = { selectedMode = VoiceQualityAnalyzer.Recommendation.OFFLINE },
                            )
                        } else {
                            OutlinedButton(
                                onClick = { selectedMode = VoiceQualityAnalyzer.Recommendation.OFFLINE },
                                shape = RoundedCornerShape(14.dp),
                                border = BorderStroke(1.dp, Outline),
                                modifier = Modifier.fillMaxWidth().height(52.dp),
                            ) {
                                Text("Offline · TinyASR (~37 MB pack, free)", color = TextPrimary)
                            }
                        }

                        // Online (Gemini) button
                        if (!isRecOffline) {
                            PrimaryButton(
                                text = "Online · Gemini AI (Recommended)",
                                onClick = { selectedMode = VoiceQualityAnalyzer.Recommendation.ONLINE },
                            )
                        } else {
                            OutlinedButton(
                                onClick = { selectedMode = VoiceQualityAnalyzer.Recommendation.ONLINE },
                                shape = RoundedCornerShape(14.dp),
                                border = BorderStroke(1.dp, Outline),
                                modifier = Modifier.fillMaxWidth().height(52.dp),
                            ) {
                                Text("Online · Gemini AI (Speaker labels & best names)", color = TextPrimary)
                            }
                        }

                        Text(
                            text = "Tip: TinyASR downloads only once for your selected language (~37 MB) and runs completely offline at high speed with word-level timestamps.",
                            style = MaterialTheme.typography.bodySmall,
                            color = TextSecondary,
                        )
                    }
                }

                is TranscriptState.Loading -> {
                    Column(
                        modifier = Modifier
                            .weight(1f)
                            .fillMaxWidth(),
                        horizontalAlignment = Alignment.CenterHorizontally,
                    ) {
                        if (!s.partialText.isNullOrBlank()) {
                            // Live Streaming Transcript Box
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clip(RoundedCornerShape(12.dp))
                                    .background(Surface)
                                    .border(1.dp, accent.base.copy(alpha = 0.4f), RoundedCornerShape(12.dp))
                                    .padding(14.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.SpaceBetween,
                            ) {
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    CircularProgressIndicator(color = accent.base, strokeWidth = 2.dp, modifier = Modifier.size(18.dp))
                                    Spacer(Modifier.width(10.dp))
                                    Text(s.message, style = MaterialTheme.typography.titleSmall, color = TextPrimary)
                                }
                            }

                            Spacer(Modifier.height(12.dp))

                            // Streaming Text View
                            val streamScroll = rememberScrollState()
                            LaunchedEffect(s.partialText.length) {
                                streamScroll.animateScrollTo(streamScroll.maxValue)
                            }
                            Box(
                                modifier = Modifier
                                    .weight(1f)
                                    .fillMaxWidth()
                                    .clip(RoundedCornerShape(16.dp))
                                    .background(Surface)
                                    .border(1.dp, Outline, RoundedCornerShape(16.dp))
                                    .padding(16.dp)
                                    .verticalScroll(streamScroll),
                            ) {
                                Text(
                                    s.partialText,
                                    style = MaterialTheme.typography.bodyMedium.copy(color = TextPrimary, lineHeight = 24.sp),
                                )
                            }
                        } else {
                            // Uploading & Initialization Spinner
                            Column(
                                modifier = Modifier.weight(1f),
                                horizontalAlignment = Alignment.CenterHorizontally,
                                verticalArrangement = Arrangement.Center,
                            ) {
                                CircularProgressIndicator(color = accent.base, modifier = Modifier.size(52.dp))
                                Spacer(Modifier.height(24.dp))
                                Text(
                                    s.message,
                                    style = MaterialTheme.typography.titleMedium,
                                    color = TextPrimary,
                                    fontWeight = FontWeight.SemiBold,
                                )
                                Spacer(Modifier.height(8.dp))
                                Text(
                                    "Google Gemini is processing the audio verbatim. Live text will appear shortly.",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = TextSecondary,
                                    modifier = Modifier.padding(horizontal = 24.dp),
                                )
                            }
                        }
                    }
                }

                is TranscriptState.QuotaLimit -> {
                    var countdown by remember(s.secondsLeft) { mutableLongStateOf(s.secondsLeft) }
                    LaunchedEffect(countdown) {
                        if (countdown > 0) {
                            delay(1000)
                            countdown--
                        } else {
                            retryTrigger++
                        }
                    }

                    Column(
                        modifier = Modifier
                            .weight(1f)
                            .fillMaxWidth(),
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.Center,
                    ) {
                        Icon(Icons.Outlined.AccessTime, null, tint = VocalsAmber, modifier = Modifier.size(56.dp))
                        Spacer(Modifier.height(18.dp))
                        Text(
                            "Gemini API Quota Limit Reached",
                            style = MaterialTheme.typography.titleLarge,
                            color = TextPrimary,
                            fontWeight = FontWeight.Bold,
                        )
                        Spacer(Modifier.height(10.dp))
                        Text(
                            "Google AI Studio has a per-minute quota limit. The request will automatically resume when the countdown hits zero.",
                            style = MaterialTheme.typography.bodyMedium,
                            color = TextSecondary,
                            modifier = Modifier.padding(horizontal = 24.dp),
                        )
                        Spacer(Modifier.height(24.dp))

                        // Countdown Timer Badge
                        val m = countdown / 60
                        val sec = countdown % 60
                        val timerStr = "%02d:%02d".format(m, sec)

                        Row(
                            modifier = Modifier
                                .clip(RoundedCornerShape(50))
                                .background(VocalsAmber.copy(alpha = 0.16f))
                                .border(1.dp, VocalsAmber, RoundedCornerShape(50))
                                .padding(horizontal = 20.dp, vertical = 10.dp),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Text("Auto-Resets in: ", style = MaterialTheme.typography.titleMedium, color = TextPrimary)
                            Text(timerStr, style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold, color = VocalsAmber)
                        }

                        Spacer(Modifier.height(28.dp))

                        PrimaryButton(
                            text = "Retry Now",
                            onClick = { retryTrigger++ },
                        )
                    }
                }

                is TranscriptState.Error -> {
                    Column(
                        modifier = Modifier
                            .weight(1f)
                            .fillMaxWidth(),
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.Center,
                    ) {
                        Icon(Icons.Outlined.ErrorOutline, null, tint = YouTubeRed, modifier = Modifier.size(54.dp))
                        Spacer(Modifier.height(16.dp))
                        Text("Transcription Failed", style = MaterialTheme.typography.titleLarge, color = TextPrimary)
                        Spacer(Modifier.height(8.dp))
                        Text(s.message, style = MaterialTheme.typography.bodyMedium, color = TextSecondary, modifier = Modifier.padding(horizontal = 20.dp))
                        Spacer(Modifier.height(24.dp))
                        PrimaryButton(text = "Try Again", onClick = {
                            retryTrigger++
                        })
                    }
                }

                is TranscriptState.Success -> {
                    val shimmerTransition = rememberInfiniteTransition(label = "ai_shimmer")
                    val shimmerShift by shimmerTransition.animateFloat(
                        initialValue = 0f,
                        targetValue = 900f,
                        animationSpec = infiniteRepeatable(
                            animation = tween(durationMillis = 1250, easing = LinearEasing),
                            repeatMode = RepeatMode.Restart,
                        ),
                        label = "shimmer_shift",
                    )
                    val shimmerTransformation = remember(aiRewriting, rewritingRange, shimmerShift) {
                        val range = rewritingRange
                        if (!aiRewriting || range == null || range.first >= range.last) {
                            VisualTransformation.None
                        } else {
                            val brush = Brush.linearGradient(
                                colors = listOf(
                                    Color(0xFF7C5CFC),
                                    Color(0xFFEC4899),
                                    Color(0xFF38BDF8),
                                    Color(0xFF7C5CFC),
                                ),
                                start = Offset(shimmerShift, 0f),
                                end = Offset(shimmerShift + 450f, 120f),
                            )
                            VisualTransformation { text ->
                                val s = range.first.coerceIn(0, text.length)
                                val e = range.last.coerceIn(s, text.length)
                                val annotated = buildAnnotatedString {
                                    append(text)
                                    if (s < e) {
                                        addStyle(
                                            SpanStyle(
                                                brush = brush,
                                                background = Color(0xFF7C5CFC).copy(alpha = 0.24f),
                                                fontWeight = FontWeight.Medium,
                                            ),
                                            start = s,
                                            end = e,
                                        )
                                    }
                                }
                                TransformedText(annotated, OffsetMapping.Identity)
                            }
                        }
                    }

                    Column(
                        modifier = Modifier
                            .weight(1f)
                            .fillMaxWidth(),
                    ) {
                        if (previewMode) {
                            // PREVIEW MODE: Audio player + timestamped (or proportionally mapped) segments
                            val segments = remember(editorValue.text, audioDurationMs) {
                                parseTranscriptSegments(editorValue.text, audioDurationMs)
                            }
                            val activeIndex = remember(segments, audioPosMs, isPlaying) {
                                if (segments.isEmpty() || (!isPlaying && audioPosMs <= 0L)) -1
                                else {
                                    val idx = segments.indexOfLast { it.startMs >= 0L && it.startMs <= audioPosMs }
                                    if (idx >= 0) idx else 0
                                }
                            }
                            val listState = rememberLazyListState()
                            LaunchedEffect(activeIndex) {
                                if (activeIndex >= 0 && isPlaying) {
                                    runCatching { listState.animateScrollToItem(activeIndex) }
                                }
                            }

                            if (mediaPlayer != null && audioDurationMs > 0L) {
                                Column(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .clip(RoundedCornerShape(20.dp))
                                        .background(Surface)
                                        .padding(horizontal = 14.dp, vertical = 12.dp),
                                ) {
                                    Row(
                                        modifier = Modifier.fillMaxWidth(),
                                        verticalAlignment = Alignment.CenterVertically,
                                    ) {
                                        Box(
                                            modifier = Modifier
                                                .size(38.dp)
                                                .clip(CircleShape)
                                                .background(accent.base.copy(alpha = 0.2f))
                                                .clickable {
                                                    val mp = mediaPlayer ?: return@clickable
                                                    if (isPlaying) {
                                                        runCatching { mp.pause() }
                                                        isPlaying = false
                                                    } else {
                                                        runCatching {
                                                            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                                                                mp.playbackParams = mp.playbackParams.setSpeed(playbackSpeed)
                                                            }
                                                            mp.start()
                                                            isPlaying = true
                                                        }
                                                    }
                                                },
                                            contentAlignment = Alignment.Center,
                                        ) {
                                            Icon(
                                                if (isPlaying) Icons.Outlined.Pause else Icons.Outlined.PlayArrow,
                                                contentDescription = if (isPlaying) "Pause" else "Play",
                                                tint = accent.base,
                                                modifier = Modifier.size(22.dp),
                                            )
                                        }
                                        Spacer(Modifier.width(10.dp))
                                        Column(Modifier.weight(1f)) {
                                            Slider(
                                                value = audioPosMs.toFloat().coerceIn(0f, audioDurationMs.toFloat()),
                                                onValueChange = { pos ->
                                                    audioPosMs = pos.toLong()
                                                    runCatching { mediaPlayer?.seekTo(pos.toInt()) }
                                                },
                                                valueRange = 0f..audioDurationMs.toFloat(),
                                                colors = SliderDefaults.colors(
                                                    thumbColor = accent.base,
                                                    activeTrackColor = accent.base,
                                                ),
                                                modifier = Modifier.height(24.dp),
                                            )
                                            Row(
                                                modifier = Modifier.fillMaxWidth(),
                                                horizontalArrangement = Arrangement.SpaceBetween,
                                            ) {
                                                Text(
                                                    formatAudioClock(audioPosMs),
                                                    style = MaterialTheme.typography.labelSmall,
                                                    color = TextSecondary,
                                                )
                                                Text(
                                                    formatAudioClock(audioDurationMs),
                                                    style = MaterialTheme.typography.labelSmall,
                                                    color = TextSecondary,
                                                )
                                            }
                                        }
                                        Spacer(Modifier.width(8.dp))
                                        Box(
                                            modifier = Modifier
                                                .clip(RoundedCornerShape(12.dp))
                                                .background(SurfaceElevated)
                                                .border(1.dp, Outline, RoundedCornerShape(12.dp))
                                                .clickable {
                                                    val next = when (playbackSpeed) {
                                                        1f -> 1.5f
                                                        1.5f -> 2f
                                                        else -> 1f
                                                    }
                                                    playbackSpeed = next
                                                    if (isPlaying && Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                                                        runCatching {
                                                            mediaPlayer?.let { it.playbackParams = it.playbackParams.setSpeed(next) }
                                                        }
                                                    }
                                                }
                                                .padding(horizontal = 8.dp, vertical = 4.dp),
                                        ) {
                                            Text(
                                                if (playbackSpeed == 1f) "1x" else "${playbackSpeed}x",
                                                style = MaterialTheme.typography.labelSmall,
                                                color = TextPrimary,
                                            )
                                        }
                                    }
                                }
                                Spacer(Modifier.height(8.dp))
                            } else {
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .clip(RoundedCornerShape(18.dp))
                                        .background(Surface)
                                        .padding(horizontal = 14.dp, vertical = 11.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                ) {
                                    Icon(Icons.Outlined.PlayArrow, null, tint = TextSecondary, modifier = Modifier.size(20.dp))
                                    Spacer(Modifier.width(10.dp))
                                    Text(
                                        "No audio linked to this transcript",
                                        style = MaterialTheme.typography.bodySmall,
                                        color = TextSecondary,
                                        modifier = Modifier.weight(1f),
                                    )
                                    Box(
                                        modifier = Modifier
                                            .clip(RoundedCornerShape(14.dp))
                                            .background(accent.base.copy(alpha = 0.16f))
                                            .border(1.dp, accent.base.copy(alpha = 0.45f), RoundedCornerShape(14.dp))
                                            .clickable { showLinkAudioDialog = true }
                                            .padding(horizontal = 10.dp, vertical = 5.dp),
                                    ) {
                                        Text("Link Audio", style = MaterialTheme.typography.labelMedium, color = accent.base)
                                    }
                                }
                                Spacer(Modifier.height(8.dp))
                            }

                            LazyColumn(
                                state = listState,
                                modifier = Modifier
                                    .weight(1f)
                                    .fillMaxWidth(),
                                verticalArrangement = Arrangement.spacedBy(2.5.dp),
                            ) {
                                itemsIndexed(segments) { idx, seg ->
                                    val isActive = idx == activeIndex
                                    val parsedSeg = remember(seg.text) { parseDisplaySegment(seg.text) }
                                    val segShape = groupedItemShape(idx, segments.size, outer = 20.dp, inner = 6.dp)
                                    Column(
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .clip(segShape)
                                            .background(if (isActive) accent.base.copy(alpha = 0.14f) else Surface)
                                            .border(
                                                width = if (isActive) 1.dp else 0.dp,
                                                color = if (isActive) accent.base.copy(alpha = 0.65f) else Color.Transparent,
                                                shape = segShape,
                                            )
                                            .clickable(enabled = mediaPlayer != null && seg.startMs >= 0L) {
                                                val mp = mediaPlayer ?: return@clickable
                                                runCatching {
                                                    mp.seekTo(seg.startMs.toInt())
                                                    audioPosMs = seg.startMs
                                                    if (!isPlaying) {
                                                        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                                                            mp.playbackParams = mp.playbackParams.setSpeed(playbackSpeed)
                                                        }
                                                        mp.start()
                                                        isPlaying = true
                                                    }
                                                }
                                            }
                                            .padding(horizontal = 16.dp, vertical = 13.dp),
                                    ) {
                                        if (parsedSeg.speaker.isNotBlank() || seg.timeLabel.isNotBlank()) {
                                            Row(
                                                modifier = Modifier.fillMaxWidth(),
                                                verticalAlignment = Alignment.CenterVertically,
                                                horizontalArrangement = Arrangement.SpaceBetween,
                                            ) {
                                                if (parsedSeg.speaker.isNotBlank()) {
                                                    val spkColor = if (parsedSeg.speakerNum % 2 == 0) DownloadGreen else accent.base
                                                    Text(
                                                        parsedSeg.speaker,
                                                        style = MaterialTheme.typography.labelSmall.copy(fontWeight = FontWeight.SemiBold),
                                                        color = spkColor,
                                                        modifier = Modifier
                                                            .clip(RoundedCornerShape(50))
                                                            .background(spkColor.copy(alpha = 0.12f))
                                                            .padding(horizontal = 9.dp, vertical = 2.dp),
                                                    )
                                                } else {
                                                    Spacer(Modifier.width(1.dp))
                                                }
                                                if (seg.timeLabel.isNotBlank()) {
                                                    Text(
                                                        seg.timeLabel,
                                                        style = MaterialTheme.typography.labelSmall,
                                                        fontWeight = FontWeight.Medium,
                                                        color = if (isActive) accent.base else TextSecondary.copy(alpha = 0.8f),
                                                    )
                                                }
                                            }
                                            Spacer(Modifier.height(6.dp))
                                        }
                                        Text(
                                            parsedSeg.body,
                                            style = if (parsedSeg.isHeading) {
                                                MaterialTheme.typography.titleMedium.copy(
                                                    fontSize = 16.5.sp,
                                                    lineHeight = 24.sp,
                                                    fontWeight = FontWeight.SemiBold,
                                                )
                                            } else {
                                                MaterialTheme.typography.bodyLarge.copy(
                                                    fontSize = 15.sp,
                                                    lineHeight = 25.sp,
                                                    fontWeight = if (isActive) FontWeight.Medium else FontWeight.Normal,
                                                )
                                            },
                                            color = TextPrimary,
                                        )
                                    }
                                }
                            }
                        } else {
                            // EDITOR MODE: Maximized editor (actions live in the sleek thumb-friendly bottom dock!)

                        // Live voice dictation preview line
                        AnimatedVisibility(visible = micListening && micPartial.isNotBlank()) {
                            Text(
                                text = "🎤 $micPartial",
                                style = MaterialTheme.typography.bodySmall,
                                color = accent.base,
                                modifier = Modifier.padding(top = 6.dp),
                            )
                        }

                        // Manglish suggestion bar
                        AnimatedVisibility(visible = manglishOn && manglishSuggestions.isNotEmpty()) {
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(top = 6.dp)
                                    .horizontalScroll(rememberScrollState()),
                                horizontalArrangement = Arrangement.spacedBy(6.dp),
                            ) {
                                manglishSuggestions.forEach { candidate ->
                                    Box(
                                        modifier = Modifier
                                            .clip(RoundedCornerShape(14.dp))
                                            .background(accent.base.copy(alpha = 0.14f))
                                            .border(1.dp, accent.base.copy(alpha = 0.45f), RoundedCornerShape(14.dp))
                                            .clickable {
                                                val range = manglishWordRange
                                                if (range != null && range.first >= 0 && range.last < editorValue.text.length) {
                                                    val curText = editorValue.text
                                                    val replacement = "$candidate "
                                                    val nextText = curText.replaceRange(range.first, range.last + 1, replacement)
                                                    val nextPos = range.first + replacement.length
                                                    editorValue = TextFieldValue(nextText, TextRange(nextPos))
                                                    hasPendingEdit = true
                                                }
                                                manglishWord = ""
                                                manglishWordRange = null
                                                manglishSuggestions = emptyList()
                                            }
                                            .padding(horizontal = 12.dp, vertical = 6.dp),
                                    ) {
                                        Text(candidate, style = MaterialTheme.typography.bodyMedium, color = TextPrimary)
                                    }
                                }
                            }
                        }

                        Spacer(Modifier.height(8.dp))

                        // Maximized editor taking all available vertical space
                        OutlinedTextField(
                            value = editorValue,
                            onValueChange = { next ->
                                val prevText = editorValue.text
                                val cursor = next.selection.start.coerceIn(0, next.text.length)

                                // Handle Space after a Latin word (works even with Gboard multi-char commit or before async fetch completes)
                                val insertedSpace = manglishOn &&
                                    activeItc != null &&
                                    next.selection.collapsed &&
                                    next.text.length > prevText.length &&
                                    cursor >= 2 &&
                                    next.text[cursor - 1] == ' ' &&
                                    (next.text[cursor - 2] in 'a'..'z' || next.text[cursor - 2] in 'A'..'Z')

                                if (insertedSpace) {
                                    val itc = activeItc
                                    val wordEnd = cursor - 1
                                    var wStart = wordEnd
                                    while (wStart > 0 && (next.text[wStart - 1] in 'a'..'z' || next.text[wStart - 1] in 'A'..'Z')) {
                                        wStart--
                                    }
                                    val latinWord = next.text.substring(wStart, wordEnd)
                                    val cachedTop = when {
                                        manglishSuggestionsForWord == latinWord.lowercase() && manglishSuggestions.isNotEmpty() ->
                                            manglishSuggestions.first()
                                        else -> ManglishTransliterator.getCached(latinWord, itc)?.firstOrNull()
                                    }
                                    if (cachedTop != null) {
                                        val replaced = next.text.replaceRange(wStart, wordEnd, cachedTop)
                                        val nextPos = wStart + cachedTop.length + 1
                                        editorValue = TextFieldValue(replaced, TextRange(nextPos.coerceAtMost(replaced.length)))
                                        hasPendingEdit = true
                                        manglishWord = ""
                                        manglishWordRange = null
                                        manglishSuggestions = emptyList()
                                        manglishSuggestionsForWord = ""
                                        return@OutlinedTextField
                                    } else if (latinWord.isNotEmpty()) {
                                        // Commit the space now and replace in-place as soon as transliteration returns
                                        editorValue = next
                                        hasPendingEdit = true
                                        manglishWord = ""
                                        manglishWordRange = null
                                        manglishSuggestions = emptyList()
                                        manglishSuggestionsForWord = ""
                                        val capturedStart = wStart
                                        val capturedEnd = wordEnd
                                        scope.launch {
                                            val top = ManglishTransliterator.suggest(latinWord, itc).firstOrNull()
                                            if (top != null) {
                                                val cur = editorValue
                                                if (capturedEnd <= cur.text.length &&
                                                    cur.text.substring(capturedStart, capturedEnd) == latinWord
                                                ) {
                                                    val delta = top.length - latinWord.length
                                                    val updated = cur.text.replaceRange(capturedStart, capturedEnd, top)
                                                    val adjCursor = (cur.selection.start + if (cur.selection.start >= capturedEnd) delta else 0)
                                                        .coerceIn(0, updated.length)
                                                    editorValue = TextFieldValue(updated, TextRange(adjCursor))
                                                    hasPendingEdit = true
                                                }
                                            }
                                        }
                                        return@OutlinedTextField
                                    }
                                }

                                editorValue = next
                                if (next.text != prevText) {
                                    hasPendingEdit = true
                                }

                                if (manglishOn && next.selection.collapsed) {
                                    val c = next.selection.start.coerceIn(0, next.text.length)
                                    var wStart = c
                                    while (wStart > 0 && (next.text[wStart - 1] in 'a'..'z' || next.text[wStart - 1] in 'A'..'Z')) {
                                        wStart--
                                    }
                                    val word = next.text.substring(wStart, c)
                                    if (word.isNotEmpty()) {
                                        manglishWord = word
                                        manglishWordRange = wStart until c
                                    } else {
                                        manglishWord = ""
                                        manglishWordRange = null
                                        manglishSuggestions = emptyList()
                                        manglishSuggestionsForWord = ""
                                    }
                                }
                            },
                            visualTransformation = shimmerTransformation,
                            shape = RoundedCornerShape(16.dp),
                            modifier = Modifier
                                .weight(1f)
                                .fillMaxWidth(),
                            textStyle = MaterialTheme.typography.bodyLarge.copy(color = TextPrimary, fontSize = 15.sp, lineHeight = 25.sp),
                            colors = OutlinedTextFieldDefaults.colors(
                                focusedContainerColor = Surface,
                                unfocusedContainerColor = Surface,
                                focusedBorderColor = accent.base.copy(alpha = 0.45f),
                                unfocusedBorderColor = Color.Transparent,
                                cursorColor = accent.base,
                            ),
                        )
                        } // end if (!previewMode)

                        Spacer(Modifier.height(8.dp))

                        // Compact Undo pill when an AI Rewrite can be reverted
                        AnimatedVisibility(visible = undoRewriteText != null) {
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(bottom = 8.dp),
                                horizontalArrangement = Arrangement.Center,
                            ) {
                                Row(
                                    modifier = Modifier
                                        .clip(RoundedCornerShape(50))
                                        .background(VocalsAmber.copy(alpha = 0.14f))
                                        .border(1.dp, VocalsAmber.copy(alpha = 0.48f), RoundedCornerShape(50))
                                        .clickable {
                                            undoRewriteText?.let { prev ->
                                                editorValue = TextFieldValue(prev, TextRange(prev.length))
                                                hasPendingEdit = true
                                            }
                                            undoRewriteText = null
                                        }
                                        .padding(horizontal = 14.dp, vertical = 6.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                ) {
                                    Icon(Icons.AutoMirrored.Outlined.Undo, null, tint = VocalsAmber, modifier = Modifier.size(15.dp))
                                    Spacer(Modifier.width(6.dp))
                                    Text("Undo AI Rewrite", style = MaterialTheme.typography.labelMedium, color = VocalsAmber)
                                }
                            }
                        }

                        // Thumb-friendly M3E Floating Toolbar Bottom Action Dock (pure tonal containment, zero wireframe border)
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(24.dp))
                                .background(Surface)
                                .padding(horizontal = 4.dp, vertical = 4.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceEvenly,
                        ) {
                            // 1. Sync / Edit toggle
                            DockActionItem(
                                modifier = Modifier.weight(1f),
                                icon = if (previewMode) Icons.Outlined.Edit else Icons.Outlined.AccessTime,
                                label = if (previewMode) "Edit" else "Sync",
                                active = previewMode,
                                activeColor = accent.base,
                                onClick = { previewMode = !previewMode },
                            )

                            // 2. Phonetic keyboard (Manglish / Hinglish / etc.)
                            if (activeItc != null) {
                                DockActionItem(
                                    modifier = Modifier.weight(1f),
                                    icon = Icons.Outlined.Translate,
                                    label = activeKbLabel,
                                    active = manglishOn && !previewMode,
                                    activeColor = accent.base,
                                    onClick = {
                                        if (previewMode) {
                                            previewMode = false
                                            manglishOn = true
                                        } else {
                                            manglishOn = !manglishOn
                                            if (!manglishOn) {
                                                manglishWord = ""
                                                manglishWordRange = null
                                                manglishSuggestions = emptyList()
                                            }
                                        }
                                    },
                                )
                            }

                            // 3. Voice typing Mic
                            DockActionItem(
                                modifier = Modifier.weight(1f),
                                icon = if (micListening) Icons.Outlined.Stop else Icons.Outlined.Mic,
                                label = if (micListening) "Stop" else "Mic",
                                active = micListening,
                                activeColor = YouTubeRed,
                                onClick = {
                                    if (previewMode) previewMode = false
                                    if (micListening) {
                                        speechRecognizer.stop()
                                        micPartial = ""
                                    } else {
                                        val hasPerm = ContextCompat.checkSelfPermission(
                                            context,
                                            Manifest.permission.RECORD_AUDIO,
                                        ) == PackageManager.PERMISSION_GRANTED
                                        if (hasPerm) {
                                            speechRecognizer.start()
                                        } else {
                                            micPermissionLauncher.launch(Manifest.permission.RECORD_AUDIO)
                                        }
                                    }
                                },
                            )

                            // 4. AI Rewrite (USP gradient icon + tint)
                            DockActionItem(
                                modifier = Modifier.weight(1f),
                                icon = Icons.Outlined.AutoAwesome,
                                label = if (aiRewriting) "Working" else "Rewrite",
                                active = aiRewriting,
                                activeColor = Color(0xFFEC4899),
                                accentTint = Color(0xFFE879F9),
                                enabled = !aiRewriting,
                                onClick = {
                                    if (previewMode) {
                                        previewMode = false
                                        if (editorValue.text.isNotBlank()) showFullRewriteConfirm = true
                                        return@DockActionItem
                                    }
                                    val sel = editorValue.selection
                                    val s = minOf(sel.start, sel.end).coerceIn(0, editorValue.text.length)
                                    val e = maxOf(sel.start, sel.end).coerceIn(0, editorValue.text.length)
                                    if (s == e || editorValue.text.substring(s, e).isBlank()) {
                                        if (editorValue.text.isBlank()) {
                                            Toast.makeText(context, "This transcript is empty.", Toast.LENGTH_SHORT).show()
                                        } else {
                                            showFullRewriteConfirm = true
                                        }
                                        return@DockActionItem
                                    }
                                    val fullBefore = editorValue.text
                                    val selectedPart = fullBefore.substring(s, e)
                                    val ctxBefore = fullBefore.substring(0, s)
                                    val ctxAfter = fullBefore.substring(e)
                                    rewritingRange = s..e
                                    aiRewriting = true
                                    scope.launch {
                                        val keys = runCatching { SettingsStore(context).geminiApiKeys.first() }
                                            .getOrDefault(emptyList())
                                        val res = GeminiTranscriber.rewriteAsBookNarrative(
                                            selectedText = selectedPart,
                                            apiKeys = keys,
                                            contextBefore = ctxBefore,
                                            contextAfter = ctxAfter,
                                            language = appLanguage,
                                        )
                                        aiRewriting = false
                                        rewritingRange = null
                                        res.fold(
                                            onSuccess = { rewritten ->
                                                undoRewriteText = fullBefore
                                                val updated = fullBefore.replaceRange(s, e, rewritten)
                                                editorValue = TextFieldValue(updated, TextRange(s, s + rewritten.length))
                                                hasPendingEdit = true
                                                Toast.makeText(context, "Rewritten ✓ (tap Undo to revert)", Toast.LENGTH_SHORT).show()
                                            },
                                            onFailure = { err ->
                                                Toast.makeText(context, err.message ?: "AI Rewrite failed", Toast.LENGTH_LONG).show()
                                            },
                                        )
                                    }
                                },
                            )

                            // 5. Share (PDF / DOCX / Plain Text)
                            DockActionItem(
                                modifier = Modifier.weight(1f),
                                icon = Icons.Outlined.Share,
                                label = "Share",
                                active = false,
                                activeColor = accent.base,
                                onClick = { showShareDialog = true },
                            )

                            // 6. More menu (anchored right above dock)
                            Box(modifier = Modifier.weight(1f), contentAlignment = Alignment.Center) {
                                DockActionItem(
                                    modifier = Modifier.fillMaxWidth(),
                                    icon = Icons.Outlined.MoreHoriz,
                                    label = "More",
                                    active = showMoreMenu,
                                    activeColor = accent.base,
                                    onClick = { showMoreMenu = true },
                                )
                                DropdownMenu(
                                    expanded = showMoreMenu,
                                    onDismissRequest = { showMoreMenu = false },
                                ) {
                                    DropdownMenuItem(
                                        text = { Text("Merge Documents…") },
                                        leadingIcon = { Icon(Icons.AutoMirrored.Outlined.MergeType, null) },
                                        onClick = {
                                            showMoreMenu = false
                                            showMergeDialog = true
                                        },
                                    )
                                    DropdownMenuItem(
                                        text = { Text("Copy Full Text") },
                                        leadingIcon = { Icon(Icons.Outlined.ContentCopy, null) },
                                        onClick = {
                                            showMoreMenu = false
                                            clipboard.setText(AnnotatedString(editorValue.text))
                                            Toast.makeText(context, "Transcript copied to clipboard", Toast.LENGTH_SHORT).show()
                                        },
                                    )
                                    DropdownMenuItem(
                                        text = { Text("Revert to Original") },
                                        leadingIcon = { Icon(Icons.AutoMirrored.Outlined.Undo, null) },
                                        onClick = {
                                            showMoreMenu = false
                                            showRevertOriginalConfirm = true
                                        },
                                    )
                                    DropdownMenuItem(
                                        text = { Text("Re-transcribe Audio") },
                                        leadingIcon = { Icon(Icons.Outlined.Refresh, null) },
                                        onClick = {
                                            showMoreMenu = false
                                            selectedMode = null
                                            retryTrigger++
                                        },
                                    )
                                    DropdownMenuItem(
                                        text = { Text("Rename") },
                                        leadingIcon = { Icon(Icons.Outlined.Edit, null) },
                                        onClick = {
                                            showMoreMenu = false
                                            renameDraft = displayTitle
                                            showRenameDialog = true
                                        },
                                    )
                                    DropdownMenuItem(
                                        text = { Text("Delete Transcript", color = com.faithpoovathingal.airecorder.ui.theme.Warning) },
                                        leadingIcon = { Icon(Icons.Outlined.Delete, null, tint = com.faithpoovathingal.airecorder.ui.theme.Warning) },
                                        onClick = {
                                            showMoreMenu = false
                                            showDeleteConfirm = true
                                        },
                                    )
                                }
                            }
                        }

                        Spacer(Modifier.height(6.dp))
                    }
                }
            }

            if (showShareDialog) {
                AlertDialog(
                    onDismissRequest = { showShareDialog = false },
                    title = { Text("Share Transcript As") },
                    text = {
                        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clip(RoundedCornerShape(12.dp))
                                    .background(DownloadGreen.copy(alpha = 0.12f))
                                    .border(1.dp, DownloadGreen.copy(alpha = 0.4f), RoundedCornerShape(12.dp))
                                    .clickable {
                                        showShareDialog = false
                                        currentPdf?.let { f -> shareFile(context, f, "application/pdf") }
                                    }
                                    .padding(14.dp),
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                Icon(Icons.Outlined.PictureAsPdf, null, tint = DownloadGreen, modifier = Modifier.size(22.dp))
                                Spacer(Modifier.width(12.dp))
                                Column {
                                    Text("PDF Document", style = MaterialTheme.typography.titleSmall, color = TextPrimary)
                                    Text("Print-ready · Best for WhatsApp", style = MaterialTheme.typography.bodySmall, color = TextSecondary)
                                }
                            }
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clip(RoundedCornerShape(12.dp))
                                    .background(Surface)
                                    .border(1.dp, Outline, RoundedCornerShape(12.dp))
                                    .clickable {
                                        showShareDialog = false
                                        currentDocx?.let { f -> shareFile(context, f, "application/vnd.openxmlformats-officedocument.wordprocessingml.document") }
                                    }
                                    .padding(14.dp),
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                Icon(Icons.Outlined.Description, null, tint = accent.base, modifier = Modifier.size(22.dp))
                                Spacer(Modifier.width(12.dp))
                                Column {
                                    Text("DOCX (Word)", style = MaterialTheme.typography.titleSmall, color = TextPrimary)
                                    Text("Editable in Word / Google Docs", style = MaterialTheme.typography.bodySmall, color = TextSecondary)
                                }
                            }
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clip(RoundedCornerShape(12.dp))
                                    .background(Surface)
                                    .border(1.dp, Outline, RoundedCornerShape(12.dp))
                                    .clickable {
                                        showShareDialog = false
                                        val sendIntent = Intent(Intent.ACTION_SEND).apply {
                                            type = "text/plain"
                                            putExtra(Intent.EXTRA_SUBJECT, title)
                                            putExtra(Intent.EXTRA_TEXT, editorValue.text)
                                        }
                                        context.startActivity(Intent.createChooser(sendIntent, "Share Plain Text"))
                                    }
                                    .padding(14.dp),
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                Icon(Icons.Outlined.ContentCopy, null, tint = TextSecondary, modifier = Modifier.size(22.dp))
                                Spacer(Modifier.width(12.dp))
                                Column {
                                    Text("Plain Text", style = MaterialTheme.typography.titleSmall, color = TextPrimary)
                                    Text("Send raw text directly", style = MaterialTheme.typography.bodySmall, color = TextSecondary)
                                }
                            }
                        }
                    },
                    confirmButton = {},
                    dismissButton = {
                        TextButton(onClick = { showShareDialog = false }) { Text("Cancel") }
                    },
                )
            }

            if (showRenameDialog) {
        AlertDialog(
            onDismissRequest = { showRenameDialog = false },
            title = { Text("Rename Transcript") },
            text = {
                OutlinedTextField(
                    value = renameDraft,
                    onValueChange = { renameDraft = it },
                    singleLine = true,
                    label = { Text("New name") },
                    modifier = Modifier.fillMaxWidth(),
                )
            },
            confirmButton = {
                TextButton(onClick = {
                    val newName = renameDraft.trim()
                    showRenameDialog = false
                    val targetFile = currentTxt ?: File(docsDir, "$cleanTitle.txt")
                    if (newName.isNotBlank() && newName != displayTitle && targetFile.exists()) {
                        scope.launch {
                            val res = withContext(Dispatchers.IO) {
                                RecordingsRepository.renameWithTwins(context, targetFile.absolutePath, newName)
                            }
                            res.fold(
                                onSuccess = { moved ->
                                    displayTitle = moved.nameWithoutExtension
                                    currentTxt = moved
                                    currentDocx = File(docsDir, "${moved.nameWithoutExtension}.docx").takeIf { it.exists() }
                                    currentPdf = File(docsDir, "${moved.nameWithoutExtension}.pdf").takeIf { it.exists() }
                                    Toast.makeText(context, "Renamed to ${moved.nameWithoutExtension} ✓", Toast.LENGTH_SHORT).show()
                                },
                                onFailure = {
                                    Toast.makeText(context, it.message ?: "Rename failed", Toast.LENGTH_SHORT).show()
                                },
                            )
                        }
                    }
                }) { Text("Rename") }
            },
            dismissButton = { TextButton(onClick = { showRenameDialog = false }) { Text("Cancel") } },
        )
    }

    if (showDeleteConfirm) {
        AlertDialog(
            onDismissRequest = { showDeleteConfirm = false },
            title = { Text("Delete Transcript?") },
            text = { Text("Permanently delete \"$displayTitle\" (text, DOCX & PDF)? Your original audio recording stays safe.") },
            confirmButton = {
                TextButton(onClick = {
                    showDeleteConfirm = false
                    val targetFile = currentTxt ?: File(docsDir, "$cleanTitle.txt")
                    scope.launch {
                        withContext(Dispatchers.IO) {
                            RecordingsRepository.deleteFile(context, targetFile.absolutePath, deleteTranscriptTwins = true)
                        }
                        Toast.makeText(context, "Transcript deleted", Toast.LENGTH_SHORT).show()
                        onBack()
                    }
                }) { Text("Delete", color = com.faithpoovathingal.airecorder.ui.theme.Warning) }
            },
            dismissButton = { TextButton(onClick = { showDeleteConfirm = false }) { Text("Cancel") } },
        )
    }

    if (showRevertOriginalConfirm) {
                AlertDialog(
                    onDismissRequest = { showRevertOriginalConfirm = false },
                    title = { Text("Revert to original?") },
                    text = {
                        Text(
                            "This will restore the very first transcription content and replace all changes made since then. You can tap Undo right after if needed.",
                            style = MaterialTheme.typography.bodyMedium,
                            color = TextPrimary,
                        )
                    },
                    confirmButton = {
                        TextButton(
                            onClick = {
                                showRevertOriginalConfirm = false
                                val orig = runCatching { origBackupFile.takeIf { it.exists() }?.readText() }.getOrNull()
                                    ?: (state as? TranscriptState.Success)?.transcript
                                if (orig.isNullOrBlank()) {
                                    Toast.makeText(context, "No original transcription saved yet.", Toast.LENGTH_SHORT).show()
                                } else if (orig == editorValue.text) {
                                    Toast.makeText(context, "Already showing the original transcription.", Toast.LENGTH_SHORT).show()
                                } else {
                                    undoRewriteText = editorValue.text
                                    editorValue = TextFieldValue(orig, TextRange(0))
                                    hasPendingEdit = true
                                    Toast.makeText(context, "Reverted to original ✓ (tap Undo to restore)", Toast.LENGTH_LONG).show()
                                }
                            },
                        ) { Text("Revert to Original", color = accent.base) }
                    },
                    dismissButton = {
                        TextButton(onClick = { showRevertOriginalConfirm = false }) { Text("Cancel") }
                    },
                )
            }

            if (showFullRewriteConfirm) {
                AlertDialog(
                    onDismissRequest = { showFullRewriteConfirm = false },
                    title = { Text("Rewrite entire transcript?") },
                    text = {
                        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                            Text(
                                "No text is selected, so the entire transcription will be rewritten into smooth book narrative. Every detail, name, date, and remark will be preserved without omitting anything.",
                                style = MaterialTheme.typography.bodyMedium,
                                color = TextPrimary,
                            )
                            Text(
                                "You can reverse this anytime using the Undo button.",
                                style = MaterialTheme.typography.bodySmall,
                                color = TextSecondary,
                            )
                            Box(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clip(RoundedCornerShape(10.dp))
                                    .background(accent.base.copy(alpha = 0.12f))
                                    .border(1.dp, accent.base.copy(alpha = 0.35f), RoundedCornerShape(10.dp))
                                    .padding(10.dp),
                            ) {
                                Text(
                                    "Hint: You can select a specific part of the conversation to rewrite only that section.",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = TextPrimary,
                                )
                            }
                        }
                    },
                    confirmButton = {
                        TextButton(
                            onClick = {
                                showFullRewriteConfirm = false
                                val fullBefore = editorValue.text
                                rewritingRange = 0..fullBefore.length
                                aiRewriting = true
                                scope.launch {
                                    val keys = runCatching { SettingsStore(context).geminiApiKeys.first() }
                                        .getOrDefault(emptyList())
                                    val res = GeminiTranscriber.rewriteAsBookNarrative(
                                        selectedText = fullBefore.trim(),
                                        apiKeys = keys,
                                        language = appLanguage,
                                        fullDocument = true,
                                    )
                                    aiRewriting = false
                                    rewritingRange = null
                                    res.fold(
                                        onSuccess = { rewritten ->
                                            undoRewriteText = fullBefore
                                            editorValue = TextFieldValue(rewritten, TextRange(0))
                                            hasPendingEdit = true
                                            Toast.makeText(context, "Entire transcript rewritten ✓ (tap Undo to revert)", Toast.LENGTH_LONG).show()
                                        },
                                        onFailure = { err ->
                                            Toast.makeText(context, err.message ?: "AI Rewrite failed", Toast.LENGTH_LONG).show()
                                        },
                                    )
                                }
                            },
                        ) { Text("Rewrite Entire Transcript", color = accent.base) }
                    },
                    dismissButton = {
                        TextButton(onClick = { showFullRewriteConfirm = false }) { Text("Cancel") }
                    },
                )
            }

            if (showLinkAudioDialog) {
                val recordings = remember { RecordingsRepository.scanAllRecordings(context) }
                AlertDialog(
                    onDismissRequest = { showLinkAudioDialog = false },
                    title = { Text("Link Audio File") },
                    text = {
                        if (recordings.isEmpty()) {
                            Text(
                                "No audio recordings found in AI Recorder/Recordings yet.",
                                style = MaterialTheme.typography.bodySmall,
                                color = TextSecondary,
                            )
                        } else {
                            Column(
                                Modifier
                                    .fillMaxWidth()
                                    .height(240.dp)
                                    .verticalScroll(rememberScrollState()),
                            ) {
                                recordings.forEach { rec ->
                                    Row(
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .clickable {
                                                val f = File(rec.filePath)
                                                if (f.exists()) {
                                                    audioLinkPrefs.edit().putString(cleanTitle, f.absolutePath).apply()
                                                    linkedAudioFile = f
                                                }
                                                showLinkAudioDialog = false
                                            }
                                            .padding(vertical = 10.dp),
                                        verticalAlignment = Alignment.CenterVertically,
                                    ) {
                                        Icon(Icons.Outlined.PlayArrow, null, tint = accent.base, modifier = Modifier.size(18.dp))
                                        Spacer(Modifier.width(8.dp))
                                        Column(Modifier.weight(1f)) {
                                            Text(rec.title, style = MaterialTheme.typography.bodyMedium, color = TextPrimary, maxLines = 1)
                                            Text(rec.formattedSize, style = MaterialTheme.typography.labelSmall, color = TextSecondary)
                                        }
                                    }
                                }
                            }
                        }
                    },
                    confirmButton = {},
                    dismissButton = {
                        TextButton(onClick = { showLinkAudioDialog = false }) { Text("Cancel") }
                    },
                )
            }

            if (showMergeDialog) {
                MergeTranscriptsDialog(
                    docsDir = docsDir,
                    onDismiss = { showMergeDialog = false },
                    onMerge = { selectedFiles, mergedTitle ->
                        showMergeDialog = false
                        scope.launch {
                            val merged = withContext(Dispatchers.IO) {
                                val combined = selectedFiles.joinToString("\n\n---\n\n") { f ->
                                    "## ${f.nameWithoutExtension}\n\n${f.readText().trim()}"
                                }
                                val safeName = AIRecorderStorage.sanitize(mergedTitle).ifBlank { "Merged_Transcript" }
                                val mTxt = File(docsDir, "$safeName.txt").apply { writeText(combined) }
                                val mDocx = File(docsDir, "$safeName.docx")
                                val mPdf = File(docsDir, "$safeName.pdf")
                                DocxWriter.write(combined, mDocx, mergedTitle)
                                PdfDocumentExporter.exportToPdf(safeName, "", combined, mPdf)
                                CloudSyncManager.autoUploadTranscript(context, mTxt, safeName)
                                Triple(combined, mDocx, mPdf)
                            }
                            editorValue = TextFieldValue(merged.first)
                            currentDocx = merged.second
                            currentPdf = merged.third
                            Toast.makeText(context, "Merged ${selectedFiles.size} documents ✓", Toast.LENGTH_SHORT).show()
                        }
                    },
                )
            }
        }
    }
}

@Composable
fun MergeTranscriptsDialog(
    docsDir: File,
    onDismiss: () -> Unit,
    onMerge: (List<File>, String) -> Unit,
) {
    val accent = LocalAccent.current
    val allFiles = remember {
        docsDir.listFiles { f -> f.isFile && f.extension.equals("txt", ignoreCase = true) }
            ?.sortedByDescending { it.lastModified() }
            ?: emptyList()
    }
    var search by remember { mutableStateOf("") }
    var selectedOrder by remember { mutableStateOf<List<String>>(emptyList()) }
    var mergedTitle by remember { mutableStateOf("Merged_${java.time.LocalDate.now()}") }

    val visibleFiles = remember(allFiles, search) {
        val q = search.trim()
        if (q.isEmpty()) allFiles else allFiles.filter { it.nameWithoutExtension.contains(q, ignoreCase = true) }
    }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Merge Documents") },
        text = {
            Column(Modifier.fillMaxWidth()) {
                OutlinedTextField(
                    value = mergedTitle,
                    onValueChange = { mergedTitle = it },
                    label = { Text("Merged title") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth(),
                )
                Spacer(Modifier.height(8.dp))
                if (allFiles.size < 2) {
                    Text(
                        "Need at least 2 saved transcripts to merge.",
                        style = MaterialTheme.typography.bodySmall,
                        color = TextSecondary,
                    )
                } else {
                    OutlinedTextField(
                        value = search,
                        onValueChange = { search = it },
                        placeholder = { Text("Search transcripts…") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                    )
                    Spacer(Modifier.height(6.dp))
                    Text(
                        "Tap in the order you want to combine them:",
                        style = MaterialTheme.typography.labelSmall,
                        color = TextSecondary,
                    )
                    Spacer(Modifier.height(4.dp))
                    Column(
                        Modifier
                            .fillMaxWidth()
                            .height(220.dp)
                            .verticalScroll(rememberScrollState()),
                    ) {
                        visibleFiles.forEach { file ->
                            val orderIdx = selectedOrder.indexOf(file.absolutePath)
                            val isChecked = orderIdx >= 0
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clickable {
                                        selectedOrder = if (isChecked) selectedOrder - file.absolutePath else selectedOrder + file.absolutePath
                                    }
                                    .padding(vertical = 4.dp),
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                Checkbox(
                                    checked = isChecked,
                                    onCheckedChange = { checked ->
                                        selectedOrder = if (checked) {
                                            if (file.absolutePath in selectedOrder) selectedOrder else selectedOrder + file.absolutePath
                                        } else {
                                            selectedOrder - file.absolutePath
                                        }
                                    },
                                )
                                Text(
                                    file.nameWithoutExtension,
                                    style = MaterialTheme.typography.bodyMedium,
                                    color = TextPrimary,
                                    maxLines = 1,
                                    modifier = Modifier.weight(1f),
                                )
                                if (isChecked) {
                                    Text(
                                        "#${orderIdx + 1}",
                                        style = MaterialTheme.typography.labelSmall,
                                        color = accent.base,
                                        modifier = Modifier.padding(start = 6.dp),
                                    )
                                }
                            }
                        }
                    }
                }
            }
        },
        confirmButton = {
            TextButton(
                enabled = selectedOrder.size >= 2 && mergedTitle.isNotBlank(),
                onClick = {
                    val byPath = allFiles.associateBy { it.absolutePath }
                    val chosen = selectedOrder.mapNotNull { byPath[it] }
                    onMerge(chosen, mergedTitle.trim())
                },
            ) {
                Text("Merge (${selectedOrder.size})")
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) { Text("Cancel") }
        },
    )
}

private data class TranscriptSegment(
    val startMs: Long,
    val timeLabel: String,
    val text: String,
)

private fun parseTranscriptSegments(raw: String, audioDurationMs: Long = 0L): List<TranscriptSegment> {
    if (raw.isBlank()) return emptyList()
    val tsRegex = Regex("""^[\[\(](\d{1,2}:)?(\d{1,2}):(\d{2})[\]\)]\s*(.*)$""")
    val lines = raw.lines()
    val result = mutableListOf<TranscriptSegment>()
    var curStart = -1L
    var curLabel = ""
    val curText = StringBuilder()

    fun flush() {
        val body = curText.toString().trim()
        if (body.isNotEmpty()) {
            result.add(TranscriptSegment(curStart, curLabel, body))
        }
        curText.clear()
    }

    for (line in lines) {
        val m = tsRegex.matchEntire(line.trim())
        if (m != null) {
            flush()
            val hrs = m.groupValues[1].removeSuffix(":").toLongOrNull() ?: 0L
            val mins = m.groupValues[2].toLongOrNull() ?: 0L
            val secs = m.groupValues[3].toLongOrNull() ?: 0L
            curStart = ((hrs * 3600L) + (mins * 60L) + secs) * 1000L
            curLabel = if (hrs > 0) "%d:%02d:%02d".format(hrs, mins, secs) else "%02d:%02d".format(mins, secs)
            curText.append(m.groupValues[4].trim())
        } else {
            if (line.isBlank() && curLabel.isEmpty()) {
                flush()
            } else {
                if (curText.isNotEmpty()) curText.append('\n')
                curText.append(line)
            }
        }
    }
    flush()
    val base = if (result.isEmpty()) listOf(TranscriptSegment(-1L, "", raw.trim())) else result

    // If no explicit timestamps exist and audio duration is known, map paragraphs proportionally
    if (audioDurationMs > 0L && base.all { it.startMs < 0L } && base.size > 1) {
        val totalChars = base.sumOf { it.text.length.coerceAtLeast(1) }.toDouble()
        var acc = 0.0
        return base.map { seg ->
            val start = ((acc / totalChars) * audioDurationMs).toLong().coerceIn(0L, audioDurationMs)
            acc += seg.text.length.coerceAtLeast(1)
            seg.copy(startMs = start, timeLabel = formatAudioClock(start))
        }
    }
    return base
}

private fun formatAudioClock(ms: Long): String {
    val totalSec = (ms / 1000L).coerceAtLeast(0L)
    val hrs = totalSec / 3600L
    val mins = (totalSec % 3600L) / 60L
    val secs = totalSec % 60L
    return if (hrs > 0) "%d:%02d:%02d".format(hrs, mins, secs) else "%02d:%02d".format(mins, secs)
}

private fun shareFile(context: Context, file: File, mimeType: String) {
    try {
        val uri = FileProvider.getUriForFile(context, "${context.packageName}.fileprovider", file)
        val intent = Intent(Intent.ACTION_SEND).apply {
            type = mimeType
            putExtra(Intent.EXTRA_STREAM, uri)
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }
        context.startActivity(Intent.createChooser(intent, "Share ${file.name}"))
    } catch (t: Throwable) {
        Toast.makeText(context, "Could not share file: ${t.message}", Toast.LENGTH_SHORT).show()
    }
}

private data class DisplaySegment(
    val speaker: String,
    val speakerNum: Int,
    val isHeading: Boolean,
    val body: String,
)

private fun parseDisplaySegment(raw: String): DisplaySegment {
    val trimmed = raw.trim()
    val spkRegex = Regex("""^(?:\*\*|__)?([^\n:*_]{1,42}?)\s*:\s*(?:\*\*|__)?\s*([\s\S]*)$""")
    val match = spkRegex.find(trimmed)
    if (match != null) {
        val label = match.groupValues[1].trim()
        val body = match.groupValues[2].trim().replace("**", "")
        if (body.isNotBlank() && (trimmed.startsWith("**") || Regex("""\d""").containsMatchIn(label))) {
            val num = Regex("""(\d+)""").find(label)?.groupValues?.get(1)?.toIntOrNull() ?: 1
            return DisplaySegment(label, num, false, body)
        }
    }
    if (Regex("""^#{1,3}\s+""").containsMatchIn(trimmed)) {
        return DisplaySegment("", 0, true, trimmed.replace(Regex("""^#{1,3}\s+"""), "").replace("**", ""))
    }
    return DisplaySegment("", 0, false, trimmed.replace("**", ""))
}

@Composable
private fun DockActionItem(
    icon: androidx.compose.ui.graphics.vector.ImageVector,
    label: String,
    active: Boolean,
    activeColor: Color,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    accentTint: Color? = null,
    enabled: Boolean = true,
) {
    val interactionSource = remember { MutableInteractionSource() }
    val itemShape = rememberPressMorphShape(interactionSource, restingRadius = 20.dp, pressedRadius = 10.dp)
    val fgColor = when {
        !enabled -> TextSecondary.copy(alpha = 0.45f)
        active -> activeColor
        accentTint != null -> accentTint
        else -> TextSecondary
    }
    Column(
        modifier = modifier
            .pressScale(interactionSource, pressedScale = 0.92f)
            .clip(itemShape)
            .background(if (active) activeColor.copy(alpha = 0.15f) else Color.Transparent)
            .clickable(
                interactionSource = interactionSource,
                indication = null,
                enabled = enabled,
                onClick = onClick,
            )
            .padding(vertical = 8.dp, horizontal = 2.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center,
    ) {
        Icon(
            imageVector = icon,
            contentDescription = label,
            tint = fgColor,
            modifier = Modifier.size(19.dp),
        )
        Spacer(Modifier.height(3.dp))
        Text(
            text = label,
            style = MaterialTheme.typography.labelSmall.copy(
                fontSize = 10.5.sp,
                fontWeight = if (active || accentTint != null) FontWeight.SemiBold else FontWeight.Medium,
            ),
            color = fgColor,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
        )
    }
}
