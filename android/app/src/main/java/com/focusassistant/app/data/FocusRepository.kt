package com.focusassistant.app.data

import android.content.Context
import android.net.Uri
import android.os.SystemClock
import android.provider.Settings
import androidx.room.Room
import androidx.room.withTransaction
import com.focusassistant.app.domain.*
import java.util.UUID
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.collect
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import org.json.JSONObject

class FocusRepository(context: Context, scope: CoroutineScope) {
    private val appContext = context.applicationContext
    private val database = Room.databaseBuilder(appContext, FocusDatabase::class.java, "focus-assistant.db")
        .addMigrations(FocusDatabase.MIGRATION_1_2, FocusDatabase.MIGRATION_2_3, FocusDatabase.MIGRATION_3_4, FocusDatabase.MIGRATION_4_5, FocusDatabase.MIGRATION_5_6, FocusDatabase.MIGRATION_6_7, FocusDatabase.MIGRATION_7_8, FocusDatabase.MIGRATION_8_9, FocusDatabase.MIGRATION_9_10)
        .enableMultiInstanceInvalidation().build()
    private val dao = database.dao()
    private val mutex = Mutex()
    private val ready = CompletableDeferred<Unit>()
    private var loadedRevision: Long? = null
    private val mutableState = MutableStateFlow(AppState())
    val state: StateFlow<AppState> = mutableState.asStateFlow()
    private val bootCount: Int get() = Settings.Global.getInt(appContext.contentResolver, Settings.Global.BOOT_COUNT, -1)

    init {
        scope.launch(Dispatchers.IO) {
            try {
                mutex.withLock {
                    val loaded = database.withTransaction {
                        dao.initializeRevision(RevisionRow())
                        val current = load()
                        val recovered = current.timer?.let { TimerEngine.recover(it, bootCount, SystemClock.elapsedRealtime()) }
                        val next = current.copy(timer = recovered)
                        persist(current, next)
                        next to dao.revision()
                    }
                    mutableState.value = loaded.first
                    loadedRevision = loaded.second
                    // 启动时还没有正在编辑的内容，既不属于日记也不属于已存草稿的附件都是上次中断留下的，可安全清理。
                    DiaryFiles.cleanOrphans(appContext, (loaded.first.diaries.flatMap { it.files } + loaded.first.diaryDrafts.flatMap { it.files }).toSet())
                    MusicFiles.cleanOrphans(appContext, loaded.first.musicTracks.mapTo(mutableSetOf()) { it.id })
                }
                ready.complete(Unit)
                dao.observeRevision().collect { revision ->
                    mutex.withLock {
                        if (revision != loadedRevision) {
                            val loaded = database.withTransaction { load() to dao.revision() }
                            mutableState.value = loaded.first
                            loadedRevision = loaded.second
                        }
                    }
                }
            } catch (error: Exception) {
                ready.completeExceptionally(error)
                throw error
            }
        }
        scope.launch(Dispatchers.IO) {
            ready.await()
            while (isActive) {
                delay(CHECKPOINT_DELAY_MS)
                mutate { current ->
                    val timer = current.timer
                    if (timer?.status == TimerStatus.RUNNING) current.copy(timer = TimerEngine.checkpoint(timer, SystemClock.elapsedRealtime())) else current
                }
            }
        }
    }

