package com.focusassistant.app.domain

import com.focusassistant.app.data.BackupCodec
import com.focusassistant.app.data.ExportCodec
import com.focusassistant.app.data.JsonCodec
import java.time.LocalDate
import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Test

class BackupCodecTest {
    private val project = Project("p", "学习", "分类", TimerMode.COUNTUP, 25)
    private val session = FocusSession("s", "p", "学习快照", "分类", TimerMode.COUNTUP, 25,
        startedAt = 100_000, endedAt = 102_000, durationSeconds = 2, segments = listOf(TimeSegment(100_000, 102_000)))
    private val progress = ProgressEntry("r", "s", "p", 102_000, "已完成第一步", null, 103_000)
    private fun state() = AppState(listOf(project), listOf(Todo("t", "待办", "分类")), listOf(session), listOf(progress), loading = false)
    private fun root() = JSONObject(BackupCodec.encode(state()))
    private fun rejected(root: JSONObject) {
        try { BackupCodec.decode(root.toString()); fail("应拒绝无效备份") } catch (error: Exception) { assertNotNull(error.message) }
    }

    private fun assertNoLegacyFields(value: JSONObject) {
        listOf("estimate", "taskId", "taskTitle", "taskStepId").forEach { key -> assertFalse("不应写出 $key", value.has(key)) }
    }
    private fun assertBackupHasNoLegacyFields(root: JSONObject) {
        listOf("todos", "sessions").forEach { key ->
            val values = root.getJSONArray(key)
            repeat(values.length()) { assertNoLegacyFields(values.getJSONObject(it)) }
        }
    }
    private fun legacyValues(): List<Any> = listOf(
        "旧待办", "", "过长".repeat(Validation.MAX_TITLE), 3, 0, -1, Long.MAX_VALUE, 1.5, true,
        JSONObject.NULL, JSONObject().put("broken", true), org.json.JSONArray().put("broken")
    )
    private fun reencode(data: BackupData) = JSONObject(BackupCodec.encode(
        AppState(data.projects, data.todos, data.sessions, data.progress, data.settings, habits = data.habits, habitLogs = data.habitLogs)))

    @Test fun completeBackupRoundTripPreservesImmutableHistoryAndSettings() {
        val expected = state()
        val encoded = BackupCodec.encode(expected)
        assertBackupHasNoLegacyFields(JSONObject(encoded))
        val restored = BackupCodec.decode(encoded)
        assertEquals(expected.projects, restored.projects); assertEquals(expected.todos, restored.todos)
        assertEquals(expected.sessions, restored.sessions); assertEquals(expected.progress, restored.progress)
        assertEquals(expected.settings, restored.settings)
        assertEquals(restored, BackupCodec.decode(reencode(restored).toString()))
    }
    @Test fun legacyTodoAndSessionFieldsAreIgnoredAndNeverReencoded() {
        val expected = BackupCodec.decode(BackupCodec.encode(state()))
        legacyValues().forEach { value ->
            val root = root()
            root.getJSONArray("todos").getJSONObject(0).put("estimate", value)
            root.getJSONArray("sessions").getJSONObject(0).put("taskId", value).put("taskTitle", value)
                .put("taskStepId", value)
            val restored = BackupCodec.decode(root.toString())
            assertEquals(expected, restored)
            assertBackupHasNoLegacyFields(reencode(restored))
        }
    }
    @Test fun unpairedLegacySessionFieldsAreIgnored() {
        listOf("taskId", "taskTitle").forEach { key ->
            legacyValues().forEach { value ->
                val root = root()
                root.getJSONArray("sessions").getJSONObject(0).put(key, value)
                val restored = BackupCodec.decode(root.toString())
                assertEquals(session, restored.sessions.single())
                assertBackupHasNoLegacyFields(reencode(restored))
            }
        }
    }
    @Test fun habitsRoundTripAndLegacyBackupsRemainEmpty() {
        val habit = Habit("h", "阅读", "个人成长", HabitFrequency.WEEKLY, listOf(0, 2), "2026-01-01")
        val log = HabitLog("h", "2026-12-02", 1000)
        val restored = BackupCodec.decode(BackupCodec.encode(state().copy(habits = listOf(habit), habitLogs = listOf(log))))
        assertEquals(listOf(habit), restored.habits)
        assertEquals(listOf(log), restored.habitLogs)
        assertEquals(restored, BackupCodec.decode(reencode(restored).toString()))
        val legacy = root().apply { remove("habits"); remove("habitLogs") }
        val old = BackupCodec.decode(legacy.toString())
        assertTrue(old.habits.isEmpty() && old.habitLogs.isEmpty())
    }

