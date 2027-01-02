package com.faithpoovathingal.airecorder.ui.ocr

import android.net.Uri
import android.os.Environment
import android.provider.OpenableColumns
import android.widget.Toast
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
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.AutoAwesome
import androidx.compose.material.icons.outlined.Close
import androidx.compose.material.icons.outlined.DeleteSweep
import androidx.compose.material.icons.outlined.DocumentScanner
import androidx.compose.material.icons.outlined.Image
import androidx.compose.material.icons.outlined.PhotoCamera
import androidx.compose.material.icons.outlined.PictureAsPdf
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.core.content.FileProvider
import com.faithpoovathingal.airecorder.data.audio.AIRecorderStorage
import com.faithpoovathingal.airecorder.data.cloudsync.CloudSyncManager
import com.faithpoovathingal.airecorder.data.docx.DocxWriter
import com.faithpoovathingal.airecorder.data.pdf.PdfDocumentExporter
import com.faithpoovathingal.airecorder.data.gemini.GeminiOcrEngine
import com.faithpoovathingal.airecorder.data.settings.SettingsStore
import com.faithpoovathingal.airecorder.ui.components.AppHeader
import com.faithpoovathingal.airecorder.ui.theme.LocalAccent
import com.faithpoovathingal.airecorder.ui.theme.Outline
import com.faithpoovathingal.airecorder.ui.theme.Surface
import com.faithpoovathingal.airecorder.ui.theme.SurfaceElevated
import com.faithpoovathingal.airecorder.ui.theme.TextPrimary
import com.faithpoovathingal.airecorder.ui.theme.TextSecondary
import com.faithpoovathingal.airecorder.ui.theme.YouTubeRed
import com.faithpoovathingal.airecorder.ui.theme.groupedItemShape
import com.faithpoovathingal.airecorder.ui.theme.pressScale
import com.faithpoovathingal.airecorder.ui.theme.rememberPressMorphShape
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.runtime.collectAsState
import com.faithpoovathingal.airecorder.data.settings.AppLanguage
import java.io.File
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