    suspend fun saveProject(project: Project) {
        Validation.project(project)
        mutate { current ->
            require(current.timer?.projectId != project.id) { "请先结束或放弃该项目的计时再编辑" }
            current.copy(projects = upsert(current.projects, project) { it.id })
        }
    }
    suspend fun deleteProject(id: String) {
        mutate { current ->
            require(current.timer?.projectId != id) { "请先确认放弃该项目的计时" }
            current.copy(projects = current.projects.filterNot { it.id == id })
        }
    }
    suspend fun saveTodo(todo: Todo, existing: Boolean = false) {
        // 新建的事从今天开始发酵；已有的事保留原本的放入日期。
        mutate { current ->
            val previous = current.todos.find { it.id == todo.id }
            require(!existing || previous != null) { "这件待办已被删除，未保存修改" }
            val stored = TodoEditing.merge(previous, todo, today(), System.currentTimeMillis())
            Validation.todo(stored)
            current.copy(todos = upsert(current.todos, stored) { it.id })
        }
    }
    suspend fun deleteTodo(id: String): TodoChange? = updateTodo(id) { null }
    /** 勾掉父任务把剩余小步一并算走过，已完成项必须明确选择重新打开。 */
    suspend fun completeTodo(id: String): TodoChange? = updateTodo(id) { TodoAging.complete(it) }
    suspend fun toggleTodoDone(id: String): TodoChange? = completeTodo(id)
    suspend fun toggleTodoStep(id: String, stepId: String): TodoChange? = updateTodo(id) { TodoAging.toggleStep(it, stepId) }
    /** 「续一天」把放入日期重置为今天，让它回到眼前。 */
    suspend fun renewTodo(id: String): TodoChange? = updateTodo(id) { it.copy(createdAt = today().toString()) }
    /** 「放下」只置 archived 不删除，之后可以找回。 */
    suspend fun archiveTodo(id: String, archived: Boolean): TodoChange? = updateTodo(id) {
        if (it.archived == archived) it else if (archived) it.copy(archived = true)
        else it.copy(archived = false, createdAt = today().toString())
    }
    suspend fun setTodoImportant(id: String, important: Boolean): TodoChange? = updateTodo(id) { it.copy(important = important) }
    suspend fun reopenTodo(id: String, redoStepIds: Set<String>): TodoChange? = updateTodo(id) { TodoAging.reopen(it, redoStepIds) }
    suspend fun undoTodo(change: TodoChange): Boolean {
        var restored = false
        mutate { current ->
            val todos = TodoUndo.apply(current.todos, change) ?: return@mutate current
            Validation.todo(change.before)
            restored = true
            current.copy(todos = todos)
        }
        return restored
    }
    suspend fun saveHabit(habit: Habit, existing: Boolean = false) {
        mutate { current ->
            val previous = current.habits.find { it.id == habit.id }
            require(!existing || previous != null) { "这个习惯已被删除，未保存修改" }
            val stored = HabitRules.normalized(habit.copy(
                id = previous?.id ?: habit.id.ifBlank { id() },
                createdAt = previous?.createdAt ?: habit.createdAt.ifBlank { today().toString() },
            ))
            Validation.habit(stored)
            current.copy(habits = upsert(current.habits, stored) { it.id })
        }
    }
    suspend fun setHabitCheckin(habitId: String, day: java.time.LocalDate, done: Boolean) {
        mutate { current ->
            val habit = current.habits.find { it.id == habitId } ?: error("这个习惯已被删除")
            val logs = HabitRules.setCheckin(habit, current.habitLogs, day, done, today(), System.currentTimeMillis())
            if (done && !HabitRules.checked(current.habitLogs, habitId, day)) Validation.habitLog(logs.last())
            current.copy(habitLogs = logs)
        }
    }
    private suspend fun updateTodo(id: String, change: (Todo) -> Todo?): TodoChange? {
        var result: TodoChange? = null
        mutate { current ->
            val index = current.todos.indexOfFirst { it.id == id }
            if (index < 0) return@mutate current
            val todo = current.todos[index]
            val next = change(todo)
            if (next == todo) return@mutate current
            next?.let(Validation::todo)
            result = TodoChange(todo, next, index)
            current.copy(todos = if (next == null) current.todos.filterNot { it.id == id }
                else current.todos.map { if (it.id == id) next else it })
        }
        return result
    }
    private fun today() = java.time.LocalDate.now()
    suspend fun saveSettings(settings: AppSettings) {
        Validation.settings(settings)
        mutate { it.copy(settings = settings) }
    }

    suspend fun inspectBilibiliMusic(treeUri: Uri): MusicImportScan = withContext(Dispatchers.IO) {
        ready.await()
        val imported = BilibiliMusicImport.importedCids(mutableState.value.musicTracks)
        val scan = MusicImportScanner.scan(appContext, treeUri, imported)
        MusicImportScan(scan.sources.map { it.candidate }, scan.skipped)
    }

    /** 文件先复制到独立目录，再由唯一写入口登记曲库；重复或失败副本立即清理。 */
    suspend fun importBilibiliMusic(treeUri: Uri, requests: List<MusicImportRequest>): MusicImportResult = withContext(Dispatchers.IO) {
        ready.await()
        require(requests.isNotEmpty()) { "请至少选择一首音频" }
        // 确认时重新完整扫描；即使另一个窗口已导入相同 cid，最终 SHA-256 仍会拦住重复文件。
        val sources = MusicImportScanner.scan(appContext, treeUri).sources.associateBy { it.candidate.sourceId }
        val prepared = mutableListOf<MusicTrack>()
        val failures = mutableListOf<String>()
        try {
            requests.distinctBy { it.sourceId }.forEach { request ->
                val source = sources[request.sourceId]
                if (source == null) {
                    failures += "所选目录已变化，请重新扫描"
                    return@forEach
                }
                val title = request.title.trim()
                val artist = request.artist.trim()
                when {
                    source.candidate.error.isNotBlank() -> failures += "${source.candidate.directoryName}：${source.candidate.error}"
                    title.isEmpty() || title.length > Validation.MAX_TITLE -> failures += "${source.candidate.directoryName}：歌名须为 1–${Validation.MAX_TITLE} 个字符"
                    artist.length > Validation.MAX_TITLE -> failures += "${source.candidate.directoryName}：歌手不可超过 ${Validation.MAX_TITLE} 个字符"
                    else -> try {
                        prepared += MusicFiles.import(appContext, source, treeUri, id(), title, artist.ifBlank { "未知歌手" })
                    } catch (error: Exception) {
                        failures += "${source.candidate.directoryName}：${error.message ?: "导入失败"}"
                    }
                }
            }
            val accepted = mutableListOf<MusicTrack>()
            var duplicates = 0
            mutate { current ->
                val hashes = current.musicTracks.mapTo(mutableSetOf()) { it.contentHash }
                prepared.forEach { track ->
                    if (!hashes.add(track.contentHash)) duplicates++ else accepted += track
                }
                current.copy(musicTracks = current.musicTracks + accepted)
            }
            prepared.filterNot { it in accepted }.forEach { MusicFiles.delete(appContext, it.id) }
            MusicImportResult(accepted.size, duplicates, failures)
        } catch (error: Exception) {
            prepared.forEach { MusicFiles.delete(appContext, it.id) }
            throw error
        }
    }

