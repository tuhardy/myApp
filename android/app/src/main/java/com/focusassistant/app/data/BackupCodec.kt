package com.focusassistant.app.data

import com.focusassistant.app.domain.*
import org.json.JSONArray
import org.json.JSONObject
import org.json.JSONTokener

object BackupCodec {
    const val MAX_BYTES = 20 * 1024 * 1024
    const val MAX_PROJECTS = 10_000
    const val MAX_TODOS = 10_000
    const val MAX_HABITS = 10_000
    const val MAX_HABIT_LOGS = 200_000
    const val MAX_SESSIONS = 100_000
    const val MAX_PROGRESS = 200_000
    private const val MAX_DATE = 253402300799999L

    fun encode(state: AppState): String = JSONObject().put("kind", "focus-assistant-backup").put("version", 1)
        .put("projects", JSONArray(state.projects.map(JsonCodec::project)))
        .put("todos", JSONArray(state.todos.map(JsonCodec::todo)))
        .put("habits", JSONArray(state.habits.map(JsonCodec::habit)))
        .put("habitLogs", JSONArray(state.habitLogs.map(JsonCodec::habitLog)))
        .put("sessions", JSONArray(state.sessions.map(JsonCodec::session)))
        .put("progress", JSONArray(state.progress.map(JsonCodec::progress)))
        .put("settings", JsonCodec.settings(state.settings)).toString()

    fun decode(text: String): BackupData {
        require(text.length <= MAX_BYTES && text.toByteArray(Charsets.UTF_8).size <= MAX_BYTES) { "备份不可超过 20 MiB" }
        val tokener = JSONTokener(text.removePrefix("\uFEFF"))
        val root = tokener.nextValue() as? JSONObject ?: error("备份必须为 JSON 对象")
        require(tokener.nextClean() == '\u0000') { "备份包含多余内容" }
        require(root.string("kind") == "focus-assistant-backup" && root.integer("version") == 1) { "不是受支持的完整备份（统计导出不可用于恢复）" }
        val data = BackupData(
            root.objects("projects", MAX_PROJECTS).map(JsonCodec::readProject),
            root.objects("todos", MAX_TODOS).map(JsonCodec::readTodo),
            root.objects("sessions", MAX_SESSIONS).map(JsonCodec::readSession),
            root.objects("progress", MAX_PROGRESS).map(JsonCodec::readProgress),
            JsonCodec.readSettings(root.getJSONObject("settings")),
            habits = if (root.has("habits")) root.objects("habits", MAX_HABITS).map(JsonCodec::readHabit) else emptyList(),
            habitLogs = if (root.has("habitLogs")) root.objects("habitLogs", MAX_HABIT_LOGS).map(JsonCodec::readHabitLog) else emptyList())
        validate(data)
        return data
    }

    fun validate(data: BackupData) {
        require(data.projects.size <= MAX_PROJECTS && data.todos.size <= MAX_TODOS && data.habits.size <= MAX_HABITS && data.habitLogs.size <= MAX_HABIT_LOGS && data.sessions.size <= MAX_SESSIONS && data.progress.size <= MAX_PROGRESS) { "备份记录数超出限制" }
        fun ids(values: List<String>) {
            require(values.all { it.isNotBlank() && it.length <= 128 } && values.toSet().size == values.size) { "记录标识缺失、重复或过长" }
        }
        fun date(value: Long) { require(value in 0..MAX_DATE) { "日期无效" } }
        ids(data.projects.map { it.id }); ids(data.todos.map { it.id }); ids(data.habits.map { it.id }); ids(data.sessions.map { it.id }); ids(data.progress.map { it.id })
        require(data.habitLogs.map { it.habitId to it.date }.distinct().size == data.habitLogs.size) { "同一天的习惯打卡记录重复" }
        data.projects.forEach(Validation::project)
        data.todos.forEach(Validation::todo)
        data.habits.forEach(Validation::habit)
        val habitIds = data.habits.mapTo(mutableSetOf()) { it.id }
        data.habitLogs.forEach { log -> Validation.habitLog(log); require(log.habitId in habitIds) { "打卡记录引用的习惯不存在" } }
        Validation.settings(data.settings)
        data.sessions.forEach { session ->
            Validation.project(Project(session.projectId, session.projectTitle, session.category, session.timerMode, session.targetMinutes))
            date(session.startedAt); date(session.endedAt)
            require(session.endedAt > session.startedAt && session.durationSeconds in 1..(MAX_DATE / 1000)) { "记录时长无效" }
            require(session.timerMode != TimerMode.COUNTDOWN || session.durationSeconds <= requireNotNull(session.targetMinutes) { "倒计时记录缺少目标时长" } * 60L) { "倒计时时长超出目标" }
            require(session.segments.isNotEmpty() && session.segments.size <= 10000) { "活动片段无效" }
            var previous = session.startedAt
            var total = 0L
            session.segments.forEach { segment ->
                require(segment.startedAt >= previous && segment.endedAt > segment.startedAt && segment.endedAt <= session.endedAt) { "活动片段重叠或超出记录范围" }
                total += segment.endedAt - segment.startedAt
                previous = segment.endedAt
            }
            require(total == session.durationSeconds * 1000) { "活动片段与有效时长不一致" }
        }
        val sessions = data.sessions.associateBy { it.id }
        data.progress.forEach { entry ->
            Validation.progress(entry.note, entry.percent)
            val session = sessions[entry.sessionId] ?: error("进度引用的专注记录不存在")
            require(entry.projectId == session.projectId && entry.sessionEndedAt == session.endedAt) { "进度快照与专注记录不一致" }
            date(entry.updatedAt)
        }
        require(encode(AppState(data.projects, data.todos, data.sessions, data.progress, data.settings, habits = data.habits, habitLogs = data.habitLogs)).toByteArray(Charsets.UTF_8).size <= MAX_BYTES) { "备份不可超过 20 MiB" }
    }
}

