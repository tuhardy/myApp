package com.focusassistant.app.ui

import android.app.DatePickerDialog
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.util.LruCache
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.ArrowBack
import androidx.compose.material.icons.outlined.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import com.focusassistant.app.data.MusicFiles
import com.focusassistant.app.domain.*
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.time.DayOfWeek
import java.time.LocalDate
import java.time.ZoneId
import java.time.temporal.TemporalAdjusters
import kotlin.math.abs

internal enum class MusicTab(val label: String) { RECOMMEND("推荐"), PLAYLISTS("歌单"), SONGS("歌曲"), HISTORY("回顾") }

/** 只保存界面状态；真实曲库、歌单和收听记录不由这里伪造或写入。 */
internal class MusicUiState {
    var tab by mutableStateOf(MusicTab.RECOMMEND)
    var query by mutableStateOf("")
    var selectedTrackId by mutableStateOf<String?>(null)
    var playing by mutableStateOf(false)
    var playback by mutableStateOf(MusicPlaybackSnapshot())
    var playerOpen by mutableStateOf(false)
    var playlistId by mutableStateOf<String?>(null)
    var period by mutableStateOf(Period.WEEK)
    var anchor by mutableStateOf(LocalDate.now())
    var rankLimit by mutableIntStateOf(MUSIC_RANK_PAGE)
    var featuredOffset by mutableIntStateOf(0)
    fun resetHistory() { rankLimit = MUSIC_RANK_PAGE }
}

private const val MUSIC_RANK_PAGE = 10
private const val MUSIC_PICKER_YEARS = 12
private const val MUSIC_MIN_YEAR = 1900
private const val MUSIC_MAX_YEAR = 2100

// 与浏览器 music-* 样式一致：音乐页使用更明亮的播放橙和独立的灰阶。
private val MusicOrange = Color(0xFFED805B)
private val MusicAccentInk = Color(0xFF9B4A30)
private val MusicAccentSoft = Color(0xFFFFF0E9)
internal val MusicMuted = Color(0xFF71767D)
private val MusicSurface = Color(0xFFF5F6F7)
internal val MusicLine = Color(0xFFE7E9EC)
private val MusicSongLine = Color(0xFFE7E9EC)
private val MusicCurrent = Color(0xFFFFF7F3)
private val MusicWaveIdle = Color(0xFFC5C9CE)

private val musicCoverBitmapCache = object : LruCache<String, Bitmap>(
    (Runtime.getRuntime().maxMemory() / 1024 / 16).toInt().coerceIn(4096, 16384)
) {
    override fun sizeOf(key: String, value: Bitmap): Int = (value.byteCount / 1024).coerceAtLeast(1)
}

private fun musicHeatColors(level: Int): Pair<Color, Color> = when (level) {
    1 -> Color(0xFFFFF0E9) to Ink
    2 -> Color(0xFFF8D0C0) to Ink
    3 -> Color(0xFFF1A183) to Ink
    4 -> Color(0xFFED805B) to Color(0xFF252729)
    else -> MusicSurface to Ink
}

internal data class MusicPlaylistActions(
    val create: () -> Unit = {},
    val edit: (MusicPlaylist) -> Unit = {},
    val delete: (MusicPlaylist) -> Unit = {},
    val save: (MusicPlaylist) -> Unit = {},
    val play: (List<MusicTrack>, MusicTrack) -> Unit = { _, _ -> },
    val addTrack: (MusicTrack) -> Unit = {}
)

private fun musicDurationText(seconds: Long): String {
    val minutes = (seconds.coerceAtLeast(0) + 30) / 60
    if (minutes < 60) return "$minutes 分钟"
    val rest = minutes % 60
    return "${minutes / 60} 小时${if (rest > 0) " $rest 分" else ""}"
}

private fun musicPeriodTitle(period: Period) = when (period) {
    Period.DAY -> "单日回顾"; Period.WEEK -> "每周回顾"; Period.MONTH -> "每月回顾"; Period.YEAR -> "年度回顾"
}
private fun musicCurrentName(period: Period) = when (period) {
    Period.DAY -> "今天"; Period.WEEK -> "本周"; Period.MONTH -> "本月"; Period.YEAR -> "今年"
}
private fun musicPeriodShort(period: Period) = when (period) {
    Period.DAY -> "日"; Period.WEEK -> "周"; Period.MONTH -> "月"; Period.YEAR -> "年"
}
private fun musicPreviousName(period: Period) = when (period) {
    Period.DAY -> "昨天"; Period.WEEK -> "上周"; Period.MONTH -> "上月"; Period.YEAR -> "去年"
}
private fun musicBeforeName(period: Period) = when (period) {
    Period.DAY -> "前一天"; Period.WEEK -> "前一周"; Period.MONTH -> "前一个月"; Period.YEAR -> "前一年"
}
private fun musicRangeLabel(period: Period, anchor: LocalDate): String {
    val (start, end) = Statistics.range(period, anchor)
    if (period == Period.DAY) return "${start.year}年${start.monthValue}月${start.dayOfMonth}日"
    if (period == Period.MONTH) return "${start.year}年${start.monthValue}月"
    if (period == Period.YEAR) return "${start.year}年"
    val last = end.minusDays(1)
    val endYear = if (last.year == start.year) "" else "${last.year}年"
    return "${start.year}年${start.monthValue}月${start.dayOfMonth}日–$endYear${last.monthValue}月${last.dayOfMonth}日"
}

@Composable
internal fun MusicScreen(
    tracks: List<MusicTrack>,
    listens: List<MusicListen>,
    playlists: List<MusicPlaylist>,
    state: MusicUiState,
    today: LocalDate,
    onMessage: (String) -> Unit = {},
    onAdd: () -> Unit = {},
    onPlay: (MusicTrack) -> Unit = {},
    onToggle: () -> Unit = {},
    onOpenPlayer: () -> Unit = {},
    onPrevious: () -> Unit = {},
    onNext: () -> Unit = {},
    onSeek: (Long) -> Unit = {},
    onMode: () -> Unit = {},
    onQueue: () -> Unit = {},
    onEdit: (MusicTrack) -> Unit = {},
    onViewSource: (MusicTrack) -> Unit = {},
    onDelete: (MusicTrack) -> Unit = {},
    playlistActions: MusicPlaylistActions = MusicPlaylistActions()
) {
    val current = tracks.find { it.id == state.selectedTrackId }
    if (state.playerOpen && current != null) {
        BackHandler { state.playerOpen = false }
        ImmersiveMusicPlayer(current, state, onBack = { state.playerOpen = false }, onEdit = { onEdit(current) },
            onViewSource = { onViewSource(current) }, onDelete = { onDelete(current) },
            onMode = onMode, onQueue = onQueue, onToggle = onToggle, onPrevious = onPrevious, onNext = onNext, onSeek = onSeek)
        return
    }
    val playlist = playlists.find { it.id == state.playlistId }
    BackHandler(enabled = playlist != null) { state.playlistId = null }
    Column(Modifier.fillMaxSize().background(Color.White)) {
        if (playlist != null) {
            PlaylistDetail(playlist, tracks, state.selectedTrackId, Modifier.weight(1f), playlistActions,
                onBack = { state.playlistId = null })
        } else {
            MusicHeader(state, onAdd)
            LazyColumn(Modifier.weight(1f), contentPadding = PaddingValues(start = 20.dp, end = 20.dp, bottom = 18.dp)) {
                when (state.tab) {
                    MusicTab.RECOMMEND -> item(key = "recommend") {
                        RecommendationPanel(tracks, listens, playlists, state, onPlay, onToggle, onOpenPlayer, onPrevious, onNext, onSeek)
                    }
                    MusicTab.PLAYLISTS -> item(key = "playlists") {
                        MusicSectionHeading("我的歌单", "${playlists.size} 个")
                        if (playlists.isEmpty()) EmptyCard("还没有本机歌单", "点击下面新建歌单，可从本机曲库选择歌曲，也可以先创建空歌单。")
                        else MusicPlaylistGrid(playlists, tracks, full = true) { state.playlistId = it.id }
                        OutlinedButton(onClick = playlistActions.create,
                            Modifier.fillMaxWidth().padding(top = 24.dp).heightIn(min = 52.dp),
                            shape = RoundedCornerShape(9.dp), border = BorderStroke(1.dp, TickIdle),
                            contentPadding = PaddingValues(12.dp)) {
                            Icon(Icons.Outlined.Add, null, Modifier.size(17.dp)); Spacer(Modifier.width(6.dp))
                            Text("新建歌单", fontSize = 12.sp)
                        }
                    }
                    MusicTab.SONGS -> {
                        val query = state.query.trim()
                        val filtered = tracks.filter { query.isEmpty() || "${it.title} ${it.artist}".contains(query, ignoreCase = true) }
                        item(key = "songs-heading") {
                            MusicSectionHeading("全部歌曲", if (query.isEmpty()) "${tracks.size} 首" else "${filtered.size} 首匹配")
                        }
                        if (filtered.isEmpty()) item(key = "songs-empty") {
                            EmptyCard(if (tracks.isEmpty()) "还没有本机歌曲" else "没有匹配的歌曲",
                                if (tracks.isEmpty()) "选择右上角「＋」，从共享目录批量导入 B 站缓存音频。" else "换个歌名或歌手试试。")
                        } else itemsIndexed(filtered, key = { _, track -> track.id }, contentType = { _, _ -> "song" }) { index, track ->
                            SongRow(track, current?.id == track.id, showDivider = index < filtered.lastIndex,
                                menuActions = listOf(
                                    MusicRowAction("添加到歌单") { playlistActions.addTrack(track) },
                                    MusicRowAction("编辑歌曲信息") { onEdit(track) },
                                    MusicRowAction("查看源文件夹") { onViewSource(track) },
                                    MusicRowAction("从曲库删除") { onDelete(track) },
                                ), onClick = { onPlay(track) })
                        }
                    }
                    MusicTab.HISTORY -> item(key = "history") {
                        MusicHistoryPanel(tracks, listens, state, today, onMessage, onPlay)
                    }
                }
                if (state.tab != MusicTab.HISTORY) item(key = "data-note") {
                    Text("本机曲库与真实收听记录 · 支持后台播放、进度拖动、队列编辑和歌曲信息修改",
                        color = MusicMuted, fontSize = 10.sp, lineHeight = 18.sp, textAlign = TextAlign.Center,
                        modifier = Modifier.fillMaxWidth().padding(top = 16.dp))
                }
            }
        }
        if (current != null) MiniPlayer(current, state, onToggle, onOpenPlayer)
    }
}