    suspend fun updateMusicTrack(trackId: String, title: String, artist: String, coverUri: Uri?) = withContext(Dispatchers.IO) {
        ready.await()
        val cleanTitle = title.trim()
        val cleanArtist = artist.trim()
        require(cleanTitle.isNotEmpty() && cleanTitle.length <= Validation.MAX_TITLE) { "歌名须为 1–${Validation.MAX_TITLE} 个字符" }
        require(cleanArtist.length <= Validation.MAX_TITLE) { "歌手不可超过 ${Validation.MAX_TITLE} 个字符" }
        val existing = mutableState.value.musicTracks.find { it.id == trackId } ?: error("歌曲已不在曲库中")
        val coverFile = coverUri?.let { MusicFiles.replaceCover(appContext, existing, it) } ?: existing.coverFile
        mutate { current ->
            val track = current.musicTracks.find { it.id == trackId } ?: error("歌曲已不在曲库中")
            current.copy(musicTracks = current.musicTracks.map {
                if (it.id == trackId) track.copy(title = cleanTitle, artist = cleanArtist.ifBlank { "未知歌手" }, coverFile = coverFile) else it
            })
        }
        if (coverUri != null && existing.coverFile != coverFile) MusicFiles.deleteCover(appContext, existing.coverFile)
    }

    /** 旧歌曲完成唯一来源匹配后补写关联，不改变歌曲其他信息。 */
    internal suspend fun linkMusicTrackSource(trackId: String, ref: MusicSourceRef) {
        mutate { current ->
            current.copy(musicTracks = current.musicTracks.map { if (it.id == trackId) MusicSources.attach(it, ref) else it })
        }
    }

    /** 数据库先原子移除曲库、收听和歌单引用；私有文件清理失败可在下次启动继续。 */
    suspend fun deleteMusicTrack(trackId: String): Boolean = withContext(Dispatchers.IO) {
        ready.await()
        mutate { current ->
            val removed = MusicLibrary.remove(trackId, current.musicTracks, current.musicListens, current.musicPlaylists)
            current.copy(musicTracks = removed.tracks, musicListens = removed.listens, musicPlaylists = removed.playlists)
        }
        MusicFiles.delete(appContext, trackId)
    }

    /** 新建与编辑共用唯一写入口，保存时重新校验名称、曲库成员和排序。 */
    suspend fun saveMusicPlaylist(playlist: MusicPlaylist, existing: Boolean = false): MusicPlaylist {
        var saved: MusicPlaylist? = null
        mutate { current ->
            val previous = current.musicPlaylists.find { it.id == playlist.id }
            require(!existing || previous != null) { "这个歌单已被删除，未保存修改" }
            val candidate = playlist.copy(id = previous?.id ?: playlist.id.ifBlank { id() })
            val validated = MusicPlaylists.validate(candidate, current.musicPlaylists, current.musicTracks.mapTo(mutableSetOf()) { it.id })
            saved = validated
            current.copy(musicPlaylists = upsert(current.musicPlaylists, validated) { it.id })
        }
        return requireNotNull(saved)
    }

    suspend fun deleteMusicPlaylist(id: String) {
        mutate { current -> current.copy(musicPlaylists = current.musicPlaylists.filterNot { it.id == id }) }
    }

    /** 从歌曲菜单加入已有歌单：已在歌单中的歌曲保持原位置，不重复追加。 */
    suspend fun addMusicTrackToPlaylist(playlistId: String, trackId: String) {
        mutate { current ->
            require(current.musicTracks.any { it.id == trackId }) { "歌曲已不在曲库中" }
            val playlist = current.musicPlaylists.find { it.id == playlistId } ?: error("歌单已被删除，请重新选择")
            val updated = MusicPlaylists.validate(playlist.copy(trackIds = playlist.trackIds + trackId), current.musicPlaylists,
                current.musicTracks.mapTo(mutableSetOf()) { it.id })
            current.copy(musicPlaylists = current.musicPlaylists.map { if (it.id == playlistId) updated else it })
        }
    }