    @Test fun duplicateDanglingAndInvalidHabitLogsAreRejected() {
        val habit = Habit("h", "阅读", "个人成长", createdAt = "2026-01-01")
        val log = HabitLog("h", "2026-12-02", 1000)
        val root = JSONObject(BackupCodec.encode(state().copy(habits = listOf(habit), habitLogs = listOf(log))))
        rejected(JSONObject(root.toString()).also { it.getJSONArray("habitLogs").put(JsonCodec.habitLog(log)) })
        rejected(JSONObject(root.toString()).also { it.getJSONArray("habitLogs").getJSONObject(0).put("habitId", "missing") })
        rejected(JSONObject(root.toString()).also { it.getJSONArray("habitLogs").getJSONObject(0).put("date", "2026-02-30") })
        rejected(JSONObject(root.toString()).also { it.getJSONArray("habits").getJSONObject(0).put("weekdays", org.json.JSONArray().put(1.5)) })
    }

    @Test fun musicJsonPreservesSourceLinksAndBackupDoesNotContainLocalPlaylists() {
        val playlist = MusicPlaylist("playlist", "通勤", listOf("b", "a"))
        assertEquals(playlist, JsonCodec.readMusicPlaylist(JSONObject(JsonCodec.musicPlaylist(playlist).toString())))
        val track = MusicTrack("track", "歌名", "歌手", 200, sourceCid = 42,
            sourceTreeUri = "content://tree/root", sourceDirectoryId = "primary:Music/c_42/1", sourceAudioId = "primary:Music/c_42/1/audio.m4s",
            sourceCoverId = "primary:Music/c_42/cover.jpg", sourcePathLabel = "内部存储/Music/c_42/1")
        assertEquals(track, JsonCodec.readMusicTrack(JSONObject(JsonCodec.musicTrack(track).toString())))
        val legacy = JsonCodec.musicTrack(track).apply {
            listOf("sourceTreeUri", "sourceDirectoryId", "sourceAudioId", "sourceCoverId", "sourcePathLabel").forEach(::remove)
        }
        assertEquals(MusicTrack("track", "歌名", "歌手", 200, sourceCid = 42), JsonCodec.readMusicTrack(legacy))
        assertFalse(BackupCodec.encode(state().copy(musicPlaylists = listOf(playlist))).contains("musicPlaylists"))
    }

    @Test fun wishJsonRoundTripsAllAssetScopeAndReadsLegacyAccountWish() {
        val all = Wish("all", "旅行", 800_000, null, null, scope = WishScope.ALL)
        val encoded = JsonCodec.wish(all)
        assertEquals(all, JsonCodec.readWish(JSONObject(encoded.toString())))
        val legacy = JSONObject().put("id", "legacy").put("name", "相机").put("targetCents", 500_000)
            .put("deadline", JSONObject.NULL).put("accountId", "bank").put("archived", false)
        assertEquals(Wish("legacy", "相机", 500_000, null, "bank"), JsonCodec.readWish(legacy))
        val noAccount = JSONObject(legacy.toString()).apply { remove("accountId") }
        assertThrows(IllegalArgumentException::class.java) { JsonCodec.readWish(noAccount) }
    }

