package com.faithpoovathingal.airecorder.ui.navigation

import android.content.Context
import android.net.Uri
import android.provider.OpenableColumns
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.animation.AnimatedContentTransitionScope.SlideDirection
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.scaleIn
import androidx.compose.animation.scaleOut
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import com.faithpoovathingal.airecorder.R
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.navigation.NavType
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.rememberNavController
import androidx.navigation.navArgument
import com.faithpoovathingal.airecorder.ui.record.RecordScreenV2
import com.faithpoovathingal.airecorder.ui.transcript.TranscriptScreen
import com.faithpoovathingal.airecorder.ui.record.RecordingsHistoryScreen
import com.faithpoovathingal.airecorder.ui.audiosplit.AudioSplitScreen
import com.faithpoovathingal.airecorder.ui.audiosplit.SplitFilesScreen
import com.faithpoovathingal.airecorder.ui.audiosplit.AudioSplitViewModel
import com.faithpoovathingal.airecorder.ui.feature.SelectFeatureScreen
import com.faithpoovathingal.airecorder.ui.feature.SelectFeatureViewModel
import com.faithpoovathingal.airecorder.ui.home.HomeScreen
import com.faithpoovathingal.airecorder.ui.home.HomeViewModel
import com.faithpoovathingal.airecorder.ui.library.LibraryScreen
import com.faithpoovathingal.airecorder.ui.library.LibraryViewModel
import com.faithpoovathingal.airecorder.ui.result.ResultScreen
import com.faithpoovathingal.airecorder.ui.result.ResultViewModel
import androidx.compose.foundation.layout.Box
import com.faithpoovathingal.airecorder.ui.settings.SettingAboutScreen
import com.faithpoovathingal.airecorder.ui.settings.SettingFormatScreen
import com.faithpoovathingal.airecorder.ui.settings.SettingThemeScreen
import com.faithpoovathingal.airecorder.ui.settings.SettingsScreen
import com.faithpoovathingal.airecorder.ui.settings.SettingsViewModel
import androidx.compose.runtime.setValue
import com.faithpoovathingal.airecorder.ui.ocr.ScanOcrScreen
import com.faithpoovathingal.airecorder.ui.transcript.MergeTranscriptsDialog
import com.faithpoovathingal.airecorder.ui.update.UpdateDialog
import com.faithpoovathingal.airecorder.ui.update.UpdateViewModel
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import com.faithpoovathingal.airecorder.ui.split.SplitScreen
import com.faithpoovathingal.airecorder.ui.split.SplitViewModel
import com.faithpoovathingal.airecorder.ui.trim.TrimAudioScreen
import com.faithpoovathingal.airecorder.ui.trim.TrimAudioViewModel
import com.faithpoovathingal.airecorder.ui.trim.TrimFeature
import com.faithpoovathingal.airecorder.ui.youtube.YouTubeUrlScreen
import com.faithpoovathingal.airecorder.ui.youtube.YouTubeViewModel