@Composable
fun ScanOcrScreen(
    onBack: () -> Unit,
    onExtracted: (title: String, txtPath: String) -> Unit,
    modifier: Modifier = Modifier,
) {
    val context = LocalContext.current
    val accent = LocalAccent.current
    val scope = rememberCoroutineScope()

    val defaultTitle = remember {
        "Scan_" + SimpleDateFormat("ddMMM_HHmm", Locale.US).format(Date())
    }
    var docTitle by remember { mutableStateOf(defaultTitle) }
    val selectedImages = remember { mutableStateListOf<Uri>() }
    var selectedPdf by remember { mutableStateOf<Uri?>(null) }
    var pendingCameraUri by remember { mutableStateOf<Uri?>(null) }

    var isProcessing by remember { mutableStateOf(false) }
    var progressMsg by remember { mutableStateOf("") }
    var errorMsg by remember { mutableStateOf<String?>(null) }

    val cameraLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.TakePicture()
    ) { saved ->
        val uri = pendingCameraUri
        if (saved && uri != null) {
            selectedPdf = null
            selectedImages.add(uri)
            errorMsg = null
        }
    }

    val galleryLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.GetMultipleContents()
    ) { uris ->
        if (uris.isNotEmpty()) {
            selectedPdf = null
            selectedImages.addAll(uris)
            errorMsg = null
        }
    }

    val pdfLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.OpenDocument()
    ) { uri ->
        if (uri != null) {
            selectedImages.clear()
            selectedPdf = uri
            errorMsg = null
            val name = queryFileName(context, uri)?.substringBeforeLast('.')
            if (!name.isNullOrBlank()) docTitle = AIRecorderStorage.sanitize(name)
        }
    }

    fun launchCamera() {
        runCatching {
            val scanDir = File(context.cacheDir, "ocr_scans").apply { mkdirs() }
            val photoFile = File(scanDir, "page_${System.currentTimeMillis()}.jpg")
            val uri = FileProvider.getUriForFile(context, "${context.packageName}.fileprovider", photoFile)
            pendingCameraUri = uri
            cameraLauncher.launch(uri)
        }.onFailure { err ->
            Toast.makeText(context, "Could not open camera: ${err.message}", Toast.LENGTH_LONG).show()
        }
    }

    fun runOcr() {
        if (isProcessing) return
        val pdfUri = selectedPdf
        val imgList = selectedImages.toList()
        if (pdfUri == null && imgList.isEmpty()) {
            Toast.makeText(context, "Scan a page, pick images, or select a PDF first.", Toast.LENGTH_SHORT).show()
            return
        }
        isProcessing = true
        errorMsg = null
        progressMsg = "Preparing OCR…"
        scope.launch {
            val store = SettingsStore(context)
            val keys = runCatching { store.geminiApiKeys.first() }.getOrDefault(emptyList())
            val lang = runCatching { store.appLanguage.first() }.getOrDefault(com.faithpoovathingal.airecorder.data.settings.AppLanguage.MALAYALAM)
            val res = if (pdfUri != null) {
                GeminiOcrEngine.extractFromPdf(context, pdfUri, keys, lang) { msg -> progressMsg = msg }
            } else {
                GeminiOcrEngine.extractFromImages(context, imgList, keys, lang) { msg -> progressMsg = msg }
            }
            res.fold(
                onSuccess = { text ->
                    progressMsg = "Saving TXT, DOCX & PDF…"
                    val cleanTitle = AIRecorderStorage.sanitize(docTitle).ifBlank { defaultTitle }
                    val txtFile = withContext(Dispatchers.IO) {
                        val docsDir = File(
                            Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOCUMENTS),
                            AIRecorderStorage.transcripts,
                        ).apply { mkdirs() }
                        val tFile = File(docsDir, "$cleanTitle.txt").apply { writeText(text) }
                        val dFile = File(docsDir, "$cleanTitle.docx")
                        val pFile = File(docsDir, "$cleanTitle.pdf")
                        DocxWriter.write(text, dFile, cleanTitle)
                        PdfDocumentExporter.exportToPdf(cleanTitle, "", text, pFile)
                        tFile
                    }
                    launch { CloudSyncManager.autoUploadTranscript(context, txtFile, cleanTitle) }
                    isProcessing = false
                    progressMsg = ""
                    Toast.makeText(context, "OCR saved ✓", Toast.LENGTH_SHORT).show()
                    onExtracted(cleanTitle, txtFile.absolutePath)
                },
                onFailure = { err ->
                    isProcessing = false
                    progressMsg = ""
                    errorMsg = err.message ?: "OCR failed. Check your Gemini API key in Settings."
                },
            )
        }
    }

    Column(
        modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.background)
            .windowInsetsPadding(WindowInsets.systemBars)
            .padding(horizontal = 18.dp),
    ) {
        val appLanguage by remember(context) { SettingsStore(context).appLanguage }
            .collectAsState(initial = AppLanguage.MALAYALAM)
        val langShort = appLanguage.name.substringBefore(" (")

        AppHeader(onBack, title = "Scan & OCR")
        Spacer(Modifier.height(6.dp))

        // Borderless tonal title input
        OutlinedTextField(
            value = docTitle,
            onValueChange = { docTitle = it },
            placeholder = { Text("Document title", color = TextSecondary) },
            singleLine = true,
            enabled = !isProcessing,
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
            ),
        )
        Spacer(Modifier.height(10.dp))

        // Connected M3E 3-segment capture bar (zero wireframe borders)
        Row(
            Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(2.dp),
        ) {
            SourcePickCard(
                modifier = Modifier.weight(1f),
                icon = Icons.Outlined.PhotoCamera,
                label = "Camera",
                shape = groupedItemShape(0, 3, outer = 20.dp, inner = 6.dp),
                enabled = !isProcessing,
                onClick = ::launchCamera,
            )
            SourcePickCard(
                modifier = Modifier.weight(1f),
                icon = Icons.Outlined.Image,
                label = "Images",
                shape = groupedItemShape(1, 3, outer = 20.dp, inner = 6.dp),
                enabled = !isProcessing,
                onClick = { galleryLauncher.launch("image/*") },
            )
            SourcePickCard(
                modifier = Modifier.weight(1f),
                icon = Icons.Outlined.PictureAsPdf,
                label = "PDF",
                shape = groupedItemShape(2, 3, outer = 20.dp, inner = 6.dp),
                enabled = !isProcessing,
                onClick = { pdfLauncher.launch(arrayOf("application/pdf")) },
            )
        }

        Spacer(Modifier.height(14.dp))

        // Calm borderless tonal preview canvas
        Box(
            Modifier
                .weight(1f)
                .fillMaxWidth()
                .clip(RoundedCornerShape(28.dp))
                .background(Surface)
                .padding(18.dp),
        ) {
            when {
                selectedPdf != null -> {
                    val pdfUri = selectedPdf!!
                    val fileName = remember(pdfUri) { queryFileName(context, pdfUri) ?: "Selected document.pdf" }
                    Row(
                        Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Box(
                            Modifier
                                .size(44.dp)
                                .clip(RoundedCornerShape(12.dp))
                                .background(accent.base.copy(alpha = 0.14f)),
                            contentAlignment = Alignment.Center,
                        ) {
                            Icon(Icons.Outlined.PictureAsPdf, null, tint = accent.base, modifier = Modifier.size(22.dp))
                        }
                        Spacer(Modifier.width(12.dp))
                        Column(Modifier.weight(1f)) {
                            Text(fileName, style = MaterialTheme.typography.titleSmall, color = TextPrimary, maxLines = 2, overflow = TextOverflow.Ellipsis)
                            Text("All pages will be scanned in order", style = MaterialTheme.typography.bodySmall, color = TextSecondary)
                        }
                        IconButton(enabled = !isProcessing, onClick = { selectedPdf = null }) {
                            Icon(Icons.Outlined.Close, "Remove", tint = TextSecondary)
                        }
                    }
                }
                selectedImages.isNotEmpty() -> {
                    Column(Modifier.fillMaxSize()) {
                        Row(
                            Modifier.fillMaxWidth(),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Text(
                                "${selectedImages.size} page(s) queued",
                                style = MaterialTheme.typography.labelMedium,
                                color = TextSecondary,
                                modifier = Modifier.weight(1f),
                            )
                            IconButton(
                                enabled = !isProcessing,
                                onClick = { selectedImages.clear() },
                                modifier = Modifier.size(28.dp),
                            ) {
                                Icon(Icons.Outlined.DeleteSweep, "Clear all", tint = TextSecondary, modifier = Modifier.size(18.dp))
                            }
                        }
                        Spacer(Modifier.height(6.dp))
                        LazyColumn(
                            modifier = Modifier.weight(1f),
                            verticalArrangement = Arrangement.spacedBy(8.dp),
                        ) {
                            itemsIndexed(selectedImages) { idx, uri ->
                                val name = remember(uri) { queryFileName(context, uri) ?: "Page ${idx + 1}.jpg" }
                                Row(
                                    Modifier
                                        .fillMaxWidth()
                                        .clip(RoundedCornerShape(12.dp))
                                        .background(SurfaceElevated)
                                        .padding(horizontal = 12.dp, vertical = 10.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                ) {
                                    Text(
                                        "${idx + 1}",
                                        style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.Bold),
                                        color = accent.base,
                                        modifier = Modifier.width(24.dp),
                                    )
                                    Text(
                                        name,
                                        style = MaterialTheme.typography.bodyMedium,
                                        color = TextPrimary,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis,
                                        modifier = Modifier.weight(1f),
                                    )
                                    IconButton(
                                        enabled = !isProcessing,
                                        onClick = { selectedImages.removeAt(idx) },
                                        modifier = Modifier.size(28.dp),
                                    ) {
                                        Icon(Icons.Outlined.Close, "Remove page", tint = TextSecondary, modifier = Modifier.size(16.dp))
                                    }
                                }
                            }
                        }
                    }
                }
                else -> {
                    Column(
                        Modifier.fillMaxSize(),
                        verticalArrangement = Arrangement.Center,
                        horizontalAlignment = Alignment.CenterHorizontally,
                    ) {
                        Icon(
                            Icons.Outlined.DocumentScanner,
                            null,
                            tint = TextSecondary.copy(alpha = 0.55f),
                            modifier = Modifier.size(44.dp),
                        )
                        Spacer(Modifier.height(10.dp))
                        Text(
                            "Tap Camera to scan book pages,\nor pick Images / a scanned PDF.",
                            style = MaterialTheme.typography.bodyMedium,
                            color = TextSecondary,
                        )
                    }
                }
            }
        }

        if (isProcessing && progressMsg.isNotBlank()) {
            Spacer(Modifier.height(10.dp))
            Row(
                Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(12.dp))
                    .background(accent.base.copy(alpha = 0.12f))
                    .padding(horizontal = 14.dp, vertical = 10.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                CircularProgressIndicator(
                    modifier = Modifier.size(18.dp),
                    strokeWidth = 2.dp,
                    color = accent.base,
                )
                Spacer(Modifier.width(12.dp))
                Text(progressMsg, style = MaterialTheme.typography.bodySmall, color = TextPrimary)
            }
        }

        errorMsg?.let { err ->
            Spacer(Modifier.height(10.dp))
            Text(
                err,
                style = MaterialTheme.typography.bodySmall,
                color = YouTubeRed,
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(12.dp))
                    .background(YouTubeRed.copy(alpha = 0.10f))
                    .padding(12.dp),
            )
        }

        Spacer(Modifier.height(14.dp))
        val ocrInt = remember { MutableInteractionSource() }
        val ocrEnabled = !isProcessing && (selectedPdf != null || selectedImages.isNotEmpty())
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .height(56.dp)
                .pressScale(ocrInt, 0.96f)
                .clip(rememberPressMorphShape(ocrInt, 28.dp, 14.dp))
                .background(if (ocrEnabled) accent.base else Surface)
                .clickable(interactionSource = ocrInt, indication = null, enabled = ocrEnabled, onClick = ::runOcr),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.Center,
        ) {
            Icon(Icons.Outlined.AutoAwesome, null, tint = if (ocrEnabled) accent.onAccent else TextSecondary.copy(alpha = 0.5f), modifier = Modifier.size(19.dp))
            Spacer(Modifier.width(8.dp))
            Text(
                if (isProcessing) "Scanning…" else "Extract $langShort Text",
                style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.SemiBold),
                color = if (ocrEnabled) accent.onAccent else TextSecondary.copy(alpha = 0.5f),
            )
        }
        Spacer(Modifier.height(16.dp))
    }
}

@Composable
private fun SourcePickCard(
    icon: ImageVector,
    label: String,
    shape: androidx.compose.ui.graphics.Shape,
    enabled: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val accent = LocalAccent.current
    val intSrc = remember { MutableInteractionSource() }
    Column(
        modifier
            .pressScale(intSrc, 0.94f)
            .clip(shape)
            .background(Surface)
            .clickable(interactionSource = intSrc, indication = null, enabled = enabled, onClick = onClick)
            .padding(vertical = 15.dp, horizontal = 8.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Icon(icon, null, tint = accent.base, modifier = Modifier.size(22.dp))
        Spacer(Modifier.height(6.dp))
        Text(label, style = MaterialTheme.typography.labelMedium, color = TextPrimary)
    }
}

private fun queryFileName(context: android.content.Context, uri: Uri): String? = runCatching {
    context.contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { c ->
        if (c.moveToFirst()) c.getString(0) else null
    }
}.getOrNull()