    /** 同一次媒体会话只保留一条记录，暂停、切歌和周期保存时更新真实收听秒数。 */
    suspend fun recordMusicListen(listen: MusicListen) = withContext(Dispatchers.IO) {
        ready.await()
        require(MusicListenSession.recordable(listen.seconds ?: 0)) { "收听时长未达到记录阈值" }
        mutate { current ->
            if (current.musicTracks.none { it.id == listen.trackId }) current
            else current.copy(musicListens = upsert(current.musicListens, listen) { it.id })
        }
    }

    suspend fun saveProgress(sessionId: String, note: String, percent: Int?) {
        Validation.progress(note, percent)
        mutate { current ->
            val session = current.sessions.find { it.id == sessionId } ?: error("专注记录不存在")
            val previous = current.progress.maxOfOrNull { it.updatedAt } ?: 0L
            val revision = ProgressEntry(id(), session.id, session.projectId, session.endedAt, note.trim(), percent,
                maxOf(System.currentTimeMillis(), previous))
            current.copy(progress = current.progress + revision)
        }
    }
    suspend fun markProgressPrompted(sessionId: String) {
        mutate { current -> current.copy(sessions = current.sessions.map { if (it.id == sessionId) it.copy(progressPrompted = true) else it }) }
    }
    suspend fun startTimer(projectId: String) {
        mutate { current ->
            require(current.timer == null) { "已有计时，请先结束或确认放弃" }
            val project = current.projects.find { it.id == projectId } ?: error("项目不存在")
            current.copy(timer = TimerEngine.start(project, id(), System.currentTimeMillis(), SystemClock.elapsedRealtime(), bootCount))
        }
    }
    suspend fun startBreak(longBreak: Boolean) {
        mutate { current ->
            require(current.timer == null) { "已有计时，请先结束或确认放弃" }
            val wall = System.currentTimeMillis()
            current.copy(timer = ActiveTimer(id(), "", if (longBreak) "长休息" else "短休息", "", TimerMode.COUNTDOWN,
                if (longBreak) current.settings.longBreakMinutes else current.settings.shortBreakMinutes,
                if (longBreak) TimerPhase.LONG_BREAK else TimerPhase.SHORT_BREAK, TimerStatus.RUNNING, wall,
                anchorElapsed = SystemClock.elapsedRealtime(), anchorWall = wall, bootCount = bootCount))
        }
    }
    suspend fun pauseTimer() {
        mutate { current -> current.copy(timer = current.timer?.let {
            val elapsed = SystemClock.elapsedRealtime()
            if (it.timerMode == TimerMode.COUNTDOWN && it.targetReached(elapsed)) it else TimerEngine.pause(it, elapsed)
        }) }
    }
    suspend fun resumeTimer() {
        mutate { current -> current.copy(timer = current.timer?.let {
            if (it.status == TimerStatus.PAUSED) TimerEngine.resume(it, System.currentTimeMillis(), SystemClock.elapsedRealtime(), bootCount) else it
        }) }
    }
    /** [early] 为用户确认的提前结束：倒计时未到零也按实际时长保存。 */
    suspend fun finishTimer(early: Boolean = false): TimerEvent? {
        var event: TimerEvent? = null
        mutate { current ->
            val timer = current.timer
            if (timer == null) current else {
                val completed = complete(current, timer, SystemClock.elapsedRealtime(), early)
                event = completed.second
                completed.first
            }
        }
        return event
    }
    suspend fun discardTimer() { mutate { it.copy(timer = null) } }
    suspend fun tickTimer(): TimerEvent? {
        var event: TimerEvent? = null
        mutate { current ->
            val result = TimerEngine.tick(current.timer, SystemClock.elapsedRealtime())
            event = result.event
            val session = result.session
            val sessions = if (session != null && current.sessions.none { it.id == session.id }) current.sessions + session else current.sessions
            current.copy(timer = result.timer, sessions = sessions)
        }
        return event
    }
    suspend fun exportBackup(): String = withContext(Dispatchers.IO) {
        ready.await()
        mutex.withLock { database.withTransaction { BackupCodec.encode(load()) } }
    }
    suspend fun restoreBackup(backup: BackupData) {
        withContext(Dispatchers.IO) {
            BackupCodec.validate(backup)
            mutate { current ->
                require(current.timer == null) { "请先结束或确认放弃当前计时，再恢复备份" }
                // 现有备份不含日记与资产：恢复时原样保留本机记录，不能因为备份里没有而清空。
                AppState(backup.projects.toList(), backup.todos.toList(), backup.sessions.map { it.copy(progressPrompted = true, segments = it.segments.toList()) }, backup.progress.toList(), backup.settings, loading = false, diaries = current.diaries, diaryDrafts = current.diaryDrafts, assets = current.assets, jobOpportunities = current.jobOpportunities, autoApply = current.autoApply, musicTracks = current.musicTracks, musicListens = current.musicListens, musicPlaylists = current.musicPlaylists, habits = backup.habits.toList(), habitLogs = backup.habitLogs.toList())
            }
        }
    }