private object Routes {
    const val HOME = "home"
    const val YOUTUBE = "youtube?lib={lib}&mode={mode}"
    const val RECORD = "record"
    const val RECORDINGS_HISTORY = "recordings_history"
    const val SPLIT_FILES = "split_files"
    const val SCAN_OCR = "scan_ocr"
    const val TRANSCRIPT = "transcript/{name}/{source}"
    const val LIBRARY = "library"
    const val SETTINGS = "settings"
    const val SETTINGS_VOCAL_FORMAT = "settings/vocal_format"
    const val SETTINGS_THEME = "settings/theme"
    const val SETTINGS_ABOUT = "settings/about"
    const val FEATURE = "feature/{name}/{source}"
    const val TRIM = "trim/{feature}/{name}/{source}"
    const val PROCESS = "process/{feature}/{name}/{source}/{start}/{end}/{engine}"
    const val AUDIO_SPLIT = "audiosplit/{name}/{source}/{start}/{end}"
    const val RESULT = "result/{feature}/{name}/{elapsed}?lib={lib}"
    fun youtube(lib: String = "", mode: String = "split") = "youtube?lib=${Uri.encode(lib)}&mode=${Uri.encode(mode)}"
    fun feature(name: String, source: String) = "feature/${Uri.encode(name)}/${Uri.encode(source)}"
    fun trim(feature: String, name: String, source: String) = "trim/$feature/${Uri.encode(name)}/${Uri.encode(source)}"
    fun process(feature: String, name: String, source: String, start: Long, end: Long, engine: String) =
        "process/$feature/${Uri.encode(name)}/${Uri.encode(source)}/$start/$end/$engine"
    fun audioSplit(name: String, source: String, start: Long, end: Long) =
        "audiosplit/${Uri.encode(name)}/${Uri.encode(source)}/$start/$end"
    fun result(feature: String, name: String, elapsedMs: Long, lib: String = "") =
        "result/$feature/${Uri.encode(name)}/$elapsedMs?lib=${Uri.encode(lib)}"
    fun record() = "record"
    fun recordingsHistory() = "recordings_history"
    fun splitFiles() = "split_files"
    fun transcript(name: String, source: String) = "transcript/${Uri.encode(name)}/${Uri.encode(source)}"
}

private fun findSavedTranscriptFile(title: String): java.io.File? {
    val clean = com.faithpoovathingal.airecorder.data.audio.AIRecorderStorage.sanitize(title).ifBlank { "Transcript" }
    val dir = java.io.File(
        android.os.Environment.getExternalStoragePublicDirectory(android.os.Environment.DIRECTORY_DOCUMENTS),
        com.faithpoovathingal.airecorder.data.audio.AIRecorderStorage.transcripts,
    )
    return java.io.File(dir, "$clean.txt").takeIf { it.exists() && it.length() > 0L }
}

// Open a kept library item: extractions reopen saved transcript if present, otherwise YouTube screen.
private fun openLibraryItem(navController: androidx.navigation.NavController, item: com.faithpoovathingal.airecorder.ui.home.RecentAudio) {
    when (item.type) {
        com.faithpoovathingal.airecorder.ui.home.ProcessType.EXTRACTION -> {
            val savedTxt = findSavedTranscriptFile(item.title)
            if (savedTxt != null) {
                navController.navigate(Routes.transcript(item.title, savedTxt.absolutePath))
            } else {
                navController.navigate(Routes.youtube(item.id))
            }
        }
        com.faithpoovathingal.airecorder.ui.home.ProcessType.TRANSCRIPT_DONE,
        com.faithpoovathingal.airecorder.ui.home.ProcessType.RECORDING,
        com.faithpoovathingal.airecorder.ui.home.ProcessType.MIUI_RECORDING -> {
            navController.navigate(Routes.transcript(item.title, item.filePath))
        }
        else -> navController.navigate(Routes.audioSplit(item.title, item.filePath, 0L, 0L))
    }
}

