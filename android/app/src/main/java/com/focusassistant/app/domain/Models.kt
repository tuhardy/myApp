package com.focusassistant.app.domain

enum class TimerMode { COUNTDOWN, COUNTUP }
enum class TimerPhase { FOCUS, SHORT_BREAK, LONG_BREAK }
enum class TimerStatus { RUNNING, PAUSED }
enum class Period { DAY, WEEK, MONTH, YEAR }
enum class TimerEventKind { COMPLETED, TARGET_REACHED, RECOVERED }

data class Project(val id: String, val title: String, val category: String, val timerMode: TimerMode, val targetMinutes: Int?)
data class TodoStep(val id: String, val title: String, val done: Boolean = false)
/**
 * createdAt 是「放进清单的那天」的本地日期，用于计算停留天数；steps 是可选的一串小步。
 * archived 只表示放下，不删除记录。
 */
data class Todo(
    val id: String, val title: String, val category: String, val important: Boolean = false,
    val done: Boolean = false,
    val createdAt: String = "", val steps: List<TodoStep> = emptyList(), val archived: Boolean = false,
    val completedAt: Long? = null
)
data class TimeSegment(val startedAt: Long, val endedAt: Long)
data class FocusSession(
    val id: String, val projectId: String, val projectTitle: String, val category: String,
    val timerMode: TimerMode, val targetMinutes: Int?,
    val startedAt: Long, val endedAt: Long, val durationSeconds: Long,
    val segments: List<TimeSegment>, val progressPrompted: Boolean = false
)
data class ProgressEntry(val id: String, val sessionId: String, val projectId: String, val sessionEndedAt: Long, val note: String, val percent: Int?, val updatedAt: Long)
data class AppSettings(val dailyGoalMinutes: Int = 240, val usageReminders: Boolean = false, val shortBreakMinutes: Int = 5, val longBreakMinutes: Int = 15)
data class ActiveTimer(
    val sessionId: String, val projectId: String, val projectTitle: String, val category: String,
    val timerMode: TimerMode, val targetMinutes: Int?, val phase: TimerPhase, val status: TimerStatus,
    val startedAt: Long,
    val accumulatedMs: Long = 0, val anchorElapsed: Long = 0, val anchorWall: Long = startedAt,
    val bootCount: Int = 0, val segments: List<TimeSegment> = emptyList(),
    val targetNotified: Boolean = false, val recoveryPending: Boolean = false
) {
    /** 不限时的正计时没有目标，此时为 null；倒计时必定有目标。 */
    val targetMs: Long? get() = targetMinutes?.let { it * 60_000L }
    fun elapsedMs(nowElapsed: Long): Long {
        val active = accumulatedMs + if (status == TimerStatus.RUNNING) (nowElapsed - anchorElapsed).coerceAtLeast(0) else 0
        val limit = targetMs
        return if (timerMode == TimerMode.COUNTDOWN && limit != null) active.coerceAtMost(limit) else active
    }
    fun remainingSeconds(nowElapsed: Long): Long {
        val limit = targetMs ?: return 0
        return ((limit - elapsedMs(nowElapsed)).coerceAtLeast(0) + 999) / 1000
    }
    /** 无目标时永远返回 false：不限时的正计时不会“到点”。 */
    fun targetReached(nowElapsed: Long): Boolean {
        val limit = targetMs ?: return false
        return elapsedMs(nowElapsed) >= limit
    }
}
data class AppState(
    val projects: List<Project> = emptyList(), val todos: List<Todo> = emptyList(),
    val sessions: List<FocusSession> = emptyList(), val progress: List<ProgressEntry> = emptyList(),
    val settings: AppSettings = AppSettings(), val timer: ActiveTimer? = null, val loading: Boolean = true,
    /** 日记与草稿不进入现有完整备份，恢复备份时保持不变。 */
    val diaries: List<DiaryEntry> = emptyList(),
    val diaryDrafts: List<DiaryDraft> = emptyList(),
    /** 资产账户、余额快照与心愿同样不进入完整备份，恢复备份时保持不变。 */
    val assets: AssetBook = AssetBook(),
    /** 求职职位和草稿仅保存在本机，不进入现有完整备份。 */
    val jobOpportunities: List<JobOpportunity> = emptyList(),
    /** 自动投递规则与记录仅保存在本机，不进入完整备份。 */
    val autoApply: AutoApplyBook = AutoApplyBook(),
    /** 音乐曲库、歌单、音频文件与真实收听事件仅保存在本机；现有 JSON 备份不打包，恢复时原样保留。 */
    val musicTracks: List<MusicTrack> = emptyList(),
    val musicListens: List<MusicListen> = emptyList(),
    val musicPlaylists: List<MusicPlaylist> = emptyList(),
    /** 习惯与每日打卡进入完整备份；旧备份缺失时为空。 */
    val habits: List<Habit> = emptyList(),
    val habitLogs: List<HabitLog> = emptyList()
)
data class TimerEvent(val kind: TimerEventKind, val projectTitle: String, val sessionId: String? = null)
data class BackupData(
    val projects: List<Project>, val todos: List<Todo>, val sessions: List<FocusSession>, val progress: List<ProgressEntry>, val settings: AppSettings,
    val habits: List<Habit> = emptyList(), val habitLogs: List<HabitLog> = emptyList(),
)