    /**
     * 保存日记。附件文件必须已在私有目录中，缺失时不保存、不冒充成功。
     * 同一事务中移出对应草稿。返回旧版本和草稿中不再使用的附件文件名，由调用方清理。
     */
    suspend fun saveDiary(draft: DiaryEntry, existing: Boolean, draftKey: String? = null): Set<String> {
        val missing = withContext(Dispatchers.IO) { draft.files.filterNot { DiaryFiles.exists(appContext, it) } }
        require(missing.isEmpty()) { "有 ${missing.size} 个附件文件已不可用，未保存。请移除后重试。" }
        var obsolete = emptySet<String>()
        mutate { current ->
            val previous = current.diaries.find { it.id == draft.id }
            require(!existing || (previous != null && previous.deletedAt == null)) { "这条日记已被删除，未保存修改" }
            val now = System.currentTimeMillis()
            val stored = draft.copy(createdAt = previous?.createdAt ?: now, updatedAt = now, deletedAt = null)
            DiaryRules.validate(stored, now)
            val storedDraft = current.diaryDrafts.find { it.key == draftKey }
            obsolete = (previous?.files.orEmpty() + storedDraft?.files.orEmpty()).toSet() - stored.files.toSet()
            current.copy(diaries = if (previous == null) listOf(stored) + current.diaries else current.diaries.map { if (it.id == stored.id) stored else it },
                diaryDrafts = current.diaryDrafts.filterNot { it.key == draftKey })
        }
        return obsolete
    }
    /** 存入或更新草稿（按 key 覆盖），返回上一版草稿里已不再使用的附件文件名。 */
    suspend fun saveDiaryDraft(draft: DiaryDraft): Set<String> {
        var dropped = emptySet<String>()
        mutate { current ->
            val stored = draft.copy(updatedAt = System.currentTimeMillis())
            DiaryRules.validateDraft(stored)
            val previous = current.diaryDrafts.find { it.key == stored.key }
            dropped = previous?.files.orEmpty().toSet() - stored.files.toSet()
            current.copy(diaryDrafts = if (previous == null) listOf(stored) + current.diaryDrafts else current.diaryDrafts.map { if (it.key == stored.key) stored else it })
        }
        return dropped
    }
    /** 移出草稿，返回其附件文件名供清理；已保存的日记不受影响。 */
    suspend fun removeDiaryDraft(key: String): Set<String> {
        var files = emptySet<String>()
        mutate { current ->
            val draft = current.diaryDrafts.find { it.key == key } ?: return@mutate current
            files = draft.files.toSet()
            current.copy(diaryDrafts = current.diaryDrafts.filterNot { it.key == key })
        }
        return files
    }
    /** 删除只移入回收站，不删除正文与附件。 */
    suspend fun trashDiary(id: String) = updateDiary(id) { DiaryRules.moveToTrash(it, System.currentTimeMillis()) }
    /** 恢复保留原标识、记录时间与全部附件。 */
    suspend fun restoreDiary(id: String) = updateDiary(id) { DiaryRules.restore(it) }
    /** 永久删除只针对回收站中的记录，返回其附件文件名供清理。 */
    suspend fun purgeDiary(id: String): Set<String> {
        var files = emptySet<String>()
        mutate { current ->
            val entry = current.diaries.find { it.id == id && it.deletedAt != null } ?: return@mutate current
            files = entry.files.toSet()
            current.copy(diaries = current.diaries.filterNot { it.id == id })
        }
        return files
    }
    /** 只删除既不属于任何日记、已存草稿，也不被正在编辑的内容（protected）使用的文件。 */
    suspend fun deleteDiaryFiles(candidates: Collection<String>, protected: Set<String>) = withContext(Dispatchers.IO) {
        mutex.withLock {
            val snapshot = state.value
            DiaryFiles.delete(appContext, DiaryRules.unreferenced(candidates, snapshot.diaries, protected, snapshot.diaryDrafts))
        }
    }
    private suspend fun updateDiary(id: String, change: (DiaryEntry) -> DiaryEntry) {
        mutate { current ->
            current.diaries.find { it.id == id } ?: return@mutate current
            current.copy(diaries = current.diaries.map { if (it.id == id) change(it) else it })
        }
    }