internal fun JSONObject.string(key: String): String = get(key).let { require(it is String) { "$key 必须为文字" }; it }
/** 新版本才有的文字字段：缺失时为空串。 */
internal fun JSONObject.optionalString(key: String): String = if (has(key)) string(key) else ""
internal fun JSONObject.long(key: String): Long = get(key).let { require(it is Int || it is Long) { "$key 必须为整数" }; (it as Number).toLong() }
internal fun JSONObject.integer(key: String): Int = long(key).let { require(it in Int.MIN_VALUE..Int.MAX_VALUE) { "$key 超出整数范围" }; it.toInt() }
internal fun JSONObject.boolean(key: String): Boolean = get(key).let { require(it is Boolean) { "$key 必须为布尔值" }; it }
/** 目标时长可为 null（不限时的正计时）。键必须存在，避免把损坏的备份当成不限时。 */
internal fun JSONObject.nullableInteger(key: String): Int? { require(has(key)) { "缺少 $key" }; return if (isNull(key)) null else integer(key) }
internal fun JSONObject.objects(key: String, limit: Int): List<JSONObject> {
    val array = getJSONArray(key)
    require(array.length() <= limit) { "$key 记录过多" }
    return (0 until array.length()).map { array.getJSONObject(it) }
}
internal fun JSONObject.strings(key: String): List<String> {
    val array = getJSONArray(key)
    return (0 until array.length()).map { index -> array.get(index).let { require(it is String) { "$key 必须为文字列表" }; it } }
}
internal fun JSONObject.integers(key: String): List<Int> {
    val array = getJSONArray(key)
    return (0 until array.length()).map { index -> array.get(index).let { require(it is Int || it is Long) { "$key 必须为整数列表" }; (it as Number).toLong() }.let {
        require(it in Int.MIN_VALUE..Int.MAX_VALUE) { "$key 超出整数范围" }; it.toInt()
    } }
}