@Composable
private fun MusicHeader(state: MusicUiState, onAdd: () -> Unit) {
    Column(Modifier.fillMaxWidth().padding(start = 20.dp, end = 20.dp, top = 18.dp)) {
        Row(Modifier.fillMaxWidth().padding(bottom = 11.dp), verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                Text("今天，从一首喜欢的歌开始", color = MusicMuted, fontSize = 10.sp,
                    modifier = Modifier.padding(bottom = 3.dp))
                Text("声音馆.", fontSize = 24.sp, lineHeight = 32.sp, letterSpacing = (-0.8).sp, fontWeight = FontWeight.SemiBold)
            }
            IconButton(onClick = onAdd,
                Modifier.size(40.dp).clip(RoundedCornerShape(12.dp)).border(1.dp, MusicLine, RoundedCornerShape(12.dp)).background(Color.White)) {
                Icon(Icons.Outlined.Add, "导入 B 站音频", Modifier.size(17.dp), tint = Ink)
            }
        }
        BasicTextField(state.query, { state.query = it },
            Modifier.fillMaxWidth().height(40.dp).background(MusicSurface, RoundedCornerShape(12.dp)).padding(horizontal = 11.dp),
            singleLine = true, textStyle = TextStyle(color = Ink, fontSize = 12.sp), cursorBrush = SolidColor(MusicOrange),
            decorationBox = { innerTextField ->
                Row(Modifier.fillMaxSize(), verticalAlignment = Alignment.CenterVertically) {
                    Icon(Icons.Outlined.Search, null, Modifier.size(16.dp), tint = MusicMuted)
                    Spacer(Modifier.width(8.dp))
                    Box(Modifier.weight(1f)) {
                        if (state.query.isEmpty()) Text("搜索歌名或歌手", color = MusicMuted, fontSize = 12.sp)
                        innerTextField()
                    }
                }
            })
        MusicTabs(state)
    }
}

@Composable
internal fun MusicSourceDialog(onDismiss: () -> Unit, onBind: () -> Unit, onOnce: () -> Unit) {
    Dialog(onDismissRequest = onDismiss) {
        Surface(Modifier.fillMaxWidth(), shape = RoundedCornerShape(18.dp), color = Color.White) {
            Column(Modifier.padding(20.dp)) {
                Text("手动复制，自动去重", fontSize = 19.sp, fontWeight = FontWeight.SemiBold)
                Text("1. 用手机文件管理器把 B 站整个 download 文件夹复制到共享目录，例如：\n内部存储/Music/专注助手/B站导入\n\n2. 在这里选择该共享目录。也支持直接放多个 c_数字 文件夹，或 av号/c_数字 结构。",
                    color = MusicMuted, fontSize = 12.sp, lineHeight = 20.sp, modifier = Modifier.padding(top = 10.dp))
                Text("选择“记住共享目录”后，下次点击「＋」会重新扫描并跳过已导入缓存；导入时还会按音频 SHA-256 去重。系统允许时会记住读写授权，只有主动选择“同时删除音乐源文件”才会删除源目录中的 audio.m4s 和 cover.jpg，不修改视频。无需 Shizuku，不读取其他应用的 Android/data。",
                    color = MusicMuted, fontSize = 11.sp, lineHeight = 18.sp, modifier = Modifier.padding(top = 10.dp, bottom = 16.dp))
                Button(onClick = onBind, Modifier.fillMaxWidth(), shape = RoundedCornerShape(9.dp),
                    colors = ButtonDefaults.buttonColors(containerColor = Ink, contentColor = Color.White)) {
                    Text("选择并记住共享目录")
                }
                OutlinedButton(onClick = onOnce, Modifier.fillMaxWidth().padding(top = 8.dp), shape = RoundedCornerShape(9.dp),
                    border = BorderStroke(1.dp, Line)) { Text("仅本次选择") }
                TextButton(onClick = onDismiss, Modifier.align(Alignment.End).padding(top = 4.dp)) { Text("取消") }
            }
        }
    }
}

@Composable
internal fun MusicSourceInfoDialog(path: String, onCopy: () -> Unit, onDismiss: () -> Unit) {
    AlertDialog(onDismissRequest = onDismiss, containerColor = Color.White,
        title = { Text("源文件夹", fontSize = 22.sp, fontWeight = FontWeight.SemiBold) }, text = {
            Column(Modifier.heightIn(max = 420.dp).verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Text(if (path.isBlank()) "还没有关联到源目录。请通过右上角「＋」重新绑定包含该歌曲的共享目录后重试。" else path,
                    color = if (path.isBlank()) MusicMuted else Ink, fontSize = 13.sp, lineHeight = 21.sp)
                Text("如果文件管理器没有自动打开，请按此路径手动查找。源文件与已导入的应用内副本互不影响；在文件管理器中删除源文件不会删除曲库歌曲。",
                    color = MusicMuted, fontSize = 11.sp, lineHeight = 18.sp)
            }
        }, confirmButton = { TextButton(onClick = onCopy, enabled = path.isNotBlank()) { Text("复制路径") } },
        dismissButton = { TextButton(onClick = onDismiss) { Text("关闭") } })
}

@Composable
internal fun MusicDeleteDialog(track: MusicTrack, busy: Boolean, onDismiss: () -> Unit, onConfirm: (Boolean) -> Unit) {
    var deleteSource by remember(track.id) { mutableStateOf(false) }
    val canDeleteSource = track.sourceTreeUri.isNotBlank() || track.sourceCid > 0
    AlertDialog(onDismissRequest = { if (!busy) onDismiss() }, containerColor = Color.White,
        title = { Text("从曲库删除「${track.title}」？", fontSize = 20.sp, fontWeight = FontWeight.SemiBold) }, text = {
            Column(Modifier.heightIn(max = 480.dp).verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Text("将删除应用内保存的音频和封面，并清理相关歌单、播放队列和收听记录。此操作无法撤销。", fontSize = 12.sp, lineHeight = 20.sp)
                if (track.sourcePathLabel.isNotBlank()) Text("源目录\n${track.sourcePathLabel}", color = MusicMuted, fontSize = 11.sp, lineHeight = 18.sp)
                Row(Modifier.fillMaxWidth().heightIn(min = 48.dp).toggleable(deleteSource, enabled = canDeleteSource && !busy,
                    role = Role.Checkbox, onValueChange = { deleteSource = it }), verticalAlignment = Alignment.CenterVertically) {
                    Checkbox(deleteSource, null, enabled = canDeleteSource && !busy)
                    Text("同时删除音乐源文件", Modifier.weight(1f), fontSize = 13.sp, fontWeight = FontWeight.SemiBold,
                        color = if (canDeleteSource) Ink else MusicMuted)
                }
                Text(if (canDeleteSource) "仅删除源目录中的 audio.m4s 和 cover.jpg，不删除视频及其他 B 站缓存。不勾选时，下次扫描仍可重新导入。"
                    else "这首歌曲没有可用的来源信息，只能删除应用内副本。", color = MusicMuted, fontSize = 11.sp, lineHeight = 18.sp)
            }
        }, confirmButton = {
            TextButton(enabled = !busy, onClick = { onConfirm(deleteSource) }, colors = ButtonDefaults.textButtonColors(contentColor = AccentDark)) {
                Text(if (busy) "正在删除…" else "从曲库删除")
            }
        }, dismissButton = { TextButton(enabled = !busy, onClick = onDismiss) { Text("取消") } })
}

private class MusicImportDraft(candidate: MusicImportCandidate) {
    val sourceId = candidate.sourceId
    val directoryName = candidate.directoryName
    val durationSeconds = candidate.durationSeconds
    val fileBytes = candidate.fileBytes
    val hasCover = candidate.hasCover
    val error = candidate.error
    var selected by mutableStateOf(error.isEmpty())
    var title by mutableStateOf(candidate.title)
    var artist by mutableStateOf(candidate.artist)
}

