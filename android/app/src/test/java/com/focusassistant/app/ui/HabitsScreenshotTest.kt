package com.focusassistant.app.ui

import android.graphics.Bitmap
import android.graphics.Canvas
import androidx.activity.ComponentActivity
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.input.key.Key
import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import com.focusassistant.app.domain.*
import java.io.File
import java.nio.file.Files
import java.time.LocalDate
import org.junit.Assert.*
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import org.robolectric.shadows.ShadowDialog

@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [35], qualifiers = "w411dp-h891dp-xxhdpi")
class HabitsScreenshotTest {
    @get:Rule val compose = createAndroidComposeRule<ComponentActivity>()
    private val today = LocalDate.of(2026, 12, 2)
    private val daily = Habit("daily", "阅读几页书", "个人成长", createdAt = "2025-10-30")
    private val weekly = Habit("weekly", "傍晚散步", "生活", frequency = HabitFrequency.WEEKLY,
        weekdays = listOf(today.dayOfWeek.value - 1, (today.dayOfWeek.value + 1) % 7), createdAt = "2025-10-30")
    private val logs = listOf(HabitLog("daily", today.toString(), 1000), HabitLog("daily", today.minusDays(1).toString(), 900))
    private val temporaryScreenshots by lazy { Files.createTempDirectory("focus-habit-ui-").toFile() }

    private fun capture(name: String, dialog: Boolean = false) {
        compose.waitForIdle()
        lateinit var bitmap: Bitmap
        compose.runOnUiThread {
            val view = if (dialog) requireNotNull(ShadowDialog.getLatestDialog().window).decorView else compose.activity.window.decorView
            check(view.width > 0 && view.height > 0)
            bitmap = Bitmap.createBitmap(view.width, view.height, Bitmap.Config.ARGB_8888)
            view.draw(Canvas(bitmap))
        }
        try {
            val target = File("build/reports/screenshots").apply { mkdirs() }.resolve("$name.png")
            target.outputStream().use { assertTrue(bitmap.compress(Bitmap.CompressFormat.PNG, 100, it)) }
            val pixels = IntArray(bitmap.width * bitmap.height)
            bitmap.getPixels(pixels, 0, bitmap.width, 0, 0, bitmap.width, bitmap.height)
            assertTrue(pixels.any { it != pixels.first() })
            val copy = target.copyTo(temporaryScreenshots.resolve(target.name), overwrite = true)
            println("截图已输出：${target.absolutePath}")
            println("截图临时副本：${copy.absolutePath}")
        } finally { bitmap.recycle() }
    }

    private fun renderList(habits: List<Habit> = listOf(daily, weekly), logs: List<HabitLog> = this.logs,
        onCreate: () -> Unit = {}, onToggle: (Habit, Boolean) -> Unit = { _, _ -> }, onReview: (String) -> Unit = {},
    ) {
        val ui = TodoUiState().apply { setSection(TaskSection.HABITS) }
        compose.setContent {
            FocusTheme {
                TodosScreen(AppState(habits = habits, habitLogs = logs, loading = false), ui, today,
                    onCreate = onCreate, onEdit = {}, onDetails = {}, onComplete = {}, onHabitToggle = onToggle, onHabitReview = onReview,
                    onToggleStep = { _, _ -> }, onRenew = {}, onArchive = {}, onRestore = {}, onDelete = {}, onUndo = {},
                    onDismissUndo = {}, onPickMonth = {}, onHelp = {})
            }
        }
    }

    @Test fun habitListUsesRealStateAndSectionActions() {
        var creates = 0
        var checked: Boolean? = null
        var review = ""
        renderList(onCreate = { creates++ }, onToggle = { _, done -> checked = done }, onReview = { review = it })
        compose.onNodeWithText("习惯.").assertIsDisplayed()
        compose.onNodeWithText("使用指南").assertDoesNotExist()
        compose.onNodeWithText("1 / 2").assertIsDisplayed()
        compose.onNodeWithContentDescription("新增习惯").performClick()
        compose.onNodeWithContentDescription("完成今日习惯：傍晚散步").performClick()
        compose.onAllNodesWithText("记录").first().performClick()
        compose.runOnIdle {
            assertEquals(1, creates)
            assertEquals(true, checked)
            assertEquals("daily", review)
        }
        capture("habits-today")
    }