internal object JsonCodec {
    private fun nullable(value: Any?): Any = value ?: JSONObject.NULL
    fun project(value: Project): JSONObject = JSONObject().put("id", value.id).put("title", value.title).put("category", value.category).put("timerMode", value.timerMode.name).put("targetMinutes", nullable(value.targetMinutes))
    fun readProject(value: JSONObject) = Project(value.string("id"), value.string("title"), value.string("category"), TimerMode.valueOf(value.string("timerMode")), value.nullableInteger("targetMinutes"))
    fun step(value: TodoStep): JSONObject = JSONObject().put("id", value.id).put("title", value.title).put("done", value.done)
    fun readStep(value: JSONObject) = TodoStep(value.string("id"), value.string("title"), value.boolean("done"))
    fun todo(value: Todo): JSONObject = JSONObject().put("id", value.id).put("title", value.title).put("category", value.category).put("important", value.important).put("done", value.done)
        .put("createdAt", value.createdAt).put("steps", JSONArray(value.steps.map(::step))).put("archived", value.archived)
        .put("completedAt", nullable(value.completedAt))
    /** 旧备份缺失的日期读为空、小步读为空列表、放下状态读为否，不臆造历史。 */
    fun readTodo(value: JSONObject) = Todo(value.string("id"), value.string("title"), value.string("category"), value.boolean("important"), value.boolean("done"),
        if (value.has("createdAt")) value.string("createdAt") else "",
        if (value.has("steps")) value.objects("steps", Validation.MAX_STEPS).map(::readStep) else emptyList(),
        if (value.has("archived")) value.boolean("archived") else false,
        if (!value.has("completedAt") || value.isNull("completedAt")) null else value.long("completedAt").also {
            require(it in 0..Validation.MAX_TIMESTAMP_MS) { "完成日期无效" }
        })
    fun habit(value: Habit): JSONObject = JSONObject().put("id", value.id).put("title", value.title).put("category", value.category)
        .put("frequency", value.frequency.name.lowercase()).put("weekdays", JSONArray(value.weekdays))
        .put("createdAt", value.createdAt).put("archived", value.archived)
    fun readHabit(value: JSONObject) = Habit(value.string("id"), value.string("title"), value.string("category"),
        HabitFrequency.valueOf(value.string("frequency").uppercase()), value.integers("weekdays"), value.string("createdAt"), value.boolean("archived"))
    fun habitLog(value: HabitLog): JSONObject = JSONObject().put("habitId", value.habitId).put("date", value.date).put("completedAt", value.completedAt)
    fun readHabitLog(value: JSONObject) = HabitLog(value.string("habitId"), value.string("date"), value.long("completedAt"))
    fun segment(value: TimeSegment): JSONObject = JSONObject().put("startedAt", value.startedAt).put("endedAt", value.endedAt)
    fun readSegment(value: JSONObject) = TimeSegment(value.long("startedAt"), value.long("endedAt"))
    fun session(value: FocusSession): JSONObject = JSONObject().put("id", value.id).put("projectId", value.projectId).put("projectTitle", value.projectTitle).put("category", value.category)
        .put("timerMode", value.timerMode.name).put("targetMinutes", nullable(value.targetMinutes))
        .put("startedAt", value.startedAt).put("endedAt", value.endedAt).put("durationSeconds", value.durationSeconds).put("segments", JSONArray(value.segments.map(::segment))).put("progressPrompted", value.progressPrompted)
    fun readSession(value: JSONObject) = FocusSession(value.string("id"), value.string("projectId"), value.string("projectTitle"), value.string("category"), TimerMode.valueOf(value.string("timerMode")), value.nullableInteger("targetMinutes"),
        value.long("startedAt"), value.long("endedAt"), value.long("durationSeconds"), value.objects("segments", 10000).map(::readSegment), value.boolean("progressPrompted"))
    fun progress(value: ProgressEntry): JSONObject = JSONObject().put("id", value.id).put("sessionId", value.sessionId).put("projectId", value.projectId).put("sessionEndedAt", value.sessionEndedAt).put("note", value.note).put("percent", nullable(value.percent)).put("updatedAt", value.updatedAt)
    fun readProgress(value: JSONObject): ProgressEntry {
        require(value.has("percent")) { "缺少 percent" }
        return ProgressEntry(value.string("id"), value.string("sessionId"), value.string("projectId"), value.long("sessionEndedAt"), value.string("note"), if (value.isNull("percent")) null else value.integer("percent"), value.long("updatedAt"))
    }
    fun musicTrack(value: MusicTrack): JSONObject = JSONObject().put("id", value.id).put("title", value.title).put("artist", value.artist)
        .put("durationSeconds", value.durationSeconds).put("audioFile", value.audioFile).put("coverFile", value.coverFile)
        .put("contentHash", value.contentHash).put("fileBytes", value.fileBytes).put("importedAt", value.importedAt)
        .put("sourceBvid", value.sourceBvid).put("sourceCid", value.sourceCid)
        .put("sourceTreeUri", value.sourceTreeUri).put("sourceDirectoryId", value.sourceDirectoryId)
        .put("sourceAudioId", value.sourceAudioId).put("sourceCoverId", value.sourceCoverId).put("sourcePathLabel", value.sourcePathLabel)
    fun readMusicTrack(value: JSONObject) = MusicTrack(value.string("id"), value.string("title"), value.string("artist"), value.long("durationSeconds"),
        value.string("audioFile"), value.string("coverFile"), value.string("contentHash"), value.long("fileBytes"),
        value.long("importedAt"), value.string("sourceBvid"), value.long("sourceCid"),
        value.optionalString("sourceTreeUri"), value.optionalString("sourceDirectoryId"), value.optionalString("sourceAudioId"),
        value.optionalString("sourceCoverId"), value.optionalString("sourcePathLabel"))
    fun musicListen(value: MusicListen): JSONObject = JSONObject().put("id", value.id).put("trackId", value.trackId)
        .put("playedAt", value.playedAt).put("seconds", value.seconds ?: 0)
    fun readMusicListen(value: JSONObject) = MusicListen(value.string("id"), value.string("trackId"), value.long("playedAt"), value.long("seconds"))
    fun musicPlaylist(value: MusicPlaylist): JSONObject = JSONObject().put("id", value.id).put("name", value.name)
        .put("trackIds", JSONArray(value.trackIds))
    fun readMusicPlaylist(value: JSONObject) = MusicPlaylist(value.string("id"), value.string("name"), value.strings("trackIds"))
    fun settings(value: AppSettings): JSONObject = JSONObject().put("dailyGoalMinutes", value.dailyGoalMinutes).put("usageReminders", value.usageReminders).put("shortBreakMinutes", value.shortBreakMinutes).put("longBreakMinutes", value.longBreakMinutes)
    fun readSettings(value: JSONObject) = AppSettings(value.integer("dailyGoalMinutes"), value.boolean("usageReminders"), value.integer("shortBreakMinutes"), value.integer("longBreakMinutes"))
    fun timer(value: ActiveTimer): JSONObject = JSONObject().put("sessionId", value.sessionId).put("projectId", value.projectId).put("projectTitle", value.projectTitle).put("category", value.category)
        .put("timerMode", value.timerMode.name).put("targetMinutes", nullable(value.targetMinutes)).put("phase", value.phase.name).put("status", value.status.name)
        .put("startedAt", value.startedAt).put("accumulatedMs", value.accumulatedMs)
        .put("anchorElapsed", value.anchorElapsed).put("anchorWall", value.anchorWall).put("bootCount", value.bootCount).put("segments", JSONArray(value.segments.map(::segment)))
        .put("targetNotified", value.targetNotified).put("recoveryPending", value.recoveryPending)
    fun diary(value: DiaryEntry): JSONObject = JSONObject().put("id", value.id).put("title", value.title).put("text", value.text)
        .put("photos", JSONArray(value.photos.map { JSONObject().put("id", it.id).put("file", it.file) }))
        .put("audios", JSONArray(value.audios.map { JSONObject().put("id", it.id).put("file", it.file).put("durationMs", it.durationMs) }))
        .put("occurredAt", value.occurredAt).put("createdAt", value.createdAt).put("updatedAt", value.updatedAt)
        .put("deletedAt", nullable(value.deletedAt))
    fun readDiary(value: JSONObject) = DiaryEntry(value.string("id"), value.string("title"), value.string("text"),
        value.objects("photos", Int.MAX_VALUE).map { DiaryPhoto(it.string("id"), it.string("file")) },
        value.objects("audios", Int.MAX_VALUE).map { DiaryAudio(it.string("id"), it.string("file"), it.long("durationMs")) },
        value.long("occurredAt"), value.long("createdAt"), value.long("updatedAt"),
        if (!value.has("deletedAt") || value.isNull("deletedAt")) null else value.long("deletedAt")
    ).also { DiaryRules.validate(it) }
    fun diaryDraft(value: DiaryDraft): JSONObject = JSONObject().put("key", value.key).put("entryId", nullable(value.entryId))
        .put("title", value.title).put("text", value.text).put("occurredAt", value.occurredAt).put("updatedAt", value.updatedAt)
        .put("photos", JSONArray(value.photos.map { JSONObject().put("id", it.id).put("file", it.file) }))
        .put("audios", JSONArray(value.audios.map { JSONObject().put("id", it.id).put("file", it.file).put("durationMs", it.durationMs) }))
    fun readDiaryDraft(value: JSONObject) = DiaryDraft(value.string("key"),
        if (!value.has("entryId") || value.isNull("entryId")) null else value.string("entryId"),
        value.string("title"), value.string("text"), value.long("occurredAt"),
        value.objects("photos", Int.MAX_VALUE).map { DiaryPhoto(it.string("id"), it.string("file")) },
        value.objects("audios", Int.MAX_VALUE).map { DiaryAudio(it.string("id"), it.string("file"), it.long("durationMs")) },
        value.long("updatedAt")
    ).also { DiaryRules.validateDraft(it) }
    fun assetAccount(value: AssetAccount): JSONObject = JSONObject().put("id", value.id).put("name", value.name).put("kind", value.kind.name)
    fun readAssetAccount(value: JSONObject) = AssetAccount(value.string("id"), value.string("name"), AssetKind.valueOf(value.string("kind"))).also { AssetRules.validateAccount(it) }
    fun assetSnapshot(value: AssetSnapshot): JSONObject = JSONObject().put("id", value.id).put("accountId", value.accountId).put("date", value.date).put("amountCents", value.amountCents).put("note", value.note)
    fun readAssetSnapshot(value: JSONObject) = AssetSnapshot(value.string("id"), value.string("accountId"), value.string("date"), value.long("amountCents"), value.string("note")).also { AssetRules.validateSnapshot(it) }
    fun wish(value: Wish): JSONObject = JSONObject().put("id", value.id).put("name", value.name).put("targetCents", value.targetCents).put("deadline", nullable(value.deadline)).put("accountId", nullable(value.accountId)).put("scope", value.scope.name).put("archived", value.archived)
    fun readWish(value: JSONObject) = Wish(value.string("id"), value.string("name"), value.long("targetCents"),
        if (value.isNull("deadline")) null else value.string("deadline"),
        if (value.has("accountId") && !value.isNull("accountId")) value.string("accountId") else if (!value.has("scope") || value.string("scope") == WishScope.ACCOUNT.name) "" else null,
        value.boolean("archived"), if (value.has("scope")) WishScope.valueOf(value.string("scope")) else WishScope.ACCOUNT).also { AssetRules.validateWish(it) }
    fun jobOpportunity(value: JobOpportunity): JSONObject = JSONObject().put("id", value.id).put("company", value.company).put("position", value.position)
        .put("description", value.description).put("message", value.message).put("status", value.status.name)
        .put("createdAt", value.createdAt).put("updatedAt", value.updatedAt)
        .put("note", value.note).put("salary", value.salary).put("source", value.source.name).put("preset", value.preset).put("outcome", nullable(value.outcome?.name)).put("platform", nullable(value.platform?.name))
    // 0.9.11 及以前没有备注、来源、方案与手动结果，读取时给默认值。
    fun readJobOpportunity(value: JSONObject) = JobOpportunity(value.string("id"), value.string("company"), value.string("position"),
        value.string("description"), value.string("message"), JobAssistStatus.valueOf(value.string("status")), value.long("createdAt"), value.long("updatedAt"),
        value.optionalString("note"), value.optionalString("salary"), if (value.has("source")) JobSource.valueOf(value.string("source")) else JobSource.MANUAL,
        value.optionalString("preset"), if (!value.has("outcome") || value.isNull("outcome")) null else JobOutcome.valueOf(value.string("outcome")),
        if (!value.has("platform") || value.isNull("platform")) null else JobPlatform.valueOf(value.string("platform")))
        .also { JobAssistRules.validate(it) }
    fun autoApplySettings(value: AutoApplySettings): JSONObject = JSONObject()
        .put("includeKeywords", JSONArray(value.includeKeywords)).put("excludeKeywords", JSONArray(value.excludeKeywords))
        .put("minSalaryK", nullable(value.minSalaryK)).put("city", value.city).put("companyBlacklist", JSONArray(value.companyBlacklist))
        .put("dailyLimit", value.dailyLimit).put("stepDelayMs", value.stepDelayMs).put("greeting", value.greeting)
        .put("riskAccepted", value.riskAccepted).put("calibratedVersion", nullable(value.calibratedVersion))
        .put("resumes", JSONArray(value.resumes.map { JSONObject().put("id", it.id).put("name", it.name).put("keywords", JSONArray(it.keywords)).put("isDefault", it.isDefault) }))
        .put("resumeCalibratedVersion", nullable(value.resumeCalibratedVersion))
        .put("presets", JSONArray(value.presets.map {
            JSONObject().put("id", it.id).put("name", it.name).put("includeKeywords", JSONArray(it.includeKeywords)).put("excludeKeywords", JSONArray(it.excludeKeywords))
                .put("minSalaryK", nullable(it.minSalaryK)).put("city", it.city).put("greeting", it.greeting)
        }))
        .put("activePresetId", nullable(value.activePresetId))
        .put("platform", value.platform.name).put("zhaopinDailyLimit", value.zhaopinDailyLimit).put("zhaopinCalibratedVersion", nullable(value.zhaopinCalibratedVersion))
        .put("hideTargetPage", value.hideTargetPage).put("showOverlay", value.showOverlay)
    fun readAutoApplySettings(value: JSONObject) = AutoApplySettings(value.strings("includeKeywords"), value.strings("excludeKeywords"),
        value.nullableInteger("minSalaryK"), value.string("city"), value.strings("companyBlacklist"), value.integer("dailyLimit"), value.long("stepDelayMs"),
        value.string("greeting"), value.boolean("riskAccepted"), if (value.isNull("calibratedVersion")) null else value.string("calibratedVersion"),
        // 0.9.8 没有简历字段；0.9.9 存的是「关键词=简历名称」规则，转换为不设默认的简历。
        when {
            value.has("resumes") -> value.objects("resumes", AutoApplyRules.MAX_RESUMES).map { ResumeProfile(it.string("id"), it.string("name"), it.strings("keywords"), it.boolean("isDefault")) }
            value.has("resumeRules") -> value.objects("resumeRules", AutoApplyRules.MAX_RESUMES).mapIndexed { index, it -> ResumeProfile("legacy-$index", it.string("resumeName"), it.strings("keywords")) }
            else -> emptyList()
        },
        if (!value.has("resumeCalibratedVersion") || value.isNull("resumeCalibratedVersion")) null else value.string("resumeCalibratedVersion"),
        // 0.9.11 及以前没有筛选方案。
        if (value.has("presets")) value.objects("presets", AutoApplyRules.MAX_PRESETS).map {
            FilterPreset(it.string("id"), it.string("name"), it.strings("includeKeywords"), it.strings("excludeKeywords"), it.nullableInteger("minSalaryK"), it.string("city"), it.string("greeting"))
        } else emptyList(),
        if (!value.has("activePresetId") || value.isNull("activePresetId")) null else value.string("activePresetId"),
        // 0.9.12 及以前只有 BOSS。
        if (value.has("platform")) JobPlatform.valueOf(value.string("platform")) else JobPlatform.BOSS,
        if (value.has("zhaopinDailyLimit")) value.integer("zhaopinDailyLimit") else AutoApplyRules.DEFAULT_DAILY_LIMIT,
        if (!value.has("zhaopinCalibratedVersion") || value.isNull("zhaopinCalibratedVersion")) null else value.string("zhaopinCalibratedVersion"),
        if (value.has("hideTargetPage")) value.boolean("hideTargetPage") else true,
        if (value.has("showOverlay")) value.boolean("showOverlay") else true)
        .also { AutoApplyRules.validateSettings(it) }
    fun autoApplyRecord(value: AutoApplyRecord): JSONObject = JSONObject().put("id", value.id).put("jobKey", value.jobKey).put("company", value.company)
        .put("position", value.position).put("salary", value.salary).put("at", value.at).put("result", value.result.name).put("note", value.note).put("preset", value.preset).put("platform", value.platform.name)
    fun readAutoApplyRecord(value: JSONObject) = AutoApplyRecord(value.string("id"), value.string("jobKey"), value.string("company"), value.string("position"),
        value.string("salary"), value.long("at"), AutoApplyResult.valueOf(value.string("result")), value.string("note"), value.optionalString("preset"),
        if (value.has("platform")) JobPlatform.valueOf(value.string("platform")) else JobPlatform.BOSS).also { AutoApplyRules.validateRecord(it) }
    fun readTimer(value: JSONObject) = ActiveTimer(value.string("sessionId"), value.string("projectId"), value.string("projectTitle"), value.string("category"), TimerMode.valueOf(value.string("timerMode")), value.nullableInteger("targetMinutes"),
        TimerPhase.valueOf(value.string("phase")), TimerStatus.valueOf(value.string("status")), value.long("startedAt"),
        value.long("accumulatedMs"), value.long("anchorElapsed"), value.long("anchorWall"), value.integer("bootCount"), value.objects("segments", 10000).map(::readSegment), value.boolean("targetNotified"), value.boolean("recoveryPending"))
}
