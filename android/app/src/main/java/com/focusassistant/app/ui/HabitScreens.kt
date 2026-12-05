package com.focusassistant.app.ui

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Check
import androidx.compose.material.icons.outlined.KeyboardArrowRight
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.focusassistant.app.domain.*
import java.time.LocalDate

@Composable
internal fun TaskSectionSwitch(section: TaskSection, onSection: (TaskSection) -> Unit) {
    Row(Modifier.fillMaxWidth().padding(top = 8.dp, bottom = 12.dp).clip(RoundedCornerShape(13.dp)).background(SoftSurface).padding(3.dp).selectableGroup()) {
        TaskSection.entries.forEach { value ->
            val selected = section == value
            Box(Modifier.weight(1f).heightIn(min = 44.dp).clip(RoundedCornerShape(10.dp))
                .background(if (selected) AccentSoft else Color.Transparent)
                .selectable(selected = selected, role = Role.RadioButton, onClick = { onSection(value) }), contentAlignment = Alignment.Center) {
                Text(if (value == TaskSection.TODOS) "待办" else "习惯", fontSize = 12.sp,
                    color = if (selected) AccentDark else Muted, fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Normal)
            }
        }
    }
}

internal fun LazyListScope.habitContent(
    state: AppState, today: LocalDate, busy: Boolean,
    onCreate: () -> Unit, onToggle: (Habit, Boolean) -> Unit, onReview: (String) -> Unit,
) {
    val scheduled = state.habits.filter { HabitRules.isScheduled(it, today) }
    val summary = HabitRules.summary(state.habits, state.habitLogs, today)
    item(key = "habit-today") {
        Column(Modifier.fillMaxWidth().padding(top = 8.dp)) {
            Row(verticalAlignment = Alignment.Bottom) {
                Column(Modifier.weight(1f)) {
                    Text("${today.monthValue}月${today.dayOfMonth}日 · 星期${HabitRules.weekdayLabels[today.dayOfWeek.value - 1]}", color = Muted, fontSize = 12.sp)
                    Text("今天的节奏", fontSize = 18.sp, fontWeight = FontWeight.SemiBold, modifier = Modifier.padding(top = 4.dp))
                }
                Text("${summary.completed} / ${summary.total}", color = AccentDark, fontSize = 19.sp, fontWeight = FontWeight.SemiBold,
                    style = NumeralStyle, modifier = Modifier.semantics { contentDescription = "今天已打卡 ${summary.completed} 项，共 ${summary.total} 项" })
            }
            Text(when {
                summary.total == 0 -> "今天没有安排，给自己留一点空白。"
                summary.completed == summary.total -> "今天的安排都记下了，剩下的时间留给自己。"
                else -> "只列出今天安排的习惯，按自己的节奏来。"
            }, color = Muted, fontSize = 12.sp, lineHeight = 20.sp, modifier = Modifier.padding(top = 8.dp, bottom = 14.dp))
        }
    }
    if (scheduled.isEmpty()) {
        item(key = "habit-empty") {
            Column(Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 24.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                Text("今天没有习惯安排", fontSize = 14.sp, fontWeight = FontWeight.Medium)
                Text("可以新建一个习惯，或留一点时间给自己。", color = Muted, fontSize = 12.sp, textAlign = TextAlign.Center,
                    modifier = Modifier.padding(top = 8.dp))
                TodoDashedButton(enabled = !busy, onClick = onCreate, label = "添加一个习惯")
            }
        }
    }
    scheduled.forEach { habit ->
        item(key = "habit:${habit.id}") { HabitCard(habit, state.habitLogs, today, busy, onToggle, onReview) }
    }
    item(key = "habit-review-entry") {
        val enabled = state.habits.isNotEmpty() && !busy
        Row(Modifier.fillMaxWidth().padding(top = 18.dp).clip(RoundedCornerShape(8.dp))
            .clickable(enabled = enabled) { onReview("") }
            .padding(vertical = 14.dp, horizontal = 2.dp), verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                Text("月度记录", fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
                Text("选择一个习惯，看看这个月留下的足迹", color = Muted, fontSize = 11.sp, modifier = Modifier.padding(top = 4.dp))
            }
            Icon(Icons.Outlined.KeyboardArrowRight, null, tint = Muted, modifier = Modifier.size(18.dp))
        }
        HorizontalDivider(color = Line)
    }
}

