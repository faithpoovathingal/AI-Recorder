package com.faithpoovathingal.airecorder.ui.transcript

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Environment
import android.widget.Toast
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
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.AccessTime
import androidx.compose.material.icons.outlined.CheckCircle
import androidx.compose.material.icons.automirrored.outlined.ArrowForward
import androidx.compose.material.icons.outlined.Computer
import androidx.compose.material.icons.outlined.ContentCopy
import androidx.compose.material.icons.outlined.Description
import androidx.compose.material.icons.outlined.ErrorOutline
import androidx.compose.material.icons.outlined.PictureAsPdf
import androidx.compose.material.icons.outlined.Refresh
import androidx.compose.material.icons.outlined.Share
import androidx.compose.material3.CircularProgressIndicator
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
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.FileProvider
import com.faithpoovathingal.airecorder.data.audio.AIRecorderStorage
import com.faithpoovathingal.airecorder.data.docx.DocxWriter
import com.faithpoovathingal.airecorder.data.gemini.GeminiTranscriber
import com.faithpoovathingal.airecorder.data.cloudsync.CloudSyncManager
import com.faithpoovathingal.airecorder.data.pcsync.PCSyncSender
import com.faithpoovathingal.airecorder.data.settings.SettingsStore
import com.faithpoovathingal.airecorder.data.gemini.QuotaExceededException
import com.faithpoovathingal.airecorder.data.pdf.PdfDocumentExporter
import com.faithpoovathingal.airecorder.ui.components.AppHeader
import com.faithpoovathingal.airecorder.ui.components.DeveloperFooter
import com.faithpoovathingal.airecorder.ui.components.PrimaryButton
import com.faithpoovathingal.airecorder.ui.theme.Background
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
import java.io.File
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

sealed interface TranscriptState {
    data class Loading(val message: String, val partialText: String? = null) : TranscriptState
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
    var editableText by remember { mutableStateOf("") }
    var currentDocx by remember { mutableStateOf<File?>(null) }
    var currentPdf by remember { mutableStateOf<File?>(null) }
    var retryTrigger by remember { mutableIntStateOf(0) }