object Validation {
    const val MAX_TIMESTAMP_MS = 253402300799999L
    const val MAX_TITLE = 80
    const val MAX_NOTE = 2000
    /** 一件事最多 8 个小步，每步 1–40 字。 */
    const val MAX_STEPS = 8
    const val MAX_STEP_TITLE = 40
    /** 小时 0–23、分钟 0–59，合计至少 1 分钟。 */
    const val MIN_MINUTES = 1
    const val MAX_MINUTES = 23 * 60 + 59
    fun project(value: Project) {
        require(value.id.isNotBlank() && value.id.length <= 128) { "项目标识无效" }
        require(value.title.isNotBlank() && value.title.length <= MAX_TITLE) { "项目名称须为 1–80 个字符" }
        require(value.category.length <= MAX_TITLE) { "分类过长" }
        target(value.timerMode, value.targetMinutes)
    }
    /** 倒计时必须有目标；正计时可以不设目标（不限时）。 */
    fun target(mode: TimerMode, minutes: Int?) {
        if (minutes == null) {
            require(mode == TimerMode.COUNTUP) { "倒计时必须设置时长" }
            return
        }
        require(minutes in MIN_MINUTES..MAX_MINUTES) { "时长须为 1 分钟至 23 小时 59 分钟" }
    }
    fun todo(value: Todo) {
        require(value.id.isNotBlank() && value.id.length <= 128) { "待办标识无效" }
        require(value.title.isNotBlank() && value.title.length <= MAX_TITLE && value.category.length <= MAX_TITLE) { "待办名称或分类无效" }
        require(value.createdAt.isBlank() || DATE_KEY.matches(value.createdAt)) { "放入日期须为 YYYY-MM-DD" }
        require(value.completedAt == null || value.completedAt in 0..MAX_TIMESTAMP_MS) { "完成日期无效" }
        require(value.steps.size <= MAX_STEPS) { "每件事最多 $MAX_STEPS 个小步" }
        val ids = value.steps.map { it.id }
        require(ids.all { it.isNotBlank() && it.length <= 128 } && ids.toSet().size == ids.size) { "小步标识缺失或重复" }
        value.steps.forEach { require(it.title.isNotBlank() && it.title.length <= MAX_STEP_TITLE) { "小步名称须为 1–$MAX_STEP_TITLE 个字符" } }
    }
    fun habit(value: Habit) {
        require(value.id.isNotBlank() && value.id.length <= 128) { "习惯标识无效" }
        require(value.title.isNotBlank() && value.title.length <= MAX_TITLE && value.category.length <= MAX_TITLE) { "习惯名称或分类无效" }
        require(runCatching { java.time.LocalDate.parse(value.createdAt) }.isSuccess) { "习惯开始日期须为 YYYY-MM-DD" }
        require(value.weekdays.all { it in 0..6 } && value.weekdays == value.weekdays.distinct().sorted()) { "习惯重复日期无效" }
        when (value.frequency) {
            HabitFrequency.DAILY -> require(value.weekdays.isEmpty()) { "每天习惯不需要选择星期" }
            HabitFrequency.WEEKLY -> require(value.weekdays.isNotEmpty()) { "请至少选择一个星期。" }
        }
    }
    fun habitLog(value: HabitLog) {
        require(value.habitId.isNotBlank() && value.habitId.length <= 128) { "习惯记录标识无效" }
        require(runCatching { java.time.LocalDate.parse(value.date) }.isSuccess) { "打卡日期须为 YYYY-MM-DD" }
        require(value.completedAt in 0..MAX_TIMESTAMP_MS) { "打卡时间无效" }
    }
    private val DATE_KEY = Regex("""^\d{4}-\d{2}-\d{2}$""")
    fun settings(value: AppSettings) {
        require(value.dailyGoalMinutes in 1..1440) { "每日目标须为 1–1440 分钟" }
        require(value.shortBreakMinutes in 1..120 && value.longBreakMinutes in 1..120) { "休息时长须为 1–120 分钟" }
    }
    fun progress(note: String, percent: Int?) {
        require(note.isNotBlank() && note.length <= MAX_NOTE) { "进度文字须为 1–2000 个字符" }
        require(percent == null || percent in 0..100) { "完成度须为 0–100" }
    }
}

/** 专注项时长输入：直接填分钟数，±5 步进先对齐到 5 的倍数（7 按「+」得 10），夹在 1 分钟至 23 小时 59 分之间。 */
object DurationInput {
    const val STEP = 5
    const val MAX_DIGITS = 4

    fun step(minutes: Int, up: Boolean): Int {
        val next = if (up) Math.floorDiv(minutes, STEP) * STEP + STEP else -Math.floorDiv(-minutes, STEP) * STEP - STEP
        return next.coerceIn(Validation.MIN_MINUTES, Validation.MAX_MINUTES)
    }

    /** 输入框只收数字；正计时未设目标返回 null，表示不限时。 */
    fun parse(text: String, mode: TimerMode, targetEnabled: Boolean): Result<Int?> {
        if (mode == TimerMode.COUNTUP && !targetEnabled) return Result.success(null)
        val minutes = text.trim().toIntOrNull()
        if (minutes == null || minutes < Validation.MIN_MINUTES) return Result.failure(IllegalArgumentException(
            if (mode == TimerMode.COUNTUP) "目标时长至少为 1 分钟；不想设目标请点「取消目标」。" else "专注时长至少为 1 分钟。"))
        if (minutes > Validation.MAX_MINUTES) return Result.failure(IllegalArgumentException("时长最多 ${Validation.MAX_MINUTES} 分钟（23 小时 59 分钟）。"))
        return Result.success(minutes)
    }
}