    /** 新建（id 为空，同一事务记下开户余额）或修改账户，返回账户标识。 */
    suspend fun saveAssetAccount(account: AssetAccount, openingCents: Long? = null): String {
        val stored = (if (account.id.isBlank()) account.copy(id = id()) else account).let { it.copy(name = it.name.trim()) }
        val opening = openingCents?.let { AssetSnapshot(id(), stored.id, today().toString(), it) }
        mutateAssets { book -> book.copy(accounts = upsert(book.accounts, stored) { it.id }, snapshots = book.snapshots + listOfNotNull(opening)) }
        return stored.id
    }
    /** 删除账户会一并删除它的余额记录和单账户心愿；所有资产心愿保留并按剩余账户计算。 */
    suspend fun deleteAssetAccount(id: String) = mutateAssets { book ->
        AssetBook(book.accounts.filterNot { it.id == id }, book.snapshots.filterNot { it.accountId == id },
            book.wishes.filterNot { it.scope == WishScope.ACCOUNT && it.accountId == id })
    }
    /** 一次记入多条快照（更新余额共用一个备注），日期不能晚于今天。 */
    suspend fun addAssetSnapshots(entries: List<AssetSnapshot>) {
        if (entries.isEmpty()) return
        val stored = entries.map { it.copy(id = id(), note = it.note.trim()) }
        stored.forEach { AssetRules.validateSnapshot(it, today()) }
        mutateAssets { book -> book.copy(snapshots = book.snapshots + stored) }
    }
    suspend fun deleteAssetSnapshot(id: String) = mutateAssets { book -> book.copy(snapshots = book.snapshots.filterNot { it.id == id }) }
    suspend fun saveWish(wish: Wish) {
        val stored = (if (wish.id.isBlank()) wish.copy(id = id()) else wish).let { it.copy(name = it.name.trim()) }
        mutateAssets { book -> book.copy(wishes = upsert(book.wishes, stored) { it.id }) }
    }
    suspend fun deleteWish(id: String) = mutateAssets { book -> book.copy(wishes = book.wishes.filterNot { it.id == id }) }
    suspend fun saveJobOpportunity(value: JobOpportunity) {
        val now = System.currentTimeMillis()
        val normalized = value.copy(company = value.company.trim(), position = value.position.trim(), description = value.description.trim(), message = value.message.trim())
        mutate { current ->
            val previous = current.jobOpportunities.find { it.id == normalized.id }
            // 编辑面板只改公司、岗位和备注；状态、来源、方案、手动结果和旧版的描述与文案沿用已有记录。
            val stored = (previous?.copy(company = normalized.company, position = normalized.position, note = normalized.note.trim()) ?: normalized.copy(note = normalized.note.trim()))
                .copy(createdAt = previous?.createdAt ?: normalized.createdAt, updatedAt = now)
            JobAssistRules.validate(stored)
            current.copy(jobOpportunities = upsert(current.jobOpportunities, stored) { it.id })
                .also { JobAssistRules.validateAll(it.jobOpportunities) }
        }
    }
    /** 面试 / Offer / 不合适由用户手动标记；outcome 为 null 时回到自动阶段。 */
    suspend fun setJobOutcome(id: String, outcome: JobOutcome?, note: String) = updateJobOpportunity(id) { JobAssistRules.setOutcome(it, outcome, note, System.currentTimeMillis()) }
    suspend fun deleteJobOpportunity(id: String) {
        mutate { current -> current.copy(jobOpportunities = current.jobOpportunities.filterNot { it.id == id }) }
    }
    private suspend fun updateJobOpportunity(id: String, change: (JobOpportunity) -> JobOpportunity) {
        mutate { current ->
            val value = current.jobOpportunities.find { it.id == id } ?: error("职位记录不存在")
            val updated = change(value)
            JobAssistRules.validate(updated)
            current.copy(jobOpportunities = current.jobOpportunities.map { if (it.id == id) updated else it })
        }
    }
    suspend fun saveAutoApplySettings(value: AutoApplySettings) {
        val normalized = value.copy(city = value.city.trim(), greeting = value.greeting.trim())
        AutoApplyRules.validateSettings(normalized)
        mutate { current -> current.copy(autoApply = current.autoApply.copy(settings = normalized)) }
    }
    /** 把当前筛选规则存为方案（同名覆盖）。 */
    suspend fun saveFilterPreset(name: String) = mutateSettings { AutoApplyRules.savePreset(it, name, id()) }
    suspend fun applyFilterPreset(presetId: String) = mutateSettings { AutoApplyRules.applyPreset(it, presetId) }
    suspend fun deleteFilterPreset(presetId: String) = mutateSettings { AutoApplyRules.deletePreset(it, presetId) }
    private suspend fun mutateSettings(change: (AutoApplySettings) -> AutoApplySettings) {
        mutate { current ->
            val settings = change(current.autoApply.settings)
            AutoApplyRules.validateSettings(settings)
            current.copy(autoApply = current.autoApply.copy(settings = settings))
        }
    }
    suspend fun saveResumeProfile(value: ResumeProfile) = mutateResumes { AutoApplyRules.upsertResume(it, value) }
    suspend fun deleteResumeProfile(id: String) = mutateResumes { list -> list.filterNot { it.id == id } }
    suspend fun moveResumeProfile(id: String, up: Boolean) = mutateResumes { AutoApplyRules.moveResume(it, id, up) }
    private suspend fun mutateResumes(change: (List<ResumeProfile>) -> List<ResumeProfile>) {
        mutate { current ->
            val settings = current.autoApply.settings.copy(resumes = change(current.autoApply.settings.resumes))
            AutoApplyRules.validateSettings(settings)
            current.copy(autoApply = current.autoApply.copy(settings = settings))
        }
    }
    /** 无障碍服务每处理完一个职位写入一条记录；去重与每日上限都以这里持久化的记录为准。 */
    suspend fun addAutoApplyRecord(record: AutoApplyRecord) {
        mutate { current ->
            current.copy(autoApply = AutoApplyRules.addRecord(current.autoApply, record), jobOpportunities = JobAssistRules.upsertFromRecord(current.jobOpportunities, record, id()))
        }
    }
    suspend fun clearAutoApplyRecords() {
        mutate { current -> current.copy(autoApply = current.autoApply.copy(records = emptyList())) }
    }
    private suspend fun mutateAssets(change: (AssetBook) -> AssetBook) {
        mutate { current ->
            val next = change(current.assets)
            AssetRules.validateBook(next)
            current.copy(assets = next)
        }
    }

