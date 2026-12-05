package com.focusassistant.app.domain

import java.time.LocalDate
import java.time.YearMonth

enum class HabitFrequency { DAILY, WEEKLY }

data class Habit(
    val id: String, val title: String, val category: String,
    val frequency: HabitFrequency = HabitFrequency.DAILY,
    val weekdays: List<Int> = emptyList(), val createdAt: String, val archived: Boolean = false,
)

data class HabitLog(val habitId: String, val date: String, val completedAt: Long)
data class HabitDay(val date: LocalDate, val scheduled: Boolean, val done: Boolean, val today: Boolean, val future: Boolean)
data class HabitMonth(val month: YearMonth, val cells: List<HabitDay?>, val completed: Int)
data class HabitDaySummary(val total: Int, val completed: Int)

/** 与浏览器 model.js 同口径：周一为 0、周日为 6，习惯和每日记录分开保存。 */
object HabitRules {
    val weekdayLabels = listOf("一", "二", "三", "四", "五", "六", "日")

    fun normalized(value: Habit): Habit = value.copy(
        title = value.title.trim(), category = value.category.trim(),
        weekdays = if (value.frequency == HabitFrequency.DAILY) emptyList() else value.weekdays.distinct().sorted(),
    )

    fun frequencyLabel(habit: Habit): String = when {
        habit.frequency == HabitFrequency.DAILY || habit.weekdays.size == 7 -> "每天"
        habit.weekdays.isEmpty() -> "未设置重复"
        else -> "每周${habit.weekdays.mapNotNull { weekdayLabels.getOrNull(it) }.joinToString("、")}"
    }

    fun isScheduled(habit: Habit, date: LocalDate): Boolean {
        if (habit.archived) return false
        val created = runCatching { LocalDate.parse(habit.createdAt) }.getOrNull() ?: return false
        if (date.isBefore(created)) return false
        return habit.frequency == HabitFrequency.DAILY || (habit.frequency == HabitFrequency.WEEKLY && habit.weekdays.contains(date.dayOfWeek.value - 1))
    }

    fun checked(logs: List<HabitLog>, habitId: String, date: LocalDate): Boolean = logs.any { it.habitId == habitId && it.date == date.toString() }

    /** 同一天只有一条记录；重复完成保留首次时间，撤销只删除这一天。 */
    fun setCheckin(habit: Habit, logs: List<HabitLog>, day: LocalDate, done: Boolean, today: LocalDate, completedAt: Long): List<HabitLog> {
        require(!day.isAfter(today)) { "还没到这一天，不用提前打卡。" }
        require(!done || isScheduled(habit, day)) { "这一天没有这个习惯的安排。" }
        val key = day.toString()
        val exists = logs.any { it.habitId == habit.id && it.date == key }
        if (done == exists) return logs
        val filtered = logs.filterNot { it.habitId == habit.id && it.date == key }
        return if (done) filtered + HabitLog(habit.id, key, completedAt) else filtered
    }

    fun week(habit: Habit, logs: List<HabitLog>, today: LocalDate): List<HabitDay> = (6L downTo 0L).map { offset ->
        day(habit, logs, today.minusDays(offset), today)
    }

    fun month(habit: Habit, logs: List<HabitLog>, month: YearMonth, today: LocalDate): HabitMonth {
        val cells = MutableList<HabitDay?>((month.atDay(1).dayOfWeek.value - 1)) { null }
        (1..month.lengthOfMonth()).forEach { cells += day(habit, logs, month.atDay(it), today) }
        while (cells.size % 7 != 0) cells += null
        return HabitMonth(month, cells, cells.count { it?.done == true })
    }

    fun summary(habits: List<Habit>, logs: List<HabitLog>, today: LocalDate): HabitDaySummary {
        val scheduled = habits.filter { isScheduled(it, today) }
        return HabitDaySummary(scheduled.size, scheduled.count { checked(logs, it.id, today) })
    }

    /** 快速选择年月时保留日号；目标月份不足则夹到月末。 */
    fun reviewDate(month: YearMonth, selected: LocalDate): LocalDate = month.atDay(selected.dayOfMonth.coerceAtMost(month.lengthOfMonth()))

    fun availableYears(habits: List<Habit>, logs: List<HabitLog>, today: LocalDate): List<Int> {
        val years = (habits.map { it.createdAt } + logs.map { it.date }).mapNotNull { value ->
            runCatching { LocalDate.parse(value).year }.getOrNull()
        }.filter { it <= today.year }
        val first = (years + today.year).min()
        return (today.year downTo first).toList()
    }

    private fun day(habit: Habit, logs: List<HabitLog>, date: LocalDate, today: LocalDate) = HabitDay(
        date = date, scheduled = isScheduled(habit, date), done = checked(logs, habit.id, date),
        today = date == today, future = date.isAfter(today),
    )
}