    @Test fun emptyHabitsDoNotShowBrowserSamples() {
        renderList(habits = emptyList(), logs = emptyList())
        compose.onNodeWithText("今天没有习惯安排").assertIsDisplayed()
        compose.onNodeWithText("添加一个习惯").assertIsDisplayed()
        compose.onNodeWithText("示例习惯", substring = true).assertDoesNotExist()
    }

    @Test fun editorValidatesAndSavesWeeklySchedule() {
        var saved: Habit? = null
        compose.setContent { FocusTheme { HabitEditorDialog(today, busy = false, onDismiss = {}, onSave = { saved = it }) } }
        compose.onNodeWithText("添加习惯").performClick()
        compose.onNodeWithTag("habit-editor-error").assertIsDisplayed()
        compose.onNodeWithTag("habit-title-input").performTextReplacement("睡前复盘")
        compose.onNodeWithText("指定星期").performClick()
        compose.onNodeWithContentDescription("每周一").performClick()
        capture("habit-editor", dialog = true)
        compose.onNodeWithText("添加习惯").performClick()
        compose.runOnIdle {
            assertEquals("睡前复盘", saved?.title)
            assertEquals(HabitFrequency.WEEKLY, saved?.frequency)
            assertTrue(saved?.weekdays?.containsAll(listOf(0, 2)) == true)
        }
    }

    @Test fun rhythmSupportsKeysPointerAndDateDetails() {
        compose.setContent {
            FocusTheme { HabitReviewDialog(listOf(daily, weekly), logs, daily.id, today, onSelectHabit = {}, onDismiss = {}) }
        }
        compose.onNodeWithText("每天 · 本月打卡 2 天").assertIsDisplayed()
        val rhythm = compose.onNodeWithTag("habit-rhythm")
        rhythm.performKeyInput { pressKey(Key.MoveEnd) }
        compose.onNodeWithText("尚未到来").assertIsDisplayed()
        rhythm.performKeyInput { pressKey(Key.MoveHome) }
        compose.onNodeWithText("12月1日 · 星期二").assertIsDisplayed()
        compose.onNodeWithText("已打卡").assertIsDisplayed()
        rhythm.performTouchInput { click(Offset(width * .5f, center.y)) }
        compose.onNodeWithText("12月16日 · 星期三").assertIsDisplayed()
        rhythm.performKeyInput { pressKey(Key.MoveHome) }
        rhythm.performKeyInput { pressKey(Key.DirectionRight) }
        capture("habit-review", dialog = true)
    }

    @Test fun inlinePickerSelectsPreviousYearAndPreservesBackState() {
        compose.setContent {
            FocusTheme { HabitReviewDialog(listOf(daily, weekly), logs, daily.id, today, onSelectHabit = {}, onDismiss = {}) }
        }
        compose.onNodeWithTag("habit-month-trigger").performClick()
        compose.onNodeWithTag("habit-month-picker").assertIsDisplayed()
        compose.onAllNodesWithTag("habit-month-2026-07").first().assertExists()
        capture("habit-month-picker", dialog = true)
        compose.onNodeWithTag("habit-year-select").performClick()
        compose.onNodeWithText("2025 年").performClick()
        compose.onNodeWithTag("habit-month-2025-05").performClick()
        compose.onNodeWithTag("habit-month-trigger").assertTextEquals("2025 年 5 月")
        compose.onNodeWithText("每天 · 本月打卡 0 天").assertIsDisplayed()
        compose.onNodeWithTag("habit-month-trigger").performClick()
        compose.onNodeWithText("返回记录").performClick()
        compose.onNodeWithTag("habit-month-trigger").assertTextEquals("2025 年 5 月")
        compose.onNodeWithTag("habit-month-trigger").performClick()
        compose.onNodeWithText("回到本月").performClick()
        compose.onNodeWithTag("habit-month-trigger").assertTextEquals("2026 年 12 月")
    }

    @Test fun futureMonthsAreDisabledInInlinePicker() {
        val june = LocalDate.of(2026, 6, 15)
        compose.setContent {
            FocusTheme { HabitReviewDialog(listOf(daily), emptyList(), daily.id, june, onSelectHabit = {}, onDismiss = {}) }
        }
        compose.onNodeWithTag("habit-month-trigger").performClick()
        compose.onNodeWithTag("habit-month-2026-07").assertIsNotEnabled()
        compose.onNodeWithTag("habit-month-2026-01").performClick()
        compose.onNodeWithTag("habit-month-trigger").assertTextEquals("2026 年 1 月")
    }
}