    private fun complete(current: AppState, timer: ActiveTimer, elapsed: Long, early: Boolean = false): Pair<AppState, TimerEvent> {
        val session = TimerEngine.finish(timer, elapsed, System.currentTimeMillis(), bootCount, early)
        val sessions = if (session != null && current.sessions.none { it.id == session.id }) current.sessions + session else current.sessions
        return current.copy(sessions = sessions, timer = null) to TimerEvent(TimerEventKind.COMPLETED, timer.projectTitle, session?.id)
    }
    private suspend fun mutate(change: (AppState) -> AppState) = withContext(Dispatchers.IO) {
        ready.await()
        mutex.withLock {
            val committed = database.withTransaction {
                val current = if (dao.revision() == loadedRevision) mutableState.value else load()
                val next = change(current)
                persist(current, next)
                next to dao.revision()
            }
            mutableState.value = committed.first
            loadedRevision = committed.second
        }
    }
    private suspend fun load(): AppState = AppState(
        projects = dao.projects().map { JsonCodec.readProject(JSONObject(it.payload)) },
        todos = dao.todos().map { JsonCodec.readTodo(JSONObject(it.payload)) },
        habits = dao.habits().map { JsonCodec.readHabit(JSONObject(it.payload)) },
        habitLogs = dao.habitLogs().map { JsonCodec.readHabitLog(JSONObject(it.payload)) },
        sessions = dao.sessions().map { JsonCodec.readSession(JSONObject(it.payload)) },
        progress = dao.progress().map { JsonCodec.readProgress(JSONObject(it.payload)) },
        settings = dao.settings()?.let { JsonCodec.readSettings(JSONObject(it.payload)) } ?: AppSettings(),
        timer = dao.timer()?.let { JsonCodec.readTimer(JSONObject(it.payload)) }, loading = false,
        diaries = dao.diaries().map { JsonCodec.readDiary(JSONObject(it.payload)) },
        diaryDrafts = dao.diaryDrafts().map { JsonCodec.readDiaryDraft(JSONObject(it.payload)) },
        assets = AssetBook(dao.assetAccounts().map { JsonCodec.readAssetAccount(JSONObject(it.payload)) },
            dao.assetSnapshots().map { JsonCodec.readAssetSnapshot(JSONObject(it.payload)) },
            dao.wishes().map { JsonCodec.readWish(JSONObject(it.payload)) }),
        jobOpportunities = dao.jobOpportunities().map { JsonCodec.readJobOpportunity(JSONObject(it.payload)) },
        autoApply = AutoApplyBook(dao.autoApplySettings()?.let { JsonCodec.readAutoApplySettings(JSONObject(it.payload)) } ?: AutoApplySettings(),
            dao.autoApplyRecords().map { JsonCodec.readAutoApplyRecord(JSONObject(it.payload)) }),
        musicTracks = dao.musicTracks().map { JsonCodec.readMusicTrack(JSONObject(it.payload)) },
        musicListens = dao.musicListens().map { JsonCodec.readMusicListen(JSONObject(it.payload)) },
        musicPlaylists = dao.musicPlaylists().map { JsonCodec.readMusicPlaylist(JSONObject(it.payload)) }
    )