    @Test fun activeTimerJsonRoundTripPreservesTimerStateWithoutLegacyFields() {
        val timer = TimerEngine.pause(TimerEngine.start(project, "active", 1000, 1000, 1), 6000)
            .copy(targetNotified = true, recoveryPending = true)
        val encoded = JsonCodec.timer(timer)
        assertNoLegacyFields(encoded)
        assertEquals(timer, JsonCodec.readTimer(JSONObject(encoded.toString())))
    }
    @Test fun legacyTimerFieldsAreIgnoredAndNeverReencoded() {
        val timer = TimerEngine.checkpoint(TimerEngine.start(project, "active", 1000, 1000, 1), 6000)
        legacyValues().forEach { value ->
            val encoded = JsonCodec.timer(timer).put("taskId", value).put("taskTitle", value).put("taskStepId", value)
            val restored = JsonCodec.readTimer(JSONObject(encoded.toString()))
            assertEquals(timer, restored)
            assertNoLegacyFields(JsonCodec.timer(restored))
        }
        listOf("taskId", "taskTitle").forEach { key ->
            legacyValues().forEach { value ->
                val restored = JsonCodec.readTimer(JsonCodec.timer(timer).put(key, value))
                assertEquals(timer, restored)
                assertNoLegacyFields(JsonCodec.timer(restored))
            }
        }
    }
    @Test fun todoAgingAndStepsSurviveRoundTrip() {
        val rich = Todo("t2", "梳理想法", "工作", important = true, createdAt = "2026-03-11",
            steps = listOf(TodoStep("a", "写下问题", true), TodoStep("b", "画草图")), archived = true)
        val restored = BackupCodec.decode(BackupCodec.encode(state().copy(todos = listOf(rich))))
        assertEquals(rich, restored.todos.single())
    }
    @Test fun completionTimestampRoundTripsInBackupAndStoredJson() {
        val values = listOf<Long?>(null, 0L, 1L, Int.MAX_VALUE.toLong() + 1, Validation.MAX_TIMESTAMP_MS)
        values.forEachIndexed { index, time ->
            val todo = Todo("t$index", "已完成", "工作", important = true, done = true,
                createdAt = "2026-03-11", steps = listOf(TodoStep("a", "一步", true)),
                archived = index % 2 == 0, completedAt = time)
            val stored = JsonCodec.todo(todo)
            assertTrue(stored.has("completedAt"))
            if (time == null) assertTrue(stored.isNull("completedAt"))
            else assertEquals(time.toLong(), stored.getLong("completedAt"))
            assertEquals(todo, JsonCodec.readTodo(JSONObject(stored.toString())))
            val backup = BackupCodec.decode(BackupCodec.encode(state().copy(todos = listOf(todo))))
            assertEquals(todo, backup.todos.single())
            assertEquals(1, reencode(backup).getInt("version"))
            assertBackupHasNoLegacyFields(reencode(backup))
        }
    }
    @Test fun missingAndNullCompletionTimesRemainUnknownForLegacyDoneTodos() {
        listOf(false, true).forEach { explicitNull ->
            val root = root()
            val todo = root.getJSONArray("todos").getJSONObject(0).put("done", true)
            if (explicitNull) todo.put("completedAt", JSONObject.NULL) else todo.remove("completedAt")
            val stored = JsonCodec.readTodo(JSONObject(todo.toString()))
            assertTrue(stored.done)
            assertNull(stored.completedAt)
            val restored = BackupCodec.decode(root.toString())
            assertEquals(stored, restored.todos.single())
            val written = reencode(restored).getJSONArray("todos").getJSONObject(0)
            assertTrue(written.has("completedAt"))
            assertTrue(written.isNull("completedAt"))
        }
    }
    @Test fun validFutureCompletionIsPreservedButClassifiedAsUnknown() {
        val now = 1000L
        val future = Todo("future", "未来时间", "生活", done = true, completedAt = now + 1)
        val restored = BackupCodec.decode(BackupCodec.encode(state().copy(todos = listOf(future)))).todos.single()
        assertEquals(future, restored)
        assertNull(TodoHistory.completedDate(restored, now, java.time.ZoneId.of("UTC")))
        assertEquals(LocalDate.of(1970, 1, 1), TodoHistory.completedDate(restored, now + 1, java.time.ZoneId.of("UTC")))
    }
    @Test fun completionTimestampRejectsWrongTypesAndOutOfRangeValues() {
        val invalid = listOf<Any>("1000", "", true, false, 1.5, -1L,
            Validation.MAX_TIMESTAMP_MS + 1, Long.MIN_VALUE, Long.MAX_VALUE,
            JSONObject(), org.json.JSONArray())
        invalid.forEach { value ->
            val root = root()
            val todo = root.getJSONArray("todos").getJSONObject(0).put("completedAt", value)
            assertThrows(IllegalArgumentException::class.java) { JsonCodec.readTodo(todo) }
            rejected(root)
        }
        assertThrows(IllegalArgumentException::class.java) {
            JsonCodec.readTodo(JsonCodec.todo(state().todos.single()).put("completedAt", 1000.0))
        }
        listOf(-1L, Validation.MAX_TIMESTAMP_MS + 1, Long.MIN_VALUE, Long.MAX_VALUE).forEach { time ->
            val todo = state().todos.single().copy(completedAt = time)
            assertThrows(IllegalArgumentException::class.java) { Validation.todo(todo) }
            assertThrows(IllegalArgumentException::class.java) {
                BackupCodec.validate(BackupData(emptyList(), listOf(todo), emptyList(), emptyList(), AppSettings()))
            }
        }
    }
    @Test fun olderBackupsWithoutAgingFieldsLoadWithoutInventingHistory() {
        val root = root()
        val todo = root.getJSONArray("todos").getJSONObject(0)
        todo.remove("createdAt"); todo.remove("steps"); todo.remove("archived"); todo.remove("completedAt")
        todo.put("estimate", 3)
        root.getJSONArray("sessions").getJSONObject(0).put("taskId", "t").put("taskTitle", "待办快照")
        val backup = BackupCodec.decode(root.toString())
        val restored = backup.todos.single()
        // 旧备份没有这些字段，不臆造放入日期、小步或放下状态。
        assertEquals("", restored.createdAt)
        assertTrue(restored.steps.isEmpty())
        assertFalse(restored.archived)
        assertEquals(session, backup.sessions.single())
        assertBackupHasNoLegacyFields(reencode(backup))
    }
    @Test fun brokenTodoAgingFieldsAreRejected() {
        rejected(root().also { it.getJSONArray("todos").getJSONObject(0).put("createdAt", "2026-3-1") })
        rejected(root().also { it.getJSONArray("todos").getJSONObject(0).put("archived", "yes") })
        rejected(root().also { root ->
            val steps = org.json.JSONArray().put(JSONObject().put("id", "a").put("title", "").put("done", false))
            root.getJSONArray("todos").getJSONObject(0).put("steps", steps)
        })
        rejected(root().also { root ->
            val duplicate = org.json.JSONArray()
                .put(JSONObject().put("id", "a").put("title", "一").put("done", false))
                .put(JSONObject().put("id", "a").put("title", "二").put("done", false))
            root.getJSONArray("todos").getJSONObject(0).put("steps", duplicate)
        })
    }
    @Test fun emptyBackupIsValidAndContainsNoSampleData() {
        val backup = BackupCodec.decode(BackupCodec.encode(AppState()))
        assertTrue(backup.projects.isEmpty() && backup.sessions.isEmpty() && backup.progress.isEmpty() && backup.todos.isEmpty() && backup.habits.isEmpty() && backup.habitLogs.isEmpty())
    }
    @Test fun activeTimerIsNeverExported() {
        val active = TimerEngine.start(project, "active", 1000, 1000, 1)
        val root = JSONObject(BackupCodec.encode(state().copy(timer = active)))
        assertFalse(root.has("timer")); assertFalse(root.has("activeTimer"))
    }
    @Test fun deletedProjectsDoNotInvalidateHistoricalReferences() {
        val backup = BackupCodec.decode(BackupCodec.encode(state().copy(projects = emptyList())))
        assertEquals(1, backup.sessions.size); assertEquals(1, backup.progress.size)
    }
    @Test fun wrongKindAndUnsupportedVersionAreRejected() {
        rejected(root().put("kind", "focus-statistics"))
        rejected(root().put("version", 2))
    }
    @Test fun missingMandatoryFieldsAreRejected() {
        val root = root(); root.getJSONArray("projects").getJSONObject(0).remove("title"); rejected(root)
    }
    @Test fun unlimitedCountupTargetRoundTripsAsNull() {
        val unlimited = state().let { base ->
            base.copy(projects = listOf(project.copy(targetMinutes = null)),
                sessions = listOf(session.copy(targetMinutes = null)))
        }
        val encoded = BackupCodec.encode(unlimited)
        assertTrue(JSONObject(encoded).getJSONArray("projects").getJSONObject(0).isNull("targetMinutes"))
        val restored = BackupCodec.decode(encoded)
        assertNull(restored.projects.single().targetMinutes)
        assertNull(restored.sessions.single().targetMinutes)
    }
    @Test fun missingTargetKeyIsRejectedRatherThanTreatedAsUnlimited() {
        val root = root(); root.getJSONArray("projects").getJSONObject(0).remove("targetMinutes"); rejected(root)
    }
    @Test fun countdownWithoutTargetIsRejected() {
        val root = root()
        root.getJSONArray("projects").getJSONObject(0).put("timerMode", TimerMode.COUNTDOWN.name).put("targetMinutes", JSONObject.NULL)
        rejected(root)
    }
    @Test fun numericStringsAndFractionalIntegersAreRejected() {
        val text = root(); text.getJSONArray("projects").getJSONObject(0).put("targetMinutes", "25"); rejected(text)
        val fraction = root(); fraction.getJSONArray("projects").getJSONObject(0).put("targetMinutes", 25.5); rejected(fraction)
    }
    @Test fun wrongEnumTypeAndValueAreRejected() {
        val value = root(); value.getJSONArray("projects").getJSONObject(0).put("timerMode", "SOMETHING"); rejected(value)
        val type = root(); type.getJSONArray("projects").getJSONObject(0).put("timerMode", 1); rejected(type)
    }
    @Test fun duplicateIdsAreRejected() {
        val root = root(); root.getJSONArray("projects").put(root.getJSONArray("projects").getJSONObject(0)); rejected(root)
    }
    @Test fun danglingProgressReferenceIsRejected() {
        val root = root(); root.getJSONArray("progress").getJSONObject(0).put("sessionId", "missing"); rejected(root)
    }
    @Test fun mismatchedProgressSnapshotIsRejected() {
        val root = root(); root.getJSONArray("progress").getJSONObject(0).put("sessionEndedAt", 99_000); rejected(root)
    }
    @Test fun overlappingSegmentsAreRejected() {
        val root = root(); val segments = root.getJSONArray("sessions").getJSONObject(0).getJSONArray("segments")
        segments.put(JSONObject().put("startedAt", 101_000).put("endedAt", 102_000)); rejected(root)
    }
    @Test fun DurationMismatchAndInvalidDatesAreRejected() {
        val duration = root(); duration.getJSONArray("sessions").getJSONObject(0).put("durationSeconds", 999); rejected(duration)
        val date = root(); date.getJSONArray("sessions").getJSONObject(0).put("startedAt", -1); rejected(date)
    }
    @Test fun invalidSettingsAndPercentAreRejected() {
        val settings = root(); settings.getJSONObject("settings").put("dailyGoalMinutes", 0); rejected(settings)
        val percent = root(); percent.getJSONArray("progress").getJSONObject(0).put("percent", 101); rejected(percent)
    }
    @Test(expected = IllegalArgumentException::class) fun trailingContentIsRejected() { BackupCodec.decode(BackupCodec.encode(state()) + " []") }
    @Test(expected = IllegalArgumentException::class) fun oversizedBackupRejectedBeforeParsing() { BackupCodec.decode(" ".repeat(BackupCodec.MAX_BYTES + 1)) }
    @Test(expected = IllegalArgumentException::class) fun excessRecordsRejected() {
        BackupCodec.validate(BackupData(List(BackupCodec.MAX_PROJECTS + 1) { project.copy(id = "p$it") }, emptyList(), emptyList(), emptyList(), AppSettings()))
    }
    @Test fun statisticsJsonContainsMetadataHistoryDistributionAndAllTime() {
        val extra = progress.copy(id = "outside", sessionId = "outside")
        val root = JSONObject(ExportCodec.statisticsJson(listOf(session), listOf(progress, extra), listOf(session), Period.DAY, LocalDate.of(1970, 1, 1)))
        assertEquals("focus-statistics", root.getString("kind"))
        assertEquals(24, root.getJSONArray("hours").length())
        assertEquals(1, root.getJSONArray("progress").length())
        assertEquals(2L, root.getJSONObject("allTimeSummary").getLong("seconds"))
        assertEquals("已完成第一步", root.getJSONArray("sessions").getJSONObject(0).getJSONObject("latestProgress").getString("note"))
        assertNoLegacyFields(root.getJSONArray("sessions").getJSONObject(0))
        assertTrue(root.has("range") && root.has("timeZone") && root.has("summary"))
        rejected(root)
    }
}