@Composable
fun AIRecorderNavHost(
    incomingAudio: Pair<String, String>? = null,
    onConsumeIncomingAudio: () -> Unit = {},
) {
    val navController = rememberNavController()
    LaunchedEffect(incomingAudio) {
        incomingAudio?.let { (name, source) ->
            navController.navigate(Routes.audioSplit(name, source, 0L, 0L))
            onConsumeIncomingAudio()
        }
    }
    val fluidEase = com.faithpoovathingal.airecorder.ui.theme.AirMotion.FluidEase
    val duration = com.faithpoovathingal.airecorder.ui.theme.AirMotion.ScreenDurationMs
    NavHost(
        navController = navController,
        startDestination = Routes.HOME,
        enterTransition = {
            slideIntoContainer(
                SlideDirection.Left,
                animationSpec = tween(duration, easing = fluidEase),
                initialOffset = { (it * 0.16f).toInt() },
            ) + scaleIn(
                initialScale = 0.965f,
                animationSpec = tween(duration, easing = fluidEase),
            ) + fadeIn(tween(duration - 60, easing = fluidEase))
        },
        exitTransition = {
            slideOutOfContainer(
                SlideDirection.Left,
                animationSpec = tween(duration, easing = fluidEase),
                targetOffset = { (it * 0.10f).toInt() },
            ) + scaleOut(
                targetScale = 0.975f,
                animationSpec = tween(duration, easing = fluidEase),
            ) + fadeOut(tween(duration - 80, easing = fluidEase))
        },
        popEnterTransition = {
            slideIntoContainer(
                SlideDirection.Right,
                animationSpec = tween(duration, easing = fluidEase),
                initialOffset = { (it * 0.10f).toInt() },
            ) + scaleIn(
                initialScale = 0.975f,
                animationSpec = tween(duration, easing = fluidEase),
            ) + fadeIn(tween(duration - 60, easing = fluidEase))
        },
        popExitTransition = {
            slideOutOfContainer(
                SlideDirection.Right,
                animationSpec = tween(duration, easing = fluidEase),
                targetOffset = { (it * 0.16f).toInt() },
            ) + scaleOut(
                targetScale = 0.965f,
                animationSpec = tween(duration, easing = fluidEase),
            ) + fadeOut(tween(duration - 80, easing = fluidEase))
        },
    ) {
        composable(Routes.HOME) {
            val context = LocalContext.current
            val homeViewModel: HomeViewModel = viewModel(factory = HomeViewModel.Factory)
            val recents by homeViewModel.recents.collectAsStateWithLifecycle()
            val syncStatus by homeViewModel.syncStatus.collectAsStateWithLifecycle()
            val picker = rememberLauncherForActivityResult(ActivityResultContracts.GetContent()) { uri ->
                uri?.let { navController.navigate(Routes.audioSplit(displayName(context, it), it.toString(), 0L, 0L)) }
            }
            val updateViewModel: UpdateViewModel = viewModel(factory = UpdateViewModel.Factory)
            val updateState by updateViewModel.state.collectAsStateWithLifecycle()
            val homeScope = androidx.compose.runtime.rememberCoroutineScope()
            var showHomeMergeDialog by androidx.compose.runtime.remember { androidx.compose.runtime.mutableStateOf(false) }
            val docsDir = androidx.compose.runtime.remember {
                java.io.File(
                    android.os.Environment.getExternalStoragePublicDirectory(android.os.Environment.DIRECTORY_DOCUMENTS),
                    com.faithpoovathingal.airecorder.data.audio.AIRecorderStorage.transcripts,
                ).apply { mkdirs() }
            }
            LaunchedEffect(Unit) { updateViewModel.autoCheck() }
            Box {
                HomeScreen(
                    recents = recents,
                    syncStatus = syncStatus,
                    onRefreshSync = homeViewModel::refresh,
                    onRecordInterview = { navController.navigate(Routes.record()) },
                    onChooseFile = { picker.launch("audio/*") },
                    onYouTubeUrl = { navController.navigate(Routes.youtube(mode = "split")) },
                    onYouTubeTranscribe = { navController.navigate(Routes.youtube(mode = "transcribe")) },
                    onScanOcr = { navController.navigate(Routes.SCAN_OCR) },
                    onMergeDocs = { showHomeMergeDialog = true },
                    onOpenLibrary = { navController.navigate(Routes.recordingsHistory()) },
                    onOpenSplits = { navController.navigate(Routes.splitFiles()) },
                    onOpenSettings = { navController.navigate(Routes.SETTINGS) },
                    onRecentClick = { openLibraryItem(navController, it) },
                    onRecentDelete = { homeViewModel.delete(it) },
                    onRecentRename = { item, newName ->
                        homeViewModel.rename(item, newName) { _, msg ->
                            android.widget.Toast.makeText(context, msg, android.widget.Toast.LENGTH_SHORT).show()
                        }
                    },
                )
                if (showHomeMergeDialog) {
                    MergeTranscriptsDialog(
                        docsDir = docsDir,
                        onDismiss = { showHomeMergeDialog = false },
                        onMerge = { selectedFiles, mergedTitle ->
                            showHomeMergeDialog = false
                            homeScope.launch {
                                val (safeName, mTxt) = withContext(Dispatchers.IO) {
                                    val combined = selectedFiles.joinToString("\n\n---\n\n") { f ->
                                        "## ${f.nameWithoutExtension}\n\n${f.readText().trim()}"
                                    }
                                    val name = com.faithpoovathingal.airecorder.data.audio.AIRecorderStorage
                                        .sanitize(mergedTitle).ifBlank { "Merged_Transcript" }
                                    val txt = java.io.File(docsDir, "$name.txt").apply { writeText(combined) }
                                    val docx = java.io.File(docsDir, "$name.docx")
                                    val pdf = java.io.File(docsDir, "$name.pdf")
                                    com.faithpoovathingal.airecorder.data.docx.DocxWriter.write(combined, docx, mergedTitle)
                                    com.faithpoovathingal.airecorder.data.pdf.PdfDocumentExporter.exportToPdf(name, "", combined, pdf)
                                    com.faithpoovathingal.airecorder.data.cloudsync.CloudSyncManager.autoUploadTranscript(context, txt, name)
                                    Pair(name, txt)
                                }
                                android.widget.Toast.makeText(context, "Merged ${selectedFiles.size} documents ✓", android.widget.Toast.LENGTH_SHORT).show()
                                homeViewModel.refresh()
                                navController.navigate(Routes.transcript(safeName, mTxt.absolutePath))
                            }
                        },
                    )
                }
                UpdateDialog(
                    state = updateState,
                    onUpdate = updateViewModel::update,
                    onLater = updateViewModel::later,
                    onProceedInstall = updateViewModel::proceedInstall,
                    onOpenInstallSettings = updateViewModel::openInstallSettings,
                    onCancelDownload = updateViewModel::cancelDownload,
                    onDismiss = updateViewModel::dismiss,
                )
            }
        }
        composable(Routes.SCAN_OCR) {
            ScanOcrScreen(
                onBack = navController::popBackStack,
                onExtracted = { title, txtPath ->
                    navController.popBackStack()
                    navController.navigate(Routes.transcript(title, txtPath))
                },
            )
        }
        composable(Routes.SETTINGS) {
            val viewModel: SettingsViewModel = viewModel(factory = SettingsViewModel.Factory)
            val state by viewModel.uiState.collectAsStateWithLifecycle()
            SettingsScreen(
                uiState = state,
                onBack = navController::popBackStack,
                onOpenTheme = { navController.navigate(Routes.SETTINGS_THEME) },
                onOpenAbout = { navController.navigate(Routes.SETTINGS_ABOUT) },
                onSelectThemeMode = viewModel::setThemeMode,
                onSelectRecordQuality = viewModel::setRecordQuality,
                onToggleAutoPause = viewModel::setAutoPauseOnCall,
                onSaveApiKeys = viewModel::setGeminiApiKeys,
                onSaveCloudSync = viewModel::setCloudSyncConfig,
                onSelectLanguage = viewModel::setAppLanguage,
            )
        }
        composable(Routes.SETTINGS_ABOUT) {
            val updateViewModel: UpdateViewModel = viewModel(factory = UpdateViewModel.Factory)
            val updateState by updateViewModel.state.collectAsStateWithLifecycle()
            SettingAboutScreen(
                updateState = updateState,
                onCheck = updateViewModel::checkNow,
                onUpdate = updateViewModel::update,
                onLater = updateViewModel::later,
                onProceedInstall = updateViewModel::proceedInstall,
                onOpenInstallSettings = updateViewModel::openInstallSettings,
                onCancelDownload = updateViewModel::cancelDownload,
                onDismissUpdate = updateViewModel::dismiss,
                onBack = navController::popBackStack,
            )
        }
        composable(Routes.SETTINGS_THEME) {
            val viewModel: SettingsViewModel = viewModel(factory = SettingsViewModel.Factory)
            val state by viewModel.uiState.collectAsStateWithLifecycle()
            SettingThemeScreen(
                selected = state.accent,
                onBack = navController::popBackStack,
                onSelect = viewModel::setAccent,
            )
        }
        composable(Routes.SETTINGS_VOCAL_FORMAT) {
            val viewModel: SettingsViewModel = viewModel(factory = SettingsViewModel.Factory)
            val state by viewModel.uiState.collectAsStateWithLifecycle()
            SettingFormatScreen(
                title = stringResource(R.string.settings_vocal_format_title),
                description = stringResource(R.string.settings_vocal_format_desc),
                selected = state.vocalFormat,
                onBack = navController::popBackStack,
                onSelect = viewModel::setVocalFormat,
            )
        }
        composable(
            Routes.YOUTUBE,
            arguments = listOf(
                navArgument("lib") { type = NavType.StringType; defaultValue = "" },
                navArgument("mode") { type = NavType.StringType; defaultValue = "split" },
            ),
        ) { entry ->
            val lib = entry.arguments?.getString("lib").orEmpty()
            val mode = entry.arguments?.getString("mode").orEmpty()
            val viewModel: YouTubeViewModel = viewModel(factory = YouTubeViewModel.factory(lib))
            val state by viewModel.uiState.collectAsStateWithLifecycle()
            YouTubeUrlScreen(
                uiState = state,
                onBack = navController::popBackStack,
                onUrlChange = viewModel::onUrlChange,
                onExtract = viewModel::onExtract,
                onContinue = {
                    state.result?.let {
                        if (mode == "transcribe") {
                            navController.navigate(Routes.transcript(it.title, it.localPath))
                        } else {
                            navController.navigate(Routes.audioSplit(it.title, it.localPath, 0L, 0L))
                        }
                    }
                },
                onClearResult = viewModel::onClearResult,
                onPlayPause = viewModel::onPlayPause,
                onSeek = viewModel::onSeek,
                onDownload = viewModel::onDownload,
                onMessageShown = viewModel::onMessageShown,
                onClearRecents = viewModel::onClearRecents,
                onOpenLink = { link ->
                    val savedTxt = if (mode == "transcribe") findSavedTranscriptFile(link.title) else null
                    if (savedTxt != null) {
                        navController.navigate(Routes.transcript(link.title, savedTxt.absolutePath))
                    } else {
                        viewModel.onOpenLink(link)
                    }
                },
            )
        }
        composable(Routes.LIBRARY) {
            val viewModel: LibraryViewModel = viewModel(factory = LibraryViewModel.Factory)
            val state by viewModel.uiState.collectAsStateWithLifecycle()
            LibraryScreen(
                uiState = state,
                onBack = navController::popBackStack,
                onItemClick = { openLibraryItem(navController, it) },
                onStartSelection = viewModel::startSelection,
                onEnterSelection = viewModel::enterSelection,
                onToggle = viewModel::toggle,
                onSelectAll = viewModel::selectAll,
                onExitSelection = viewModel::exitSelection,
                onDeleteSelected = viewModel::deleteSelected,
                onClearAll = viewModel::clearAll,
                onSetExpiry = viewModel::setExpiry,
            )
        }
        composable(
            Routes.FEATURE,
            arguments = listOf(
                navArgument("name") { type = NavType.StringType },
                navArgument("source") { type = NavType.StringType },
            ),
        ) { entry ->
            val name = entry.arguments?.getString("name").orEmpty()
            val source = entry.arguments?.getString("source").orEmpty()
            val viewModel: SelectFeatureViewModel = viewModel(factory = SelectFeatureViewModel.factory(name, source))
            val state by viewModel.uiState.collectAsStateWithLifecycle()
            SelectFeatureScreen(
                uiState = state,
                onBack = navController::popBackStack,
                onPlayPause = viewModel::onPlayPause,
                onSplitVocals = { navController.navigate(Routes.trim(TrimFeature.VOCALS.key, name, source)) },
                onSplitAudio = { navController.navigate(Routes.trim(TrimFeature.AUDIO.key, name, source)) },
            )
        }
        composable(
            Routes.TRIM,
            arguments = listOf(
                navArgument("feature") { type = NavType.StringType },
                navArgument("name") { type = NavType.StringType },
                navArgument("source") { type = NavType.StringType },
            ),
        ) { entry ->
            val feature = entry.arguments?.getString("feature")
            val name = entry.arguments?.getString("name").orEmpty()
            val source = entry.arguments?.getString("source").orEmpty()
            val viewModel: TrimAudioViewModel =
                viewModel(factory = TrimAudioViewModel.factory(TrimFeature.from(feature), name, source))
            val state by viewModel.uiState.collectAsStateWithLifecycle()
            TrimAudioScreen(
                uiState = state,
                onBack = navController::popBackStack,
                onPlayPause = viewModel::onPlayPause,
                onRangeChange = viewModel::onRangeChange,
                onStartStep = viewModel::onStartStep,
                onEndStep = viewModel::onEndStep,
                onEngineChange = viewModel::onEngineChange,
                onProceed = {
                    if (state.feature == TrimFeature.AUDIO) {
                        navController.navigate(Routes.audioSplit(name, source, state.startMs, state.endMs))
                    } else {
                        navController.navigate(Routes.process(state.feature.key, name, source, state.startMs, state.endMs, state.engine.name.lowercase()))
                    }
                },
            )
        }
        composable(
            Routes.AUDIO_SPLIT,
            arguments = listOf(
                navArgument("name") { type = NavType.StringType },
                navArgument("source") { type = NavType.StringType },
                navArgument("start") { type = NavType.LongType },
                navArgument("end") { type = NavType.LongType },
            ),
        ) { entry ->
            val name = entry.arguments?.getString("name").orEmpty()
            val source = entry.arguments?.getString("source").orEmpty()
            val start = entry.arguments?.getLong("start") ?: 0L
            val end = entry.arguments?.getLong("end") ?: 0L
            val viewModel: AudioSplitViewModel = viewModel(factory = AudioSplitViewModel.factory(name, source, start, end))
            val state by viewModel.uiState.collectAsStateWithLifecycle()
            AudioSplitScreen(
                uiState = state,
                onBack = { navController.popBackStack(Routes.HOME, false) },
                onUnitChange = viewModel::onUnitChange,
                onStepUp = viewModel::stepUp,
                onStepDown = viewModel::stepDown,
                onPlayPause = viewModel::onPlayPause,
                onPlayClip = viewModel::onPlayClip,
                onSplit = viewModel::onSplit,
                onConsumeResult = viewModel::onConsumeResult,
                onTranscribe = { navController.navigate(Routes.transcript(name, source)) },
                onOpenSplits = { navController.navigate(Routes.splitFiles()) },
            )
        }
        composable(Routes.RECORD) {
            RecordScreenV2(
                onBack = navController::popBackStack,
                onTranscribe = { title, path -> navController.navigate(Routes.transcript(title, path)) },
                onSplit = { title, path -> navController.navigate(Routes.audioSplit(title, path, 0L, 0L)) },
                onOpenHistory = { navController.navigate(Routes.recordingsHistory()) },
            )
        }
        composable(Routes.RECORDINGS_HISTORY) {
            RecordingsHistoryScreen(
                onBack = navController::popBackStack,
                onTranscribe = { title, path -> navController.navigate(Routes.transcript(title, path)) },
                onSplit = { title, path -> navController.navigate(Routes.audioSplit(title, path, 0L, 0L)) },
                onOpenSplits = { navController.navigate(Routes.splitFiles()) },
            )
        }
        composable(Routes.SPLIT_FILES) {
            SplitFilesScreen(
                onBack = navController::popBackStack,
                onTranscribe = { title, path -> navController.navigate(Routes.transcript(title, path)) },
            )
        }
        composable(
            Routes.TRANSCRIPT,
            arguments = listOf(
                navArgument("name") { type = NavType.StringType },
                navArgument("source") { type = NavType.StringType },
            ),
        ) { entry ->
            val name = entry.arguments?.getString("name").orEmpty()
            val source = entry.arguments?.getString("source").orEmpty()
            TranscriptScreen(
                title = name,
                sourcePath = source,
                onBack = navController::popBackStack,
            )
        }
        composable(
            Routes.PROCESS,
            arguments = listOf(
                navArgument("feature") { type = NavType.StringType },
                navArgument("name") { type = NavType.StringType },
                navArgument("source") { type = NavType.StringType },
                navArgument("start") { type = NavType.LongType },
                navArgument("end") { type = NavType.LongType },
                navArgument("engine") { type = NavType.StringType },
            ),
        ) { entry ->
            val feature = TrimFeature.from(entry.arguments?.getString("feature"))
            val name = entry.arguments?.getString("name").orEmpty()
            val source = entry.arguments?.getString("source").orEmpty()
            val start = entry.arguments?.getLong("start") ?: 0L
            val end = entry.arguments?.getLong("end") ?: 0L
            val engine = entry.arguments?.getString("engine").orEmpty()
            val viewModel: SplitViewModel = viewModel(factory = SplitViewModel.factory(feature, source, start, end, engine, name))
            val state by viewModel.uiState.collectAsStateWithLifecycle()
            LaunchedEffect(state.isComplete) {
                if (state.isComplete) {
                    kotlinx.coroutines.delay(550) // let the bar settle on 100% before we leave
                    navController.navigate(Routes.result(feature.key, name, state.elapsedMs, state.libraryId)) {
                        popUpTo(Routes.PROCESS) { inclusive = true }
                    }
                }
            }
            LaunchedEffect(state.failed) {
                if (state.failed) navController.popBackStack()
            }
            SplitScreen(uiState = state, onCancel = { viewModel.cancel(); navController.popBackStack() })
        }
        composable(
            Routes.RESULT,
            arguments = listOf(
                navArgument("feature") { type = NavType.StringType },
                navArgument("name") { type = NavType.StringType },
                navArgument("elapsed") { type = NavType.LongType },
                navArgument("lib") { type = NavType.StringType; defaultValue = "" },
            ),
        ) { entry ->
            val name = entry.arguments?.getString("name").orEmpty()
            val elapsed = entry.arguments?.getLong("elapsed") ?: 0L
            val lib = entry.arguments?.getString("lib").orEmpty()
            val viewModel: ResultViewModel = viewModel(factory = ResultViewModel.factory(name, elapsed, lib))
            val state by viewModel.uiState.collectAsStateWithLifecycle()
            ResultScreen(
                uiState = state,
                onBack = navController::popBackStack,
                onPlayPause = viewModel::onPlayPause,
                onSeek = viewModel::onSeek,
                onSave = viewModel::onSave,
                onMessageShown = viewModel::onMessageShown,
            )
        }
    }
}

// Resolve a picked file's display name for the Select Feature screen
private fun displayName(context: Context, uri: Uri): String {
    val name = context.contentResolver
        .query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)
        ?.use { if (it.moveToFirst()) it.getString(0) else null }
    return name ?: "Audio"
}