    private suspend fun persist(old: AppState, next: AppState) {
        if (old == next) return
        sync(old.projects, next.projects, { it.id }, dao::removeProjects) { changed -> dao.putProjects(changed.map { (index, item) -> ProjectRow(item.id, JsonCodec.project(item).toString(), index) }) }
        sync(old.todos, next.todos, { it.id }, dao::removeTodos) { changed -> dao.putTodos(changed.map { (index, item) -> TodoRow(item.id, JsonCodec.todo(item).toString(), index) }) }
        sync(old.habits, next.habits, { it.id }, dao::removeHabits) { changed -> dao.putHabits(changed.map { (index, item) -> HabitRow(item.id, JsonCodec.habit(item).toString(), index) }) }
        sync(old.habitLogs, next.habitLogs, { "${it.habitId}|${it.date}" }, dao::removeHabitLogs) { changed -> dao.putHabitLogs(changed.map { (index, item) -> HabitLogRow("${item.habitId}|${item.date}", JsonCodec.habitLog(item).toString(), index) }) }
        sync(old.sessions, next.sessions, { it.id }, dao::removeSessions) { changed -> dao.putSessions(changed.map { (index, item) -> SessionRow(item.id, JsonCodec.session(item).toString(), index) }) }
        sync(old.progress, next.progress, { it.id }, dao::removeProgress) { changed -> dao.putProgress(changed.map { (index, item) -> ProgressRow(item.id, JsonCodec.progress(item).toString(), index) }) }
        sync(old.diaries, next.diaries, { it.id }, dao::removeDiaries) { changed -> dao.putDiaries(changed.map { (index, item) -> DiaryRow(item.id, JsonCodec.diary(item).toString(), index) }) }
        sync(old.diaryDrafts, next.diaryDrafts, { it.key }, dao::removeDiaryDrafts) { changed -> dao.putDiaryDrafts(changed.map { (index, item) -> DiaryDraftRow(item.key, JsonCodec.diaryDraft(item).toString(), index) }) }
        sync(old.assets.accounts, next.assets.accounts, { it.id }, dao::removeAssetAccounts) { changed -> dao.putAssetAccounts(changed.map { (index, item) -> AssetAccountRow(item.id, JsonCodec.assetAccount(item).toString(), index) }) }
        sync(old.assets.snapshots, next.assets.snapshots, { it.id }, dao::removeAssetSnapshots) { changed -> dao.putAssetSnapshots(changed.map { (index, item) -> AssetSnapshotRow(item.id, JsonCodec.assetSnapshot(item).toString(), index) }) }
        sync(old.assets.wishes, next.assets.wishes, { it.id }, dao::removeWishes) { changed -> dao.putWishes(changed.map { (index, item) -> WishRow(item.id, JsonCodec.wish(item).toString(), index) }) }
        sync(old.jobOpportunities, next.jobOpportunities, { it.id }, dao::removeJobOpportunities) { changed -> dao.putJobOpportunities(changed.map { (index, item) -> JobOpportunityRow(item.id, JsonCodec.jobOpportunity(item).toString(), index) }) }
        sync(old.autoApply.records, next.autoApply.records, { it.id }, dao::removeAutoApplyRecords) { changed -> dao.putAutoApplyRecords(changed.map { (index, item) -> AutoApplyRecordRow(item.id, JsonCodec.autoApplyRecord(item).toString(), index) }) }
        if (old.autoApply.settings != next.autoApply.settings) dao.putAutoApplySettings(AutoApplySettingsRow(payload = JsonCodec.autoApplySettings(next.autoApply.settings).toString()))
        sync(old.musicTracks, next.musicTracks, { it.id }, dao::removeMusicTracks) { changed -> dao.putMusicTracks(changed.map { (index, item) -> MusicTrackRow(item.id, JsonCodec.musicTrack(item).toString(), index) }) }
        sync(old.musicListens, next.musicListens, { it.id }, dao::removeMusicListens) { changed -> dao.putMusicListens(changed.map { (index, item) -> MusicListenRow(item.id, JsonCodec.musicListen(item).toString(), index) }) }
        sync(old.musicPlaylists, next.musicPlaylists, { it.id }, dao::removeMusicPlaylists) { changed -> dao.putMusicPlaylists(changed.map { (index, item) -> MusicPlaylistRow(item.id, JsonCodec.musicPlaylist(item).toString(), index) }) }
        if (old.settings != next.settings) dao.putSettings(SettingsRow(payload = JsonCodec.settings(next.settings).toString()))
        if (old.timer != next.timer) {
            if (next.timer == null) dao.clearTimer() else dao.putTimer(TimerRow(payload = JsonCodec.timer(next.timer).toString()))
        }
        dao.bumpRevision()
    }
    private suspend fun <T> sync(old: List<T>, next: List<T>, key: (T) -> String, remove: suspend (List<String>) -> Unit, put: suspend (List<IndexedValue<T>>) -> Unit) {
        if (old == next) return
        val ids = next.map(key).toSet()
        old.map(key).filterNot { it in ids }.chunked(SQLITE_BATCH_SIZE).forEach { remove(it) }
        val previous = old.withIndex().associateBy { key(it.value) }
        val changed = next.withIndex().filter { previous[key(it.value)] != it }
        if (changed.isNotEmpty()) put(changed)
    }
    private fun <T> upsert(items: List<T>, value: T, key: (T) -> String): List<T> =
        if (items.any { key(it) == key(value) }) items.map { if (key(it) == key(value)) value else it } else items + value
    private fun id() = UUID.randomUUID().toString()

    private companion object {
        const val CHECKPOINT_DELAY_MS = 4000L
        const val SQLITE_BATCH_SIZE = 500
    }
}