@Composable
private fun HabitCard(habit: Habit, logs: List<HabitLog>, today: LocalDate, busy: Boolean,
    onToggle: (Habit, Boolean) -> Unit, onReview: (String) -> Unit,
) {
    val done = HabitRules.checked(logs, habit.id, today)
    Surface(shape = RoundedCornerShape(16.dp), color = if (done) Color(0xFFFFFAF6) else Color.White,
        border = BorderStroke(1.dp, if (done) Color(0xFFE8C4B5) else Line), modifier = Modifier.fillMaxWidth().padding(bottom = 12.dp)) {
        Column(Modifier.padding(horizontal = 10.dp, vertical = 11.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Box(Modifier.size(48.dp).clip(CircleShape)
                    .toggleable(value = done, enabled = !busy, role = Role.Checkbox, onValueChange = { onToggle(habit, it) })
                    .semantics { contentDescription = "${if (done) "撤销今日打卡" else "完成今日习惯"}：${habit.title}" },
                    contentAlignment = Alignment.Center) {
                    Box(Modifier.size(28.dp).clip(CircleShape).background(if (done) Accent else Color.White)
                        .border(1.5.dp, if (done) Accent else Muted, CircleShape), contentAlignment = Alignment.Center) {
                        if (done) Icon(Icons.Outlined.Check, null, tint = Color.White, modifier = Modifier.size(17.dp))
                    }
                }
                Column(Modifier.weight(1f).padding(horizontal = 8.dp)) {
                    Text(habit.title, fontSize = 15.sp, fontWeight = FontWeight.SemiBold, lineHeight = 24.sp)
                    Text("${habit.category} · ${HabitRules.frequencyLabel(habit)}", color = Muted, fontSize = 11.sp, lineHeight = 18.sp)
                }
                TextButton(enabled = !busy, onClick = { onReview(habit.id) }, modifier = Modifier.heightIn(min = 48.dp), contentPadding = PaddingValues(horizontal = 4.dp)) {
                    Text("记录", color = AccentDark, fontSize = 11.sp)
                }
            }
            val week = HabitRules.week(habit, logs, today)
            val description = week.joinToString("，") { day ->
                "星期${HabitRules.weekdayLabels[day.date.dayOfWeek.value - 1]}${if (day.done) "已打卡" else if (day.scheduled) "未打卡" else "无安排"}"
            }
            Row(Modifier.fillMaxWidth().padding(top = 10.dp).semantics(mergeDescendants = true) {
                contentDescription = "最近七天：$description"
            }) {
                week.forEach { day ->
                    Column(Modifier.weight(1f).clearAndSetSemantics {}, horizontalAlignment = Alignment.CenterHorizontally) {
                        Text(if (day.today) "今" else HabitRules.weekdayLabels[day.date.dayOfWeek.value - 1],
                            color = if (day.today) AccentDark else Muted, fontSize = 10.sp,
                            fontWeight = if (day.today) FontWeight.SemiBold else FontWeight.Normal)
                        Box(Modifier.padding(top = 5.dp).size(18.dp).clip(CircleShape)
                            .background(if (day.done) Accent else Color.White)
                            .border(1.dp, when { day.done -> Accent; day.today -> Accent; day.scheduled -> Color(0xFFD2D2D2); else -> Color.Transparent }, CircleShape),
                            contentAlignment = Alignment.Center) {
                            if (day.done) Text("✓", color = Color.White, fontSize = 10.sp, lineHeight = 12.sp)
                        }
                    }
                }
            }
        }
    }
}