@Composable
internal fun MusicImportDialog(candidates: List<MusicImportCandidate>, busy: Boolean,
    directoryLabel: String = "", skipped: Int = 0, onReselect: () -> Unit = {},
    onUnbind: (() -> Unit)? = null, onOpenSource: (() -> Unit)? = null, onDismiss: () -> Unit,
    onConfirm: (List<MusicImportRequest>) -> Unit) {
    val drafts = remember(candidates) { candidates.map(::MusicImportDraft) }
    val selected = drafts.filter { it.selected && it.error.isEmpty() }
    Dialog(onDismissRequest = { if (!busy) onDismiss() }) {
        Surface(Modifier.fillMaxWidth(), shape = RoundedCornerShape(18.dp), color = Color.White) {
            Column(Modifier.padding(20.dp)) {
                Text("导入 B 站音频", fontSize = 19.sp, fontWeight = FontWeight.SemiBold)
                Text("只复制 audio.m4s 和本地 cover.jpg；不会读取视频、弹幕或远程资源。",
                    color = MusicMuted, fontSize = 11.sp, lineHeight = 18.sp, modifier = Modifier.padding(top = 6.dp))
                Text(if (directoryLabel.isEmpty()) "本次选择的目录不会记住" else directoryLabel,
                    Modifier.fillMaxWidth().padding(top = 5.dp), color = MusicMuted, fontSize = 10.sp, maxLines = 2, overflow = TextOverflow.Ellipsis)
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.End, verticalAlignment = Alignment.CenterVertically) {
                    if (onOpenSource != null) TextButton(onClick = onOpenSource, enabled = !busy, contentPadding = PaddingValues(horizontal = 7.dp)) {
                        Text("打开源目录", fontSize = 11.sp)
                    }
                    TextButton(onClick = onReselect, enabled = !busy, contentPadding = PaddingValues(horizontal = 7.dp)) {
                        Text(if (directoryLabel.isEmpty()) "重选" else "更换", fontSize = 11.sp)
                    }
                    if (onUnbind != null) TextButton(onClick = onUnbind, enabled = !busy, contentPadding = PaddingValues(horizontal = 7.dp)) {
                        Text("解绑", fontSize = 11.sp)
                    }
                }
                if (skipped > 0) Text("已自动跳过 $skipped 个已导入缓存；写入前仍会校验音频 SHA-256。",
                    color = AccentDark, fontSize = 11.sp, lineHeight = 17.sp, modifier = Modifier.padding(bottom = 10.dp))
                else Spacer(Modifier.height(4.dp))
                LazyColumn(Modifier.heightIn(max = 430.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    if (drafts.isEmpty()) item(key = "empty") {
                        EmptyCard("没有可导入的新音频", if (skipped > 0) "所选目录中的缓存均已在曲库中，可以直接取消。"
                            else "请确认整个 download 或 c_数字 缓存文件夹已复制到所选共享目录。")
                    }
                    items(drafts.size, key = { drafts[it].sourceId }) { index ->
                        val draft = drafts[index]
                        Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(11.dp)).background(MusicSurface).padding(11.dp)) {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Checkbox(draft.selected, { draft.selected = it }, enabled = !busy && draft.error.isEmpty())
                                Column(Modifier.weight(1f)) {
                                    Text("目录 ${draft.directoryName} · ${clockText(draft.durationSeconds)}", fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
                                    Text("${musicFileSize(draft.fileBytes)}${if (draft.hasCover) " · 含本地封面" else ""}",
                                        color = MusicMuted, fontSize = 10.sp, modifier = Modifier.padding(top = 3.dp))
                                }
                            }
                            if (draft.error.isNotEmpty()) Text(draft.error, color = AccentDark, fontSize = 11.sp,
                                modifier = Modifier.padding(start = 12.dp, top = 4.dp))
                            else {
                                MusicImportField("歌名", draft.title, !busy) { draft.title = it }
                                MusicImportField("歌手", draft.artist, !busy, "未知歌手") { draft.artist = it }
                            }
                        }
                    }
                }
                Row(Modifier.fillMaxWidth().padding(top = 16.dp), horizontalArrangement = Arrangement.End,
                    verticalAlignment = Alignment.CenterVertically) {
                    TextButton(onClick = onDismiss, enabled = !busy) { Text("取消") }
                    Spacer(Modifier.width(6.dp))
                    Button(onClick = { onConfirm(selected.map { MusicImportRequest(it.sourceId, it.title, it.artist) }) },
                        enabled = !busy && selected.isNotEmpty(), shape = RoundedCornerShape(9.dp),
                        colors = ButtonDefaults.buttonColors(containerColor = Ink, contentColor = Color.White)) {
                        Text(if (busy) "正在导入…" else "导入 ${selected.size} 首")
                    }
                }
            }
        }
    }
}