    LaunchedEffect(sourcePath, retryTrigger) {
        val cleanTitle = AIRecorderStorage.sanitize(title).ifBlank { "Transcript" }
        val docsDir = File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOCUMENTS), "${AIRecorderStorage.transcripts}").apply { mkdirs() }
        val docxFile = File(docsDir, "$cleanTitle.docx")
        val pdfFile = File(docsDir, "$cleanTitle.pdf")
        val txtFile = File(docsDir, "$cleanTitle.txt")

        // If opening an existing transcript (not manual retry), load from disk instantly!
        if (retryTrigger == 0 && (txtFile.exists() || docxFile.exists()) && (docxFile.exists() || pdfFile.exists())) {
            val cachedText = if (txtFile.exists()) txtFile.readText() else ""
            if (cachedText.isNotBlank()) {
                editableText = cachedText
                currentDocx = docxFile
                currentPdf = pdfFile
                state = TranscriptState.Success(cachedText, docxFile, pdfFile)
                return@LaunchedEffect
            }
        }

        state = TranscriptState.Loading("Preparing audio file...")
        withContext(Dispatchers.IO) {
            val apiKeys = runCatching { SettingsStore(context).geminiApiKeys.first() }
                .getOrDefault(listOf(GeminiTranscriber.DEFAULT_API_KEY))
            val res = GeminiTranscriber.transcribe(
                context = context,
                source = sourcePath,
                apiKeys = apiKeys,
                onProgress = { msg, partial ->
                    state = TranscriptState.Loading(msg, partial)
                },
            )

            res.fold(
                onSuccess = { transcriptText ->
                    DocxWriter.write(transcriptText, docxFile, title)
                    PdfDocumentExporter.exportToPdf(cleanTitle, "", transcriptText, pdfFile)
                    txtFile.writeText(transcriptText)

                    // Google Photos-style: auto-push the finished transcript to Oracle cloud
                    launch {
                        CloudSyncManager.autoUploadTranscript(context, txtFile, cleanTitle)
                    }

                    editableText = transcriptText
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
                .padding(horizontal = 20.dp),
        ) {
            AppHeader(onBack)

            Spacer(Modifier.height(8.dp))
            Text(
                "Malayalam Transcript",
                style = MaterialTheme.typography.headlineMedium,
                color = TextPrimary,
            )
            Spacer(Modifier.height(4.dp))
            Text(
                title,
                style = MaterialTheme.typography.bodyMedium,
                color = TextSecondary,
            )

            Spacer(Modifier.height(16.dp))

            when (val s = state) {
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
                    Column(
                        modifier = Modifier
                            .weight(1f)
                            .fillMaxWidth()
                            .verticalScroll(rememberScrollState()),
                    ) {
                        Text(
                            "Editable Transcript",
                            style = MaterialTheme.typography.titleSmall,
                            color = TextSecondary,
                        )
                        Spacer(Modifier.height(8.dp))

                        OutlinedTextField(
                            value = editableText,
                            onValueChange = {
                                editableText = it
                                scope.launch(Dispatchers.IO) {
                                    currentDocx?.let { f -> DocxWriter.write(editableText, f, title) }
                                    currentPdf?.let { f ->
                                        PdfDocumentExporter.exportToPdf(title, "", editableText, f)
                                    }
                                }
                            },
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(320.dp),
                            textStyle = MaterialTheme.typography.bodyMedium.copy(color = TextPrimary, lineHeight = 22.sp),
                            colors = OutlinedTextFieldDefaults.colors(
                                focusedBorderColor = accent.base,
                                unfocusedBorderColor = Outline,
                            ),
                        )

                        Spacer(Modifier.height(16.dp))

                        // Action 1: Share PDF (Printing Press / WhatsApp)
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(14.dp))
                                .background(DownloadGreen.copy(alpha = 0.12f))
                                .border(1.dp, DownloadGreen.copy(alpha = 0.4f), RoundedCornerShape(14.dp))
                                .clickable {
                                    currentPdf?.let { f -> shareFile(context, f, "application/pdf") }
                                }
                                .padding(16.dp),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Icon(Icons.Outlined.PictureAsPdf, null, tint = DownloadGreen, modifier = Modifier.size(24.dp))
                            Spacer(Modifier.width(14.dp))
                            Column(Modifier.weight(1f)) {
                                Text("Share PDF to WhatsApp", style = MaterialTheme.typography.titleMedium, color = TextPrimary)
                                Text("Print-ready · Fonts locked · Never distorts", style = MaterialTheme.typography.bodySmall, color = TextSecondary)
                            }
                            Icon(Icons.Outlined.Share, null, tint = DownloadGreen, modifier = Modifier.size(20.dp))
                        }

                        Spacer(Modifier.height(12.dp))

                        // Action 2: Share DOCX (Editable Word/Docs)
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(14.dp))
                                .background(Surface)
                                .border(1.dp, Outline, RoundedCornerShape(14.dp))
                                .clickable {
                                    currentDocx?.let { f -> shareFile(context, f, "application/vnd.openxmlformats-officedocument.wordprocessingml.document") }
                                }
                                .padding(16.dp),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Icon(Icons.Outlined.Description, null, tint = accent.base, modifier = Modifier.size(24.dp))
                            Spacer(Modifier.width(14.dp))
                            Column(Modifier.weight(1f)) {
                                Text("Share Editable DOCX", style = MaterialTheme.typography.titleMedium, color = TextPrimary)
                                Text("Opens in Word / Google Docs for editing", style = MaterialTheme.typography.bodySmall, color = TextSecondary)
                            }
                            Icon(Icons.Outlined.Share, null, tint = accent.base, modifier = Modifier.size(20.dp))
                        }

                        Spacer(Modifier.height(12.dp))

                        // Action 3: Send to PC (Companion app over Wi-Fi)
                        var sendPcState by remember { mutableStateOf<Pair<Boolean, String>?>(null) }
                        LaunchedEffect(sendPcState?.first, sendPcState?.second) {
                            val st = sendPcState ?: return@LaunchedEffect
                            if (st.second.isNotBlank()) {
                                Toast.makeText(context, st.second, if (st.first) Toast.LENGTH_LONG else Toast.LENGTH_LONG).show()
                                sendPcState = Pair(st.first, "")
                            }
                        }
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(14.dp))
                                .background(ShareBlue.copy(alpha = 0.14f))
                                .border(1.dp, ShareBlue.copy(alpha = 0.45f), RoundedCornerShape(14.dp))
                                .clickable {
                                    scope.launch(Dispatchers.IO) {
                                        // Ensure the latest text is on disk before sending
                                        currentDocx?.let { } // no-op, txt is the source of truth
                                        val cleanTitle = AIRecorderStorage.sanitize(title).ifBlank { "Transcript" }
                                        val docsDir = File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOCUMENTS), "${AIRecorderStorage.transcripts}").apply { mkdirs() }
                                        val txtFile = File(docsDir, "$cleanTitle.txt")
                                        txtFile.writeText(editableText)

                                        val result = PCSyncSender.sendTranscriptToPC(context, txtFile)
                                        result.fold(
                                            onSuccess = { pcName ->
                                                sendPcState = Pair(true, "Sent to $pcName ✓ — open the Companion app on the PC to proofread.")
                                            },
                                            onFailure = { err ->
                                                sendPcState = Pair(false, err.message ?: "Send to PC failed")
                                            },
                                        )
                                    }
                                }
                                .padding(16.dp),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Icon(Icons.Outlined.Computer, null, tint = ShareBlue, modifier = Modifier.size(24.dp))
                            Spacer(Modifier.width(14.dp))
                            Column(Modifier.weight(1f)) {
                                Text("Send to PC for Proofread", style = MaterialTheme.typography.titleMedium, color = TextPrimary)
                                Text("Opens inAIRecorder Companion on your laptop (same Wi-Fi)", style = MaterialTheme.typography.bodySmall, color = TextSecondary)
                            }
                            Icon(Icons.AutoMirrored.Outlined.ArrowForward, null, tint = ShareBlue, modifier = Modifier.size(20.dp))
                        }

                        Spacer(Modifier.height(12.dp))

                        // Action 4: Copy all text
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(14.dp))
                                .background(Surface)
                                .border(1.dp, Outline, RoundedCornerShape(14.dp))
                                .clickable {
                                    clipboard.setText(AnnotatedString(editableText))
                                    Toast.makeText(context, "Transcript copied to clipboard", Toast.LENGTH_SHORT).show()
                                }
                                .padding(14.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.Center,
                        ) {
                            Icon(Icons.Outlined.ContentCopy, null, tint = TextSecondary, modifier = Modifier.size(18.dp))
                            Spacer(Modifier.width(8.dp))
                            Text("Copy Full Text", style = MaterialTheme.typography.bodyMedium, color = TextSecondary)
                        }

                        Spacer(Modifier.height(12.dp))

                        // Action 4: Re-transcribe fresh
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(14.dp))
                                .background(SurfaceElevated)
                                .clickable {
                                    retryTrigger++
                                }
                                .padding(12.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.Center,
                        ) {
                            Icon(Icons.Outlined.Refresh, null, tint = TextSecondary, modifier = Modifier.size(16.dp))
                            Spacer(Modifier.width(6.dp))
                            Text("Re-transcribe with Gemini API", style = MaterialTheme.typography.bodySmall, color = TextSecondary)
                        }

                        Spacer(Modifier.height(16.dp))

                        Spacer(Modifier.height(16.dp))
                    }
                }
            }

        }
    }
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
