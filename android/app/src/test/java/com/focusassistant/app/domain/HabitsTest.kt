package com.focusassistant.app.domain

import java.time.LocalDate
import java.time.YearMonth
import org.junit.Assert.*
import org.junit.Test

class HabitsTest {
    private val today = LocalDate.of(2026, 12, 2)
    private val daily = Habit("daily", "阅读几页书", "个人成长", createdAt = "2026-11-01")
    private val weekly = Habit("weekly", "散步", "生活", frequency = HabitFrequency.WEEKLY, weekdays = listOf(0, 2), createdAt = "2026-11-01")

    @Test fun normalizedInputAndFrequencyMatchBrowserRules() {
        val value = HabitRules.normalized(weekly.copy(title = " 散步 ", weekdays = listOf(2, 0, 2)))
        assertEquals("散步", value.title)
        assertEquals(listOf(0, 2), value.weekdays)
        assertEquals("每周一、三", HabitRules.frequencyLabel(value))
        assertEquals("每天", HabitRules.frequencyLabel(daily))
        Validation.habit(value)
        assertThrows(IllegalArgumentException::class.java) { Validation.habit(weekly.copy(weekdays = emptyList())) }
        assertThrows(IllegalArgumentException::class.java) { Validation.habit(daily.copy(weekdays = listOf(1))) }
        assertThrows(IllegalArgumentException::class.java) { Validation.habit(daily.copy(createdAt = "2026-02-30")) }
    }

    @Test fun scheduleUsesLocalWeekdaysStartDateAndArchive() {
        assertTrue(HabitRules.isScheduled(weekly, LocalDate.of(2026, 12, 2)))
        assertFalse(HabitRules.isScheduled(weekly, LocalDate.of(2026, 12, 3)))
        assertFalse(HabitRules.isScheduled(weekly.copy(createdAt = "2026-12-03"), LocalDate.of(2026, 12, 2)))
        assertFalse(HabitRules.isScheduled(weekly.copy(archived = true), LocalDate.of(2026, 12, 2)))
    }

    @Test fun checkinIsUniqueReversibleAndNeverMovesToAnotherDay() {
        val logs = HabitRules.setCheckin(weekly, emptyList(), today, true, today, 1000)
        assertTrue(HabitRules.checked(logs, weekly.id, today))
        assertSame(logs, HabitRules.setCheckin(weekly, logs, today, true, today, 2000))
        assertThrows(IllegalArgumentException::class.java) {
            HabitRules.setCheckin(daily, logs, today.plusDays(1), true, today, 1000)
        }
        assertThrows(IllegalArgumentException::class.java) {
            HabitRules.setCheckin(weekly, logs, today.minusDays(1), true, today, 1000)
        }
        val removed = HabitRules.setCheckin(weekly, logs, today, false, today, 2000)
        assertFalse(HabitRules.checked(removed, weekly.id, today))
        assertEquals(1000, logs.single().completedAt)
    }

    @Test fun weekMonthSummaryAndDateClampingMatchBrowserPrototype() {
        val logs = HabitRules.setCheckin(weekly, emptyList(), today, true, today, 1000)
        val week = HabitRules.week(weekly, logs, today)
        assertEquals(7, week.size)
        assertEquals(today, week.last().date)
        assertTrue(week.last().done && week.last().today)
        assertFalse(week[week.lastIndex - 1].scheduled)
        val month = HabitRules.month(weekly, logs, YearMonth.of(2026, 12), today)
        assertEquals(35, month.cells.size)
        assertNull(month.cells.first())
        assertTrue(month.cells.filterNotNull().single { it.date == today }.done)
        assertEquals(1, month.completed)
        assertEquals(HabitDaySummary(2, 1), HabitRules.summary(listOf(daily, weekly), logs, today))
        assertEquals(LocalDate.of(2026, 2, 28), HabitRules.reviewDate(YearMonth.of(2026, 2), LocalDate.of(2026, 1, 31)))
        assertEquals(listOf(2026, 2025), HabitRules.availableYears(
            listOf(daily.copy(createdAt = "2025-10-30")), logs, today,
        ))
        assertEquals(listOf(2026), HabitRules.availableYears(emptyList(), emptyList(), today))
    }
}