@Composable
private fun MusicImportField(label: String, value: String, enabled: Boolean, placeholder: String = "", modifier: Modifier = Modifier, onChange: (String) -> Unit) {
    Text(label, color = MusicMuted, fontSize = 10.sp, modifier = Modifier.padding(start = 12.dp, top = 8.dp, bottom = 4.dp))
    BasicTextField(value, onChange, modifier.padding(horizontal = 12.dp).fillMaxWidth().height(40.dp)
        .background(Color.White, RoundedCornerShape(7.dp)).border(1.dp, MusicLine, RoundedCornerShape(7.dp)).padding(horizontal = 10.dp),
        enabled = enabled, singleLine = true, textStyle = TextStyle(color = Ink, fontSize = 12.sp), cursorBrush = SolidColor(Accent),
        decorationBox = { inner ->
            Box(Modifier.fillMaxSize(), contentAlignment = Alignment.CenterStart) {
                if (value.isEmpty() && placeholder.isNotEmpty()) Text(placeholder, color = MusicMuted, fontSize = 12.sp)
                inner()
            }
        })
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
internal fun MusicPlaylistEditorDialog(existing: MusicPlaylist?, tracks: List<MusicTrack>, initialTrackId: String? = null,
    busy: Boolean = false, onDismiss: () -> Unit, onConfirm: (String, List<String>) -> Unit) {
    var name by remember(existing?.id) { mutableStateOf(existing?.name.orEmpty()) }
    var query by remember(existing?.id) { mutableStateOf("") }
    val selected = remember(existing?.id) {
        mutableStateListOf<String>().also { ids ->
            existing?.trackIds?.let(ids::addAll)
            if (existing == null && initialTrackId != null && tracks.any { it.id == initialTrackId }) ids += initialTrackId
        }
    }
    val nameFocus = remember { FocusRequester() }
    ModalBottomSheet(onDismissRequest = { if (!busy) onDismiss() },
        sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true), containerColor = Color.White) {
        LaunchedEffect(Unit) { if (existing == null) nameFocus.requestFocus() }
        Column(Modifier.fillMaxWidth().padding(start = 20.dp, end = 20.dp, bottom = 22.dp)) {
            Text(if (existing == null) "创建歌单" else "编辑歌单", fontSize = 19.sp, fontWeight = FontWeight.SemiBold)
            Text("可只创建空歌单；歌曲按点选顺序加入，重复点选会取消。", color = MusicMuted, fontSize = 11.sp,
                lineHeight = 18.sp, modifier = Modifier.padding(top = 5.dp, bottom = 8.dp))
            MusicImportField("歌单名称", name, !busy, "1–30 个字符", Modifier.focusRequester(nameFocus)) { if (it.length <= MusicPlaylists.MAX_NAME) name = it }
            Row(Modifier.fillMaxWidth().padding(top = 14.dp, bottom = 7.dp), verticalAlignment = Alignment.CenterVertically) {
                Text("选择歌曲", fontSize = 14.sp, fontWeight = FontWeight.SemiBold, modifier = Modifier.weight(1f))
                Text("已选 ${selected.size} 首", color = AccentDark, fontSize = 11.sp)
            }
            BasicTextField(query, { query = it }, Modifier.fillMaxWidth().height(42.dp)
                .background(MusicSurface, RoundedCornerShape(8.dp)).padding(horizontal = 12.dp),
                singleLine = true, enabled = !busy, textStyle = TextStyle(color = Ink, fontSize = 13.sp), cursorBrush = SolidColor(Accent),
                decorationBox = { inner ->
                    Row(Modifier.fillMaxSize(), verticalAlignment = Alignment.CenterVertically) {
                        Icon(Icons.Outlined.Search, null, Modifier.size(17.dp), tint = MusicMuted)
                        Spacer(Modifier.width(8.dp)); Box(Modifier.weight(1f)) {
                            if (query.isEmpty()) Text("搜索歌名或歌手", color = MusicMuted, fontSize = 13.sp)
                            inner()
                        }
                    }
                })
            val filtered = tracks.filter { query.trim().isEmpty() || "${it.title} ${it.artist}".contains(query.trim(), ignoreCase = true) }
            LazyColumn(Modifier.heightIn(max = 360.dp).padding(top = 7.dp)) {
                if (filtered.isEmpty()) item { EmptyCard(if (tracks.isEmpty()) "曲库还没有歌曲" else "没有匹配的歌曲",
                    if (tracks.isEmpty()) "仍可先创建空歌单，导入歌曲后再添加。" else "换个关键词试试；当前选择会保留。") }
                filtered.forEach { track ->
                    item(key = track.id) {
                        Row(Modifier.fillMaxWidth().heightIn(min = 56.dp).clickable(enabled = !busy) {
                            if (!selected.remove(track.id)) selected += track.id
                        }, verticalAlignment = Alignment.CenterVertically) {
                            Checkbox(track.id in selected, { checked ->
                                if (checked) { if (track.id !in selected) selected += track.id } else selected.remove(track.id)
                            }, enabled = !busy)
                            TrackCoverArt(track, Modifier.size(36.dp), radius = 5.dp)
                            Column(Modifier.padding(start = 9.dp)) {
                                Text(track.title, fontSize = 13.sp, fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                Text(track.artist, color = MusicMuted, fontSize = 11.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                            }
                        }
                    }
                }
            }
            Row(Modifier.fillMaxWidth().padding(top = 14.dp), horizontalArrangement = Arrangement.spacedBy(9.dp)) {
                OutlinedButton(onClick = onDismiss, enabled = !busy, modifier = Modifier.weight(1f).height(46.dp),
                    shape = RoundedCornerShape(9.dp)) { Text("取消") }
                Button(onClick = { onConfirm(name, selected.toList()) }, enabled = !busy && name.isNotBlank(),
                    modifier = Modifier.weight(1f).height(46.dp), shape = RoundedCornerShape(9.dp)) {
                    Text(if (existing == null) "创建歌单" else "保存修改")
                }
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
internal fun MusicPlaylistPickerDialog(track: MusicTrack, playlists: List<MusicPlaylist>, onDismiss: () -> Unit,
    onCreate: () -> Unit, onSelect: (MusicPlaylist) -> Unit) {
    ModalBottomSheet(onDismissRequest = onDismiss, containerColor = Color.White) {
        Column(Modifier.fillMaxWidth().padding(start = 20.dp, end = 20.dp, bottom = 24.dp)) {
            Text("添加到歌单", fontSize = 19.sp, fontWeight = FontWeight.SemiBold)
            Text(track.title, color = MusicMuted, fontSize = 12.sp, maxLines = 1, overflow = TextOverflow.Ellipsis,
                modifier = Modifier.padding(top = 4.dp, bottom = 12.dp))
            if (playlists.isEmpty()) EmptyCard("还没有歌单", "先新建一个歌单，这首歌曲会自动加入。")
            else LazyColumn(Modifier.heightIn(max = 330.dp)) {
                playlists.forEach { playlist ->
                    val added = track.id in playlist.trackIds
                    item(key = playlist.id) {
                        Row(Modifier.fillMaxWidth().heightIn(min = 54.dp).clickable(enabled = !added) { onSelect(playlist) },
                            verticalAlignment = Alignment.CenterVertically) {
                            Column(Modifier.weight(1f)) {
                                Text(playlist.name, fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
                                Text("${playlist.trackIds.size} 首", color = MusicMuted, fontSize = 11.sp)
                            }
                            Text(if (added) "已添加" else "添加", color = if (added) MusicMuted else AccentDark, fontSize = 12.sp)
                        }
                        HorizontalDivider(color = MusicSongLine)
                    }
                }
            }
            OutlinedButton(onClick = onCreate, Modifier.fillMaxWidth().padding(top = 14.dp).height(46.dp), shape = RoundedCornerShape(9.dp)) {
                Icon(Icons.Outlined.Add, null, Modifier.size(17.dp)); Spacer(Modifier.width(5.dp)); Text("新建歌单并加入")
            }
        }
    }
}

private fun musicFileSize(bytes: Long): String = when {
    bytes >= 1024 * 1024 -> "${"%.1f".format(bytes / 1024.0 / 1024.0)} MB"
    bytes > 0 -> "${(bytes + 1023) / 1024} KB"
    else -> "大小未知"
}

@Composable
private fun MusicTabs(state: MusicUiState) {
    Row(Modifier.fillMaxWidth().padding(top = 10.dp).clip(RoundedCornerShape(12.dp))
        .background(MusicSurface).padding(3.dp), horizontalArrangement = Arrangement.spacedBy(3.dp)) {
        MusicTab.entries.forEach { tab ->
            val selected = state.tab == tab
            Box(Modifier.weight(1f).height(34.dp).clip(RoundedCornerShape(9.dp))
                .background(if (selected) Color.White else Color.Transparent)
                .clickable { state.tab = tab; state.playlistId = null }, contentAlignment = Alignment.Center) {
                Text(tab.label, color = if (selected) Ink else MusicMuted, fontSize = 11.sp,
                    fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Normal)
            }
        }
    }
}

@Composable
private fun RecommendationPanel(tracks: List<MusicTrack>, listens: List<MusicListen>, playlists: List<MusicPlaylist>, state: MusicUiState,
    onPlay: (MusicTrack) -> Unit, onToggle: () -> Unit, onOpenPlayer: () -> Unit,
    onPrevious: () -> Unit, onNext: () -> Unit, onSeek: (Long) -> Unit) {
    val current = tracks.find { it.id == state.selectedTrackId }
    if (current != null) CurrentPlaybackCard(current, state.playback, onOpenPlayer, onToggle, onPrevious, onNext, onSeek)
    else {
        val suggestion = MusicRecommendation.pick(tracks, listens)
        if (suggestion == null) EmptyCard("还没有本机歌曲", "导入后可在这里播放应用私有目录中的真实音频。", Modifier.padding(top = 16.dp))
        else SuggestedTrackCard(suggestion, onPlay)
    }

    MusicSectionHeading("为你精选", action = if (tracks.size > 6) "换一批" else null) {
        if (tracks.isNotEmpty()) state.featuredOffset = (state.featuredOffset + 6) % tracks.size
    }
    Text("从本机曲库与最近收听中挑选，左右滑动浏览", color = MusicMuted, fontSize = 9.sp,
        modifier = Modifier.padding(start = 1.dp, bottom = 9.dp))
    val byId = tracks.associateBy { it.id }
    val recentIds = listens.sortedByDescending { it.playedAt }.map { it.trackId }.distinct()
    val recentSet = recentIds.toSet()
    val ordered = recentIds.mapNotNull(byId::get) + tracks.filterNot { it.id in recentSet }
    val featured = List(minOf(6, ordered.size)) { index -> ordered[(state.featuredOffset + index) % ordered.size] }
    if (featured.isEmpty()) EmptyCard("曲库还是空的", "导入真实音频后，可在这里连续浏览，不会填入示例歌曲。")
    else FeaturedShelf(featured, recentSet, current?.id, onPlay)

    MusicSectionHeading("我的歌单", action = "全部") { state.tab = MusicTab.PLAYLISTS }
    if (playlists.isEmpty()) EmptyCard("还没有本机歌单", "在「歌单」页新建后，会显示在这里。")
    else MusicPlaylistGrid(playlists.take(3), tracks) { state.playlistId = it.id }
}

@Composable
private fun FeaturedShelf(tracks: List<MusicTrack>, recentIds: Set<String>, selectedId: String?, onPlay: (MusicTrack) -> Unit) {
    LazyRow(horizontalArrangement = Arrangement.spacedBy(10.dp), contentPadding = PaddingValues(end = 18.dp, bottom = 5.dp)) {
        itemsIndexed(tracks, key = { _, track -> track.id }) { _, track ->
            Column(Modifier.width(112.dp).clickable { onPlay(track) }
                .semantics { contentDescription = "播放精选歌曲 ${track.title}，${track.artist}" }) {
                Box {
                    TrackCoverArt(track, Modifier.size(112.dp), radius = 15.dp)
                    Box(Modifier.align(Alignment.BottomEnd).padding(7.dp).size(29.dp)
                        .clip(CircleShape).background(Color.White.copy(alpha = 0.94f)), contentAlignment = Alignment.Center) {
                        Icon(Icons.Outlined.PlayArrow, null, Modifier.size(14.dp), tint = Ink)
                    }
                    if (track.id == selectedId) Box(Modifier.matchParentSize().border(2.dp, MusicOrange, RoundedCornerShape(15.dp)))
                }
                Text(track.title, fontSize = 12.sp, fontWeight = FontWeight.SemiBold, maxLines = 1,
                    overflow = TextOverflow.Ellipsis, modifier = Modifier.padding(top = 7.dp))
                Text(track.artist, color = MusicMuted, fontSize = 10.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                Text(if (track.id in recentIds) "近期常听" else "本机曲库", color = MusicAccentInk, fontSize = 9.sp,
                    modifier = Modifier.padding(top = 2.dp))
            }
        }
    }
}

@Composable
private fun SuggestedTrackCard(suggestion: MusicSuggestion, onPlay: (MusicTrack) -> Unit) {
    val track = suggestion.track
    Column(Modifier.fillMaxWidth().padding(top = 16.dp).clip(RoundedCornerShape(20.dp))
        .border(1.dp, Color(0xFFF2E5DE), RoundedCornerShape(20.dp)).background(Color(0xFFFFF8F4)).padding(14.dp)) {
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            Box(Modifier.size(5.dp).clip(CircleShape).background(MusicOrange))
            Text(if (suggestion.personalized) "猜你喜欢" else "为你推荐", color = MusicAccentInk, fontSize = 10.sp,
                modifier = Modifier.padding(start = 6.dp).weight(1f))
            Text("点击歌曲开始播放", color = MusicMuted, fontSize = 9.sp)
        }
        Row(Modifier.fillMaxWidth().padding(top = 12.dp).clickable { onPlay(track) }, verticalAlignment = Alignment.CenterVertically) {
            TrackCoverArt(track, Modifier.size(104.dp), radius = 16.dp)
            Column(Modifier.weight(1f).padding(start = 13.dp)) {
                Text(track.title, fontSize = 20.sp, lineHeight = 25.sp, fontWeight = FontWeight.SemiBold,
                    maxLines = 1, overflow = TextOverflow.Ellipsis)
                Text(track.artist, color = MusicMuted, fontSize = 10.sp, maxLines = 1, overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.padding(top = 3.dp))
                FilledIconButton(onClick = { onPlay(track) }, Modifier.padding(top = 8.dp).size(40.dp), shape = CircleShape,
                    colors = IconButtonDefaults.filledIconButtonColors(containerColor = Ink, contentColor = Color.White)) {
                    Icon(Icons.Outlined.PlayArrow, "播放《${track.title}》", Modifier.size(16.dp))
                }
            }
        }
    }
}

@Composable
private fun CurrentPlaybackCard(track: MusicTrack, playback: MusicPlaybackSnapshot, onOpen: () -> Unit,
    onToggle: () -> Unit, onPrevious: () -> Unit, onNext: () -> Unit, onSeek: (Long) -> Unit) {
    Column(Modifier.fillMaxWidth().padding(top = 16.dp).clip(RoundedCornerShape(20.dp))
        .border(1.dp, Color(0xFFF2E5DE), RoundedCornerShape(20.dp)).background(Color(0xFFFFF8F4)).padding(14.dp)) {
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            Box(Modifier.size(5.dp).clip(CircleShape).background(MusicOrange))
            Text(if (playback.playing) "正在播放" else "继续播放", color = MusicAccentInk, fontSize = 10.sp,
                modifier = Modifier.padding(start = 6.dp).weight(1f))
            Text("打开完整播放器", color = MusicMuted, fontSize = 9.sp)
        }
        Row(Modifier.fillMaxWidth().padding(top = 12.dp).clickable(onClick = onOpen), verticalAlignment = Alignment.CenterVertically) {
            TrackCoverArt(track, Modifier.size(104.dp), radius = 16.dp)
            Column(Modifier.weight(1f).padding(start = 13.dp)) {
                Text(track.title, fontSize = 20.sp, lineHeight = 25.sp, fontWeight = FontWeight.SemiBold,
                    maxLines = 1, overflow = TextOverflow.Ellipsis)
                Text(track.artist, color = MusicMuted, fontSize = 10.sp, maxLines = 1, overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.padding(top = 3.dp))
                Row(Modifier.padding(top = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                    IconButton(onClick = onPrevious, Modifier.size(34.dp)) {
                        Icon(Icons.Outlined.SkipPrevious, "上一首", Modifier.size(17.dp), tint = MusicMuted)
                    }
                    FilledIconButton(onClick = onToggle, Modifier.size(40.dp), shape = CircleShape,
                        colors = IconButtonDefaults.filledIconButtonColors(containerColor = Ink, contentColor = Color.White)) {
                        Icon(if (playback.playing) Icons.Outlined.Pause else Icons.Outlined.PlayArrow,
                            if (playback.playing) "暂停" else "播放", Modifier.size(16.dp))
                    }
                    IconButton(onClick = onNext, Modifier.size(34.dp)) {
                        Icon(Icons.Outlined.SkipNext, "下一首", Modifier.size(17.dp), tint = MusicMuted)
                    }
                }
            }
        }
        MusicCompactProgress(playback, onSeek)
    }
}

@Composable
private fun MusicCompactProgress(playback: MusicPlaybackSnapshot, onSeek: (Long) -> Unit) {
    val duration = playback.durationMs.coerceAtLeast(0L)
    var dragging by remember(playback.trackId) { mutableStateOf<Float?>(null) }
    val value = dragging ?: playback.positionMs.toFloat().coerceIn(0f, duration.coerceAtLeast(1L).toFloat())
    Column(Modifier.fillMaxWidth().padding(top = 8.dp)) {
        Slider(value = value, onValueChange = { dragging = it },
            onValueChangeFinished = { dragging?.let { onSeek(it.toLong()) }; dragging = null },
            valueRange = 0f..duration.coerceAtLeast(1L).toFloat(), enabled = duration > 0,
            modifier = Modifier.fillMaxWidth().height(28.dp),
            colors = SliderDefaults.colors(thumbColor = MusicOrange, activeTrackColor = MusicOrange,
                inactiveTrackColor = Color(0xFFEADFD9), disabledThumbColor = MusicOrange.copy(alpha = 0.55f),
                disabledActiveTrackColor = MusicOrange.copy(alpha = 0.55f), disabledInactiveTrackColor = Color(0xFFEADFD9)))
        Row(Modifier.fillMaxWidth().offset(y = (-5).dp)) {
            Text(musicPositionText(dragging?.toLong() ?: playback.positionMs), Modifier.weight(1f), color = MusicMuted, fontSize = 9.sp)
            Text(musicPositionText(duration), color = MusicMuted, fontSize = 9.sp)
        }
    }
}

@Composable
private fun MusicSectionHeading(title: String, detail: String? = null, action: String? = null, modifier: Modifier = Modifier.fillMaxWidth(), onAction: (() -> Unit)? = null) {
    Row(modifier.padding(top = 16.dp, bottom = 9.dp), verticalAlignment = Alignment.CenterVertically) {
        Text(title, fontSize = 14.sp, fontWeight = FontWeight.SemiBold, modifier = Modifier.weight(1f).semantics { heading() })
        if (detail != null) Text(detail, color = MusicMuted, fontSize = 10.sp)
        if (action != null && onAction != null) TextButton(onClick = onAction, Modifier.height(32.dp),
            contentPadding = PaddingValues(0.dp)) { Text(action, color = MusicMuted, fontSize = 10.sp) }
    }
}

@Composable
private fun MusicPlaylistGrid(playlists: List<MusicPlaylist>, tracks: List<MusicTrack>, full: Boolean = false, onOpen: (MusicPlaylist) -> Unit) {
    val byId = tracks.associateBy { it.id }
    Column(Modifier.padding(top = if (full) 6.dp else 0.dp), verticalArrangement = Arrangement.spacedBy(if (full) 22.dp else 12.dp)) {
        playlists.chunked(3).forEach { row ->
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                row.forEach { playlist ->
                    Column(Modifier.weight(1f).clickable { onOpen(playlist) }.semantics { contentDescription = "歌单 ${playlist.name}，${playlist.trackIds.size} 首" }) {
                        PlaylistCoverArt(playlist, playlist.trackIds.mapNotNull(byId::get), Modifier.fillMaxWidth().aspectRatio(1f))
                        Text(playlist.name, fontSize = 11.sp, fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis,
                            modifier = Modifier.padding(top = 6.dp))
                        Text("${playlist.trackIds.size} 首", color = MusicMuted, fontSize = 9.sp)
                    }
                }
                repeat(3 - row.size) { Spacer(Modifier.weight(1f)) }
            }
        }
    }
}

@Composable
private fun PlaylistDetail(playlist: MusicPlaylist, tracks: List<MusicTrack>, selectedTrackId: String?, modifier: Modifier,
    actions: MusicPlaylistActions, onBack: () -> Unit) {
    val byId = tracks.associateBy { it.id }
    var orderedTrackIds by remember(playlist.id, playlist.trackIds) { mutableStateOf(playlist.trackIds) }
    val songs = orderedTrackIds.mapNotNull { byId[it] }
    val listState = rememberLazyListState()
    val saveOrder: (List<String>) -> Unit = { updated ->
        orderedTrackIds = updated
        actions.save(playlist.copy(trackIds = updated))
    }
    val reorder = rememberMusicReorderState(listState, songs.map { it.id }) { from, to ->
        saveOrder(MusicQueue.move(orderedTrackIds, from, to))
    }
    val listContentPadding = PaddingValues(start = 23.dp, end = 23.dp, top = 14.dp, bottom = 20.dp)
    Box(modifier.musicReorderContainer(reorder, songs.size > 1)) {
        LazyColumn(Modifier.fillMaxSize(), state = listState, contentPadding = listContentPadding) {
            item {
                Row(Modifier.fillMaxWidth().padding(bottom = 10.dp), verticalAlignment = Alignment.CenterVertically) {
                    IconButton(onClick = onBack, Modifier.size(44.dp).border(1.dp, Line, RoundedCornerShape(50))) {
                        Icon(Icons.AutoMirrored.Outlined.ArrowBack, "返回", Modifier.size(18.dp))
                    }
                    Text("歌单", fontSize = 18.sp, lineHeight = 27.sp, letterSpacing = (-0.3).sp,
                        fontWeight = FontWeight.SemiBold, modifier = Modifier.padding(start = 12.dp).weight(1f))
                    TextButton(onClick = { actions.edit(playlist) }) { Text("编辑", fontSize = 12.sp) }
                    IconButton(onClick = { actions.delete(playlist) }, Modifier.size(44.dp)) {
                        Icon(Icons.Outlined.DeleteOutline, "删除歌单", tint = MusicMuted, modifier = Modifier.size(19.dp))
                    }
                }
            }
            item {
                Column {
                    Row(Modifier.fillMaxWidth().padding(top = 14.dp, bottom = 22.dp), verticalAlignment = Alignment.CenterVertically) {
                        PlaylistCoverArt(playlist, songs, Modifier.size(108.dp), radius = 9.dp)
                        Column(Modifier.padding(start = 18.dp).weight(1f)) {
                            Text(playlist.name, fontSize = 23.sp, lineHeight = 31.sp, letterSpacing = (-0.5).sp, fontWeight = FontWeight.SemiBold)
                            Text("${songs.size} 首 · 本机歌单", color = MusicMuted, fontSize = 12.sp, modifier = Modifier.padding(top = 5.dp))
                            Button(onClick = { songs.firstOrNull()?.let { actions.play(songs, it) } }, enabled = songs.isNotEmpty(),
                                modifier = Modifier.padding(top = 13.dp).height(40.dp), shape = RoundedCornerShape(8.dp),
                                contentPadding = PaddingValues(horizontal = 14.dp, vertical = 7.dp)) {
                                Icon(Icons.Outlined.PlayArrow, null, Modifier.size(15.dp)); Spacer(Modifier.width(6.dp))
                                Text("播放全部", fontSize = 12.sp)
                            }
                        }
                    }
                    HorizontalDivider(color = MusicLine)
                }
            }
            item {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    MusicSectionHeading("歌单歌曲", if (songs.isEmpty()) "暂无歌曲" else "${songs.size} 首", modifier = Modifier.weight(1f))
                    TextButton(onClick = { actions.edit(playlist) }, Modifier.height(36.dp), contentPadding = PaddingValues(0.dp)) {
                        Icon(Icons.Outlined.Add, null, Modifier.size(15.dp)); Spacer(Modifier.width(3.dp)); Text("添加歌曲", fontSize = 11.sp)
                    }
                }
            }
            if (songs.isEmpty()) item { EmptyCard("这个歌单还没有歌曲", "点击「添加歌曲」从本机曲库选择，不会自动补入其他歌曲。") }
            else {
                itemsIndexed(songs, key = { _, track -> track.id }) { index, track ->
                    Column(Modifier.musicReorderItem(reorder, track.id, index)
                        .background(Color.White)) {
                        PlaylistTrackRow(track, track.id == selectedTrackId, index, songs.size, reorder,
                            onMove = { target -> saveOrder(MusicQueue.move(orderedTrackIds, index, target)) },
                            onRemove = { saveOrder(MusicQueue.remove(orderedTrackIds, index)) },
                            onClick = { actions.play(songs, track) })
                        if (index < songs.lastIndex) HorizontalDivider(color = MusicSongLine)
                    }
                }
                item {
                    Text("长按歌曲可拖动排序，更多操作在「···」中", Modifier.fillMaxWidth().padding(top = 12.dp),
                        color = MusicMuted, fontSize = 10.sp, lineHeight = 17.sp, textAlign = TextAlign.Center)
                }
            }
        }
        MusicReorderDragOverlay(reorder, listContentPadding) { id, index ->
            byId[id]?.let { track ->
                Column {
                    PlaylistTrackRow(track, track.id == selectedTrackId, index, songs.size, reorder,
                        onMove = { target -> saveOrder(MusicQueue.move(orderedTrackIds, index, target)) },
                        onRemove = { saveOrder(MusicQueue.remove(orderedTrackIds, index)) },
                        onClick = { actions.play(songs, track) })
                    if (index < songs.lastIndex) HorizontalDivider(color = MusicSongLine)
                }
            }
        }
    }
    MusicReorderAutoScroll(reorder)
}

@Composable
private fun PlaylistTrackRow(track: MusicTrack, selected: Boolean, index: Int, count: Int,
    reorder: MusicReorderState, onMove: (Int) -> Unit, onRemove: () -> Unit, onClick: () -> Unit) {
    Row(Modifier.fillMaxWidth().heightIn(min = 68.dp).background(if (selected) MusicCurrent else Color.Transparent)
        .clickable { if (!reorder.shouldSuppressClick(track.id)) onClick() }.padding(vertical = 8.dp), verticalAlignment = Alignment.CenterVertically) {
        TrackCoverArt(track, Modifier.size(40.dp), radius = 6.dp)
        Column(Modifier.weight(1f).padding(horizontal = 10.dp)) {
            Text(track.title, color = if (selected) AccentDark else Ink, fontSize = 13.sp, fontWeight = FontWeight.SemiBold,
                maxLines = 1, overflow = TextOverflow.Ellipsis)
            Text(track.artist, color = MusicMuted, fontSize = 11.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
        MusicRowMenu(track.title, listOf(
            MusicRowAction("上移", index > 0) { onMove(index - 1) },
            MusicRowAction("下移", index < count - 1) { onMove(index + 1) },
            MusicRowAction("从歌单移除") { onRemove() },
        ))
    }
}

@Composable
private fun PlaylistCoverArt(playlist: MusicPlaylist, songs: List<MusicTrack>, modifier: Modifier, radius: Dp = 7.dp) {
    val covers = songs.take(4)
    if (covers.isEmpty()) { CoverArt(playlist.id, modifier, radius); return }
    if (covers.size == 1) { TrackCoverArt(covers.first(), modifier, radius); return }
    Column(modifier.clip(RoundedCornerShape(radius)).background(MusicSurface).clearAndSetSemantics { }) {
        covers.chunked(2).forEach { row ->
            Row(Modifier.weight(1f)) {
                row.forEach { track -> TrackCoverArt(track, Modifier.weight(1f).fillMaxHeight(), radius = 0.dp) }
                if (row.size == 1) Spacer(Modifier.weight(1f))
            }
        }
    }
}

@Composable
private fun SongRow(track: MusicTrack, selected: Boolean, rank: Int? = null, stats: Pair<Int, Long>? = null,
    showDivider: Boolean = true, menuActions: List<MusicRowAction>? = null, onClick: () -> Unit) {
    Column(Modifier.fillMaxWidth()) {
        Row(Modifier.fillMaxWidth().heightIn(min = if (rank == null) 56.dp else 62.dp)
            .background(if (selected) MusicCurrent else Color.Transparent)
            .clickable(onClick = onClick).padding(vertical = 7.dp),
            verticalAlignment = Alignment.CenterVertically) {
            if (rank != null) {
                Text("$rank", color = if (rank == 1) MusicOrange else Color(0xFF8B9093), fontSize = if (rank == 1) 14.sp else 11.sp,
                    fontWeight = FontWeight.SemiBold, textAlign = TextAlign.Center, modifier = Modifier.width(18.dp))
                Spacer(Modifier.width(9.dp))
            }
            TrackCoverArt(track, Modifier.size(36.dp), radius = 9.dp)
            Column(Modifier.weight(1f).padding(horizontal = 9.dp)) {
                Text(track.title, color = if (selected) MusicAccentInk else Ink, fontSize = 12.sp, fontWeight = FontWeight.SemiBold,
                    maxLines = 1, overflow = TextOverflow.Ellipsis)
                Text(track.artist, color = MusicMuted, fontSize = 10.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
            }
            if (stats == null) Text(clockText(track.durationSeconds), color = MusicMuted, fontSize = 9.sp)
            else Column(Modifier.widthIn(min = 56.dp), horizontalAlignment = Alignment.End) {
                Text("${stats.first} 次", fontSize = 11.sp, fontWeight = FontWeight.SemiBold)
                Text(musicDurationText(stats.second), color = MusicMuted, fontSize = 9.sp, modifier = Modifier.padding(top = 2.dp))
            }
            if (menuActions != null) MusicRowMenu(track.title, menuActions)
        }
        if (showDivider) HorizontalDivider(color = MusicSongLine)
    }
}

@Composable
internal fun rememberTrackCoverBitmap(track: MusicTrack): Bitmap? {
    val context = LocalContext.current.applicationContext
    return rememberTrackCoverBitmap(track) { current ->
        withContext(Dispatchers.IO) {
            val file = MusicFiles.cover(context, current) ?: return@withContext null
            val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
            BitmapFactory.decodeFile(file.path, bounds)
            if (bounds.outWidth <= 0 || bounds.outHeight <= 0) return@withContext null
            var sample = 1
            while (bounds.outWidth / (sample * 2) >= 256 && bounds.outHeight / (sample * 2) >= 256) sample *= 2
            BitmapFactory.decodeFile(file.path, BitmapFactory.Options().apply { inSampleSize = sample })
        }
    }
}

@Composable
internal fun rememberTrackCoverBitmap(track: MusicTrack, load: suspend (MusicTrack) -> Bitmap?): Bitmap? {
    val cacheKey = "${track.id}:${track.coverFile}"
    val bitmap by produceState<Bitmap?>(musicCoverBitmapCache.get(cacheKey), cacheKey) {
        // 只按当前 key 判断缓存；未命中时保留旧图作加载过渡，但不能因此跳过新图加载。
        val cached = musicCoverBitmapCache.get(cacheKey)
        if (cached != null) {
            value = cached
            return@produceState
        }
        if (track.coverFile.isBlank()) {
            value = null
            return@produceState
        }
        value = load(track)?.also { musicCoverBitmapCache.put(cacheKey, it) }
    }
    return bitmap
}

@Composable
internal fun TrackCoverArt(track: MusicTrack, modifier: Modifier = Modifier, radius: Dp = 7.dp,
    contentScale: ContentScale = ContentScale.Crop) {
    val bitmap = rememberTrackCoverBitmap(track)
    bitmap?.let {
        Image(it.asImageBitmap(), null, modifier.clip(RoundedCornerShape(radius)), contentScale = contentScale)
    } ?: CoverArt(track.id, modifier, radius)
}

@Composable
internal fun CoverArt(seed: String, modifier: Modifier = Modifier, radius: Dp = 7.dp) {
    val tones = listOf(
        Color(0xFFE4E6E6) to Color(0xFF777E81), Color(0xFF35393B) to Color(0xFFD8DCDD),
        Color(0xFFD7DADB) to Color(0xFF666D70), Color(0xFFECECEA) to Color(0xFF85898A),
        Color(0xFFC9CED0) to Color(0xFF555D60), Color(0xFFE0E1E1) to Color(0xFF727779))
    val hash = seed.hashCode()
    val (base, foreground) = tones[(hash and Int.MAX_VALUE) % tones.size]
    Canvas(modifier.clip(RoundedCornerShape(radius)).background(base).clearAndSetSemantics { }) {
        val count = 12
        val cell = size.width / count
        repeat(count) { index ->
            val level = 0.18f + ((hash ushr (index % 20)) xor index * 19).and(7) / 10f
            val height = size.height * level
            drawRoundRect(foreground.copy(alpha = 0.55f + (index % 3) * 0.15f), Offset(index * cell + cell * 0.2f, (size.height - height) / 2),
                Size(cell * 0.55f, height), CornerRadius(2.dp.toPx()))
        }
    }
}

@Composable
private fun EmptyCard(title: String, detail: String, modifier: Modifier = Modifier) {
    Column(modifier.fillMaxWidth().clip(RoundedCornerShape(14.dp)).background(SoftSurface).padding(16.dp)) {
        Text(title, fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
        Text(detail, color = MusicMuted, fontSize = 11.sp, lineHeight = 18.sp, modifier = Modifier.padding(top = 4.dp))
    }
}

@Composable
private fun MiniPlayer(track: MusicTrack, state: MusicUiState, onToggle: () -> Unit, onOpen: () -> Unit) {
    val playback = state.playback
    Column(Modifier.fillMaxWidth().background(Color.White).padding(start = 12.dp, end = 12.dp, top = 7.dp, bottom = 10.dp)) {
        Box(Modifier.fillMaxWidth().clip(RoundedCornerShape(15.dp)).border(1.dp, MusicLine, RoundedCornerShape(15.dp)).background(Color.White)) {
            Row(Modifier.fillMaxWidth().heightIn(min = 56.dp).clickable(onClick = onOpen).padding(start = 9.dp, end = 8.dp, top = 3.dp),
                verticalAlignment = Alignment.CenterVertically) {
                TrackCoverArt(track, Modifier.size(32.dp), radius = 8.dp)
                Column(Modifier.weight(1f).padding(horizontal = 9.dp)) {
                    Text(track.title, fontSize = 11.sp, fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    Text(track.artist, color = MusicMuted, fontSize = 9.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                }
                FilledIconButton(onClick = onToggle, Modifier.size(38.dp), shape = CircleShape,
                    colors = IconButtonDefaults.filledIconButtonColors(containerColor = Ink, contentColor = Color.White)) {
                    Icon(if (playback.playing) Icons.Outlined.Pause else Icons.Outlined.PlayArrow,
                        if (playback.playing) "暂停" else "播放", Modifier.size(15.dp))
                }
            }
            val progress = if (playback.durationMs > 0) playback.positionMs.toFloat() / playback.durationMs else 0f
            Box(Modifier.align(Alignment.TopCenter).fillMaxWidth().padding(horizontal = 9.dp)) {
                Box(Modifier.fillMaxWidth().height(2.dp).background(MusicLine))
                Box(Modifier.fillMaxWidth(progress.coerceIn(0f, 1f)).height(2.dp).background(MusicOrange))
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun MusicHistoryPanel(tracks: List<MusicTrack>, listens: List<MusicListen>, state: MusicUiState, today: LocalDate,
    onMessage: (String) -> Unit, onPlay: (MusicTrack) -> Unit) {
    val zone = ZoneId.systemDefault()
    val period = state.period
    val anchor = state.anchor
    val summary = remember(listens, tracks, period, anchor) { MusicListening.summary(listens, tracks, period, anchor, zone) }
    val trend = remember(listens, tracks, period, anchor) { MusicListening.trend(listens, tracks, period, anchor, zone) }
    val comparison = remember(listens, tracks, period, anchor) { MusicListening.compare(listens, tracks, period, anchor, zone) }
    val daily = remember(listens, tracks) { MusicListening.dailySeconds(listens, tracks, zone) }
    val current = Statistics.range(period, anchor).first == Statistics.range(period, today).first
    var pickerOpen by remember { mutableStateOf(false) }
    var restorePickerFocus by remember { mutableStateOf(false) }
    val pickerFocus = remember { FocusRequester() }
    LaunchedEffect(pickerOpen) {
        if (!pickerOpen && restorePickerFocus) {
            pickerFocus.requestFocus()
            restorePickerFocus = false
        }
    }
    fun selectAnchor(date: LocalDate) {
        if (Statistics.range(period, date).first > Statistics.range(period, today).first) {
            onMessage("不能查看未来周期，请选择今天或更早的日期。"); return
        }
        state.anchor = date; state.resetHistory(); pickerOpen = false
    }
    MusicSectionHeading(musicPeriodTitle(period), "本机记录")
    Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).border(1.dp, MusicLine, RoundedCornerShape(12.dp)).background(Color.White).padding(3.dp),
        horizontalArrangement = Arrangement.spacedBy(3.dp)) {
        Period.entries.forEach { value ->
            val selected = period == value
            Box(Modifier.weight(1f).height(36.dp).clip(RoundedCornerShape(9.dp))
                .background(if (selected) MusicAccentSoft else Color.Transparent)
                .clickable { state.period = value; state.resetHistory() }, contentAlignment = Alignment.Center) {
                Text(musicPeriodShort(value), color = if (selected) MusicAccentInk else MusicMuted, fontSize = 11.sp,
                    fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Normal)
            }
        }
    }
    Row(Modifier.fillMaxWidth().padding(top = 9.dp).clip(RoundedCornerShape(12.dp)).background(MusicSurface).padding(3.dp),
        horizontalArrangement = Arrangement.spacedBy(3.dp), verticalAlignment = Alignment.CenterVertically) {
        IconButton(onClick = { state.anchor = Statistics.shift(period, anchor, -1); state.resetHistory() },
            Modifier.size(38.dp).clip(RoundedCornerShape(9.dp))) {
            Icon(Icons.Outlined.ChevronLeft, "上一期", Modifier.size(16.dp))
        }
        TextButton(onClick = { restorePickerFocus = true; pickerOpen = true },
            Modifier.weight(1f).height(38.dp).focusRequester(pickerFocus), shape = RoundedCornerShape(9.dp),
            contentPadding = PaddingValues(5.dp)) {
            Text(musicRangeLabel(period, anchor), color = Ink, fontSize = 12.sp, fontWeight = FontWeight.SemiBold, textAlign = TextAlign.Center)
            Icon(Icons.Outlined.ExpandMore, "选择回顾周期", tint = MusicMuted, modifier = Modifier.size(12.dp))
        }
        IconButton(onClick = { state.anchor = Statistics.shift(period, anchor, 1); state.resetHistory() }, enabled = !current,
            modifier = Modifier.size(38.dp).clip(RoundedCornerShape(9.dp)).alpha(if (current) 0.3f else 1f)) {
            Icon(Icons.Outlined.ChevronRight, "下一期", Modifier.size(16.dp))
        }
    }
    if (!current) TextButton(onClick = { state.anchor = today; state.resetHistory() },
        Modifier.fillMaxWidth().padding(top = 1.dp, bottom = 3.dp).height(30.dp)) { Text("回到${musicCurrentName(period)}", fontSize = 10.sp) }
    MusicOverview(summary, comparison, period, current)
    MusicHistoryHighlight(summary.ranking.firstOrNull()?.track, summary.ranking.firstOrNull()?.plays ?: 0, onPlay)
    MusicSectionHeading("播放趋势", "按收听时长")
    val title = when (period) { Period.DAY -> "逐小时播放时长"; Period.WEEK, Period.MONTH -> "每日播放时长"; Period.YEAR -> "每月播放时长" }
    fun trendLabel(index: Int): String {
        val point = trend[index]
        return when (period) {
            Period.DAY -> point.label
            Period.YEAR -> "${point.label.toInt()}月"
            Period.MONTH -> "${point.label.toInt()}日"
            Period.WEEK -> point.label.substringBefore("-").toInt().toString() + "月" + point.label.substringAfter("-").toInt() + "日"
        }
    }
    val positions = if (trend.size <= 7) trend.indices.toList() else List(5) { it * (trend.lastIndex) / 4 }.distinct()
    key(period, anchor) {
        ScrubBars(trend.map { it.seconds }, ::trendLabel, "最多", "这个周期还没有播放记录", title, 4.dp,
            valueLabel = ::musicDurationText, chartHeight = 116.dp, lineChart = true, lineColor = MusicOrange) {
            PositionedLabels(positions.map { (it + 0.5f) / trend.size to trend[it].label }, Modifier.padding(top = 6.dp))
        }
    }
    Text(if (summary.seconds > 0) "按开始播放时刻汇总；点按、滑动或用方向键查看。" else "这个周期还没有本机播放记录。",
        color = MusicMuted, fontSize = 10.sp, lineHeight = 18.sp, modifier = Modifier.padding(top = 5.dp, bottom = 10.dp))
    val count = minOf(state.rankLimit, summary.ranking.size)
    MusicSectionHeading("常听歌曲排行", if (summary.ranking.isEmpty()) "按播放次数 · 所选周期" else "按播放次数 · 已显示 $count / ${summary.ranking.size} 首")
    HorizontalDivider(color = MusicSongLine)
    if (summary.ranking.isEmpty()) {
        Column(Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 30.dp),
            horizontalAlignment = Alignment.CenterHorizontally) {
            Text("这个周期还没有播放记录", color = Ink, fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
            Text("可切换日期，或回到当前周期看看；不会用其他周期的数据填充。", color = MusicMuted, fontSize = 11.sp,
                textAlign = TextAlign.Center, modifier = Modifier.padding(top = 7.dp))
        }
    } else {
        Column { summary.ranking.take(count).forEachIndexed { index, ranked ->
            SongRow(ranked.track, ranked.track.id == state.selectedTrackId, index + 1, ranked.plays to ranked.seconds,
                showDivider = index < count - 1) { onPlay(ranked.track) }
        } }
        Row(Modifier.fillMaxWidth().padding(top = 12.dp), horizontalArrangement = Arrangement.spacedBy(14.dp, Alignment.CenterHorizontally),
            verticalAlignment = Alignment.CenterVertically) {
            if (count < summary.ranking.size) OutlinedButton(onClick = { state.rankLimit += MUSIC_RANK_PAGE },
                Modifier.weight(1f).heightIn(min = 44.dp), shape = RoundedCornerShape(13.dp),
                border = BorderStroke(1.dp, TickIdle)) { Text("查看更多（还有 ${summary.ranking.size - count} 首）", fontSize = 12.sp) }
            if (count > MUSIC_RANK_PAGE) TextButton(onClick = { state.rankLimit = MUSIC_RANK_PAGE }) { Text("收起排行", fontSize = 12.sp) }
        }
    }
    Text("统计来自真实播放：累计满 10 秒后记录，暂停、缓冲和拖动进度不计入收听时长。",
        color = MusicMuted, fontSize = 11.sp, lineHeight = 18.sp, modifier = Modifier.padding(top = 20.dp))
    if (pickerOpen) MusicPeriodPickerSheet(period, anchor, today, daily, { pickerOpen = false }, ::selectAnchor)
}

@Composable
private fun MusicOverview(summary: MusicSummary, comparison: Comparison, period: Period, current: Boolean) {
    val shape = RoundedCornerShape(topStart = 18.dp, topEnd = 18.dp)
    Column(Modifier.fillMaxWidth().padding(top = 14.dp).clip(shape).border(1.dp, MusicLine, shape)
        .background(MusicSurface).padding(start = 16.dp, end = 16.dp, top = 14.dp)) {
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.Bottom) {
            Column(Modifier.weight(1f)) {
                Text("${if (current) musicCurrentName(period) else "所选周期"}收听", color = MusicMuted, fontSize = 10.sp)
                Row(Modifier.padding(top = 2.dp), verticalAlignment = Alignment.Bottom) {
                    Text("${(summary.seconds + 30) / 60}", fontSize = 44.sp, lineHeight = 49.sp, letterSpacing = (-1.2).sp,
                        fontWeight = FontWeight.Medium, color = Ink, style = NumeralStyle)
                    Text(" 分钟", color = MusicMuted, fontSize = 10.sp, modifier = Modifier.padding(bottom = 5.dp))
                }
            }
            if (comparison.current != 0L || comparison.previous != 0L) {
                val name = if (current) musicPreviousName(period) else musicBeforeName(period)
                val text = when {
                    comparison.previous == 0L -> "${name}没有记录"
                    comparison.difference == 0L -> "与${name}持平"
                    else -> "比$name${if (comparison.difference > 0) "多" else "少"}\n${musicDurationText(abs(comparison.difference))}"
                }
                Text(text, color = if (comparison.previous > 0 && comparison.difference > 0) MusicAccentInk else MusicMuted,
                    fontSize = 9.sp, lineHeight = 14.sp, textAlign = TextAlign.End,
                    modifier = Modifier.padding(bottom = 4.dp).background(Color.White, RoundedCornerShape(7.dp)).padding(horizontal = 7.dp, vertical = 4.dp))
            }
        }
        HorizontalDivider(Modifier.padding(top = 12.dp), color = MusicLine)
        Row(Modifier.fillMaxWidth().padding(top = 12.dp, bottom = 14.dp), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            MusicMetric("${summary.plays}", "播放次数", Modifier.weight(1f))
            MusicMetric("${summary.activeDays}", "收听天数", Modifier.weight(1f))
            MusicMetric("${(summary.averageSeconds + 30) / 60}", "活跃日均 / 分钟", Modifier.weight(1f))
        }
    }
}

@Composable
private fun MusicHistoryHighlight(track: MusicTrack?, plays: Int, onPlay: (MusicTrack) -> Unit) {
    if (track == null) return
    val shape = RoundedCornerShape(bottomStart = 18.dp, bottomEnd = 18.dp)
    Row(Modifier.fillMaxWidth().clip(shape).border(1.dp, MusicLine, shape).background(Color.White)
        .clickable { onPlay(track) }.padding(horizontal = 13.dp, vertical = 11.dp), verticalAlignment = Alignment.CenterVertically) {
        TrackCoverArt(track, Modifier.size(46.dp), radius = 12.dp)
        Column(Modifier.weight(1f).padding(horizontal = 10.dp)) {
            Text("本期主打", color = MusicAccentInk, fontSize = 9.sp)
            Text(track.title, fontSize = 13.sp, fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis)
            Text(track.artist, color = MusicMuted, fontSize = 9.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
        Column(horizontalAlignment = Alignment.End) {
            Text("$plays 次", fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
            Text("播放次数", color = MusicMuted, fontSize = 9.sp)
        }
    }
}

@Composable
private fun MusicMetric(value: String, label: String, modifier: Modifier) {
    Column(modifier) {
        Text(value, fontSize = 17.sp, fontWeight = FontWeight.Medium, style = NumeralStyle)
        Text(label, color = MusicMuted, fontSize = 9.sp, modifier = Modifier.padding(top = 2.dp))
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun MusicPeriodPickerSheet(period: Period, anchor: LocalDate, today: LocalDate, daily: Map<LocalDate, Long>, onDismiss: () -> Unit, onPick: (LocalDate) -> Unit) {
    val context = LocalContext.current
    val initialYear = if (today.year - anchor.year in 0 until MUSIC_PICKER_YEARS) today.year else anchor.year
    var cursor by remember(period, anchor) {
        mutableStateOf(when (period) {
            Period.MONTH -> anchor.withDayOfYear(1)
            Period.YEAR -> LocalDate.of(initialYear.coerceIn(MUSIC_MIN_YEAR, MUSIC_MAX_YEAR), 1, 1)
            else -> anchor.withDayOfMonth(1)
        })
    }
    fun shift(direction: Long) {
        val next = when (period) {
            Period.MONTH -> cursor.plusYears(direction)
            Period.YEAR -> cursor.plusYears(direction * MUSIC_PICKER_YEARS)
            else -> cursor.plusMonths(direction)
        }
        if (next.year in MUSIC_MIN_YEAR..MUSIC_MAX_YEAR) cursor = next
    }
    ModalBottomSheet(onDismissRequest = onDismiss, sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true), containerColor = Color.White) {
        Column(Modifier.fillMaxWidth().padding(start = 18.dp, end = 18.dp, bottom = 20.dp), verticalArrangement = Arrangement.spacedBy(5.dp)) {
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                IconButton(onClick = { shift(-1) }) { Icon(Icons.Outlined.ChevronLeft, if (period == Period.YEAR) "更早的年份" else if (period == Period.MONTH) "上一年" else "上一月") }
                Text(when (period) {
                    Period.YEAR -> "${(cursor.year - MUSIC_PICKER_YEARS + 1).coerceAtLeast(MUSIC_MIN_YEAR)}–${cursor.year} 年"
                    Period.MONTH -> "${cursor.year} 年"
                    else -> "${cursor.year} 年 ${cursor.monthValue} 月"
                }, fontSize = 13.sp, fontWeight = FontWeight.SemiBold, textAlign = TextAlign.Center, modifier = Modifier.weight(1f))
                IconButton(onClick = { shift(1) }) { Icon(Icons.Outlined.ChevronRight, if (period == Period.YEAR) "更晚的年份" else if (period == Period.MONTH) "下一年" else "下一月") }
            }
            val future = { date: LocalDate -> Statistics.range(period, date).first > Statistics.range(period, today).first }
            when (period) {
                Period.DAY, Period.WEEK -> MusicPickerCalendar(period, cursor, anchor, today, daily, future, onPick)
                Period.MONTH -> {
                    val totals = (1..12).map { month -> daily.filterKeys { it.year == cursor.year && it.monthValue == month }.values.sum() }
                    val peak = totals.maxOrNull() ?: 0L
                    val chosen = Statistics.range(Period.MONTH, anchor).first
                    MusicPickerGrid((1..12).map { month ->
                        val date = LocalDate.of(cursor.year, month, 1)
                        MusicPickerCell("${month}月", if (totals[month - 1] > 0) musicDurationText(totals[month - 1]) else "—",
                            heatLevel(totals[month - 1], peak), date == chosen, !future(date)) { onPick(date) }
                    })
                }
                Period.YEAR -> {
                    val years = ((cursor.year - MUSIC_PICKER_YEARS + 1)..cursor.year).filter { it in MUSIC_MIN_YEAR..MUSIC_MAX_YEAR }
                    val totals = years.map { year -> daily.filterKeys { it.year == year }.values.sum() }
                    val peak = totals.maxOrNull() ?: 0L
                    MusicPickerGrid(years.mapIndexed { index, year ->
                        val date = LocalDate.of(year, 1, 1)
                        MusicPickerCell("$year", if (totals[index] > 0) musicDurationText(totals[index]) else "—",
                            heatLevel(totals[index], peak), year == anchor.year, !future(date)) { onPick(date) }
                    })
                }
            }
            HorizontalDivider(Modifier.padding(top = 8.dp), color = Line)
            TextButton(onClick = {
                val dialog = DatePickerDialog(context, { _, year, month, day -> onDismiss(); onPick(LocalDate.of(year, month + 1, day)) }, anchor.year, anchor.monthValue - 1, anchor.dayOfMonth)
                val zone = ZoneId.systemDefault()
                dialog.datePicker.minDate = LocalDate.of(MUSIC_MIN_YEAR, 1, 1).atStartOfDay(zone).toInstant().toEpochMilli()
                dialog.datePicker.maxDate = today.plusDays(1).atStartOfDay(zone).toInstant().toEpochMilli() - 1
                dialog.show()
            }, Modifier.fillMaxWidth().height(40.dp)) { Text("精确跳到日期…", fontSize = 11.sp) }
        }
    }
}

private data class MusicPickerCell(val title: String, val detail: String, val level: Int, val selected: Boolean, val enabled: Boolean, val onClick: () -> Unit)

@Composable
private fun MusicPickerGrid(cells: List<MusicPickerCell>) {
    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        cells.chunked(3).forEach { row ->
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                row.forEach { cell ->
                    val (background, foreground) = musicHeatColors(cell.level)
                    Column(Modifier.weight(1f).heightIn(min = 52.dp).clip(RoundedCornerShape(10.dp)).background(background)
                        .border(2.dp, if (cell.selected) Ink else Color.Transparent, RoundedCornerShape(10.dp))
                        .clickable(enabled = cell.enabled, onClick = cell.onClick)
                        .alpha(if (cell.enabled) 1f else 0.4f)
                        .semantics { contentDescription = "${cell.title}，收听 ${cell.detail}"; stateDescription = if (cell.selected) "已选择" else "" },
                        horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center) {
                        Text(cell.title, fontSize = 12.sp, fontWeight = FontWeight.SemiBold, color = foreground)
                        Text(cell.detail, fontSize = 9.sp, color = foreground.copy(alpha = 0.85f))
                    }
                }
                repeat(3 - row.size) { Spacer(Modifier.weight(1f)) }
            }
        }
    }
}

@Composable
private fun MusicPickerCalendar(period: Period, cursor: LocalDate, anchor: LocalDate, today: LocalDate, daily: Map<LocalDate, Long>, future: (LocalDate) -> Boolean, onPick: (LocalDate) -> Unit) {
    val first = cursor.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY))
    val monthEnd = cursor.plusMonths(1)
    val weeks = generateSequence(first) { it.plusWeeks(1) }.takeWhile { it < monthEnd }.toList()
    val peak = weeks.maxOfOrNull { week -> (0L..6L).maxOf { daily[week.plusDays(it)] ?: 0L } } ?: 0L
    val selectedWeek = Statistics.range(Period.WEEK, anchor).first
    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Row(Modifier.fillMaxWidth()) { listOf("一", "二", "三", "四", "五", "六", "日").forEach { day ->
            Text(day, color = Muted, fontSize = 9.sp, textAlign = TextAlign.Center, modifier = Modifier.weight(1f))
        } }
        weeks.forEach { week ->
            val weekMode = period == Period.WEEK
            val weekSeconds = (0L..6L).sumOf { daily[week.plusDays(it)] ?: 0L }
            val rowModifier = if (weekMode) Modifier.clip(RoundedCornerShape(13.dp))
                .border(2.dp, if (week == selectedWeek) Ink else Color.Transparent, RoundedCornerShape(13.dp))
                .clickable(enabled = !future(week)) { onPick(week) }
                .semantics(mergeDescendants = true) { contentDescription = "$week 至 ${week.plusDays(6)}，收听 ${musicDurationText(weekSeconds)}" }
                .padding(3.dp) else Modifier
            Row(Modifier.fillMaxWidth().then(rowModifier).alpha(if (weekMode && future(week)) 0.4f else 1f), horizontalArrangement = Arrangement.spacedBy(3.dp)) {
                (0L..6L).forEach { offset ->
                    val date = week.plusDays(offset)
                    val seconds = daily[date] ?: 0L
                    val (background, foreground) = musicHeatColors(heatLevel(seconds, peak))
                    val dayModifier = if (weekMode) Modifier else Modifier
                        .border(2.dp, if (date == anchor) Ink else Color.Transparent, RoundedCornerShape(10.dp))
                        .clickable(enabled = !future(date)) { onPick(date) }
                        .semantics { contentDescription = "$date，收听 ${musicDurationText(seconds)}" }
                    Box(Modifier.weight(1f).height(if (weekMode) 31.dp else 36.dp).clip(RoundedCornerShape(9.dp)).background(background)
                        .then(dayModifier)
                        .border(1.dp, if (date == today) MusicOrange else Color.Transparent, RoundedCornerShape(9.dp))
                        .alpha(if (date.monthValue == cursor.monthValue) 1f else 0.45f), contentAlignment = Alignment.Center) {
                        Text(date.dayOfMonth.toString(), fontSize = 11.sp, color = foreground)
                    }
                }
            }
        }
        Row(Modifier.fillMaxWidth().padding(top = 5.dp), verticalAlignment = Alignment.CenterVertically) {
            Text("颜色表示收听时长", color = Muted, fontSize = 9.sp, modifier = Modifier.weight(1f))
            Text("少", color = Muted, fontSize = 9.sp)
            (0..4).forEach { level -> Box(Modifier.padding(2.dp).size(10.dp).background(musicHeatColors(level).first, RoundedCornerShape(2.dp))) }
            Text("多", color = Muted, fontSize = 9.sp)
        }
    }
}
