package com.focusassistant.app.ui

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.focusable
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Check
import androidx.compose.material.icons.outlined.Close
import androidx.compose.material.icons.outlined.KeyboardArrowDown
import androidx.compose.material.icons.outlined.KeyboardArrowLeft
import androidx.compose.material.icons.outlined.KeyboardArrowRight
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.input.key.Key
import androidx.compose.ui.input.key.KeyEventType
import androidx.compose.ui.input.key.key
import androidx.compose.ui.input.key.onKeyEvent
import androidx.compose.ui.input.key.type
import androidx.compose.ui.input.pointer.PointerInputScope
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalWindowInfo
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.focusassistant.app.domain.*
import java.time.LocalDate
import java.time.YearMonth
import java.util.UUID
import kotlin.math.roundToInt

@Composable
@OptIn(ExperimentalMaterial3Api::class)
internal fun HabitEditorDialog(today: LocalDate, busy: Boolean, onDismiss: () -> Unit, onSave: (Habit) -> Unit) {
    var draft by remember { mutableStateOf(Habit(UUID.randomUUID().toString(), "", UiLimits.CATEGORIES.first(),
        weekdays = listOf(today.dayOfWeek.value - 1), createdAt = today.toString())) }
    var error by remember { mutableStateOf("") }
    val titleFocus = remember { FocusRequester() }
    val currentBusy by rememberUpdatedState(busy)
    val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true, confirmValueChange = { it != SheetValue.Hidden || !currentBusy })
    val maximumHeight = with(LocalDensity.current) { LocalWindowInfo.current.containerSize.height.toDp() } * UiLimits.TODO_EDITOR_HEIGHT_FRACTION
    fun save() {
        val value = HabitRules.normalized(draft)
        val problem = runCatching { Validation.habit(value) }.exceptionOrNull()?.message
        if (problem != null) {
            error = problem
            if (value.title.isBlank()) titleFocus.requestFocus()
        } else onSave(value)
    }
    ModalBottomSheet(onDismissRequest = { if (!busy) onDismiss() }, sheetState = sheetState,
        containerColor = Color.White, shape = RoundedCornerShape(topStart = 22.dp, topEnd = 22.dp), dragHandle = { HabitDragHandle() }) {
        LaunchedEffect(titleFocus) { titleFocus.requestFocus() }
        Column(Modifier.fillMaxWidth().heightIn(max = maximumHeight).imePadding()) {
            Row(Modifier.fillMaxWidth().padding(horizontal = 8.dp, vertical = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                TextButton(enabled = !busy, onClick = onDismiss) { Text("取消", color = Muted, fontSize = 13.sp) }
                Text("新习惯", modifier = Modifier.weight(1f), textAlign = TextAlign.Center, fontSize = 17.sp, fontWeight = FontWeight.SemiBold)
                Button(enabled = !busy, onClick = ::save, shape = RoundedCornerShape(10.dp), contentPadding = PaddingValues(horizontal = 12.dp, vertical = 8.dp),
                    colors = ButtonDefaults.buttonColors(containerColor = if (draft.title.isBlank()) AccentSoft else Accent,
                        contentColor = if (draft.title.isBlank()) AccentDark else Color.White)) {
                    Text(if (busy) "保存中" else "添加习惯", fontSize = 13.sp)
                }
            }
            HorizontalDivider(color = Line)
            Column(Modifier.weight(1f, fill = false).fillMaxWidth().verticalScroll(rememberScrollState())
                .padding(horizontal = 20.dp).padding(top = 8.dp, bottom = 16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                TextField(value = draft.title, onValueChange = { if (it.length <= UiLimits.MAX_TITLE) { draft = draft.copy(title = it); error = "" } },
                    enabled = !busy, singleLine = true, label = { Text("习惯名称") }, placeholder = { Text("例如：阅读几页书") },
                    isError = error.isNotEmpty() && draft.title.isBlank(), textStyle = TextStyle(fontSize = 17.sp),
                    supportingText = { Text("${draft.title.length}/${UiLimits.MAX_TITLE}", color = Muted, fontSize = 11.sp, modifier = Modifier.fillMaxWidth(), textAlign = TextAlign.End) },
                    colors = TextFieldDefaults.colors(focusedContainerColor = Color.White, unfocusedContainerColor = Color.White,
                        focusedIndicatorColor = Accent, unfocusedIndicatorColor = Line, cursorColor = Accent),
                    modifier = Modifier.fillMaxWidth().focusRequester(titleFocus).testTag("habit-title-input"))
                if (error.isNotEmpty()) Text(error, color = AccentDark, fontSize = 12.sp, lineHeight = 19.sp,
                    modifier = Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).background(AccentSoft).padding(12.dp)
                        .semantics { liveRegion = LiveRegionMode.Assertive }.testTag("habit-editor-error"))
                Text("分类", color = Muted, fontSize = 12.sp)
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    UiLimits.CATEGORIES.forEach { category -> ChoicePill(category, draft.category == category, !busy, Modifier.weight(1f)) {
                        draft = draft.copy(category = category); error = ""
                    } }
                }
                Text("重复方式", color = Muted, fontSize = 12.sp, modifier = Modifier.padding(top = 8.dp))
                Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(13.dp)).background(SoftSurface).padding(3.dp).selectableGroup()) {
                    listOf(HabitFrequency.DAILY to "每天", HabitFrequency.WEEKLY to "指定星期").forEach { (frequency, label) ->
                        val selected = draft.frequency == frequency
                        Box(Modifier.weight(1f).heightIn(min = 44.dp).clip(RoundedCornerShape(10.dp))
                            .background(if (selected) AccentSoft else Color.Transparent)
                            .selectable(selected = selected, enabled = !busy, role = Role.RadioButton, onClick = { draft = draft.copy(frequency = frequency); error = "" }),
                            contentAlignment = Alignment.Center) {
                            Text(label, color = if (selected) AccentDark else Muted, fontSize = 12.sp,
                                fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Normal)
                        }
                    }
                }
                if (draft.frequency == HabitFrequency.WEEKLY) {
                    HabitRules.weekdayLabels.chunked(4).forEachIndexed { rowIndex, row ->
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            row.forEach { label ->
                                val day = rowIndex * 4 + row.indexOf(label)
                                val selected = day in draft.weekdays
                                Surface(shape = RoundedCornerShape(10.dp), color = if (selected) AccentSoft else Color.White,
                                    border = BorderStroke(1.dp, if (selected) Accent else Line),
                                    modifier = Modifier.weight(1f).heightIn(min = 48.dp).toggleable(value = selected, enabled = !busy, role = Role.Checkbox,
                                        onValueChange = { checked ->
                                            draft = draft.copy(weekdays = if (checked) draft.weekdays + day else draft.weekdays - day)
                                            error = ""
                                        }).semantics { contentDescription = "每周$label" }) {
                                    Box(contentAlignment = Alignment.Center) { Text(label, color = if (selected) AccentDark else Muted, fontSize = 13.sp) }
                                }
                            }
                            repeat(4 - row.size) { Spacer(Modifier.weight(1f)) }
                        }
                    }
                }
                Text("每天打卡一次，完成后可以撤销；非计划日不会出现在今日列表。", color = Muted, fontSize = 11.sp, lineHeight = 19.sp)
            }
        }
    }
}

@Composable
@OptIn(ExperimentalMaterial3Api::class)
internal fun HabitReviewDialog(habits: List<Habit>, logs: List<HabitLog>, selectedId: String, today: LocalDate,
    onSelectHabit: (String) -> Unit, onDismiss: () -> Unit,
) {
    require(habits.isNotEmpty())
    var habitId by remember { mutableStateOf(selectedId.takeIf { id -> habits.any { it.id == id } } ?: habits.first().id) }
    var month by remember { mutableStateOf(YearMonth.from(today)) }
    var selectedDate by remember { mutableStateOf(today) }
    var pickerOpen by remember { mutableStateOf(false) }
    val monthTriggerFocus = remember { FocusRequester() }
    LaunchedEffect(selectedId, habits) { if (habits.any { it.id == selectedId }) habitId = selectedId }
    val habit = habits.find { it.id == habitId } ?: habits.first()
    val result = HabitRules.month(habit, logs, month, today)
    val days = result.cells.filterNotNull()
    val currentMonth = YearMonth.from(today)
    fun selectMonth(target: YearMonth, date: LocalDate? = null) {
        month = target
        selectedDate = date ?: HabitRules.reviewDate(target, selectedDate)
        pickerOpen = false
    }
    BackHandler(enabled = pickerOpen) { pickerOpen = false }
    val maximumHeight = with(LocalDensity.current) { LocalWindowInfo.current.containerSize.height.toDp() } * UiLimits.TODO_EDITOR_HEIGHT_FRACTION
    ModalBottomSheet(onDismissRequest = onDismiss, containerColor = Color.White,
        shape = RoundedCornerShape(topStart = 22.dp, topEnd = 22.dp), dragHandle = { HabitDragHandle() }) {
        LaunchedEffect(pickerOpen) { if (!pickerOpen) monthTriggerFocus.requestFocus() }
        Column(Modifier.fillMaxWidth().heightIn(max = maximumHeight).imePadding().padding(bottom = 12.dp)) {
            Row(Modifier.fillMaxWidth().padding(start = 20.dp, end = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                Text(if (pickerOpen) "选择月份" else "月度记录", modifier = Modifier.weight(1f), fontSize = 20.sp, fontWeight = FontWeight.SemiBold)
                IconButton(onClick = onDismiss) { Icon(Icons.Outlined.Close, "关闭弹窗", tint = Muted) }
            }
            if (pickerOpen) {
                HabitMonthPicker(month, habit, habits, logs, today, onBack = { pickerOpen = false }, onSelect = ::selectMonth)
            } else {
                Column(Modifier.fillMaxWidth().padding(horizontal = 20.dp)) {
                    HabitSelector(habits, habit, onSelect = { id -> habitId = id; onSelectHabit(id) })
                    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                        IconButton(enabled = month > YearMonth.of(TodoUiLimits.MIN_YEAR, 1), onClick = { selectMonth(month.minusMonths(1)) }) {
                            Icon(Icons.Outlined.KeyboardArrowLeft, "上一月", tint = if (month > YearMonth.of(TodoUiLimits.MIN_YEAR, 1)) Ink else Muted)
                        }
                        TextButton(onClick = { pickerOpen = true }, modifier = Modifier.weight(1f).focusRequester(monthTriggerFocus).testTag("habit-month-trigger")) {
                            Text("${month.year} 年 ${month.monthValue} 月", color = Ink, fontSize = 15.sp, fontWeight = FontWeight.SemiBold)
                            Icon(Icons.Outlined.KeyboardArrowDown, null, tint = Muted, modifier = Modifier.size(16.dp))
                        }
                        IconButton(enabled = month < currentMonth, onClick = { selectMonth(month.plusMonths(1)) }) {
                            Icon(Icons.Outlined.KeyboardArrowRight, "下一月", tint = if (month < currentMonth) Ink else Muted)
                        }
                    }
                    Text("${HabitRules.frequencyLabel(habit)} · 本月打卡 ${result.completed} 天", color = Muted, fontSize = 12.sp,
                        modifier = Modifier.padding(top = 8.dp))
                    MonthRhythmSelector(habit, days, selectedDate, onSelect = { selectedDate = it })
                    val selected = days.first { it.date == selectedDate }
                    Row(Modifier.fillMaxWidth().padding(top = 12.dp).semantics { liveRegion = LiveRegionMode.Polite },
                        verticalAlignment = Alignment.CenterVertically) {
                        Text("${selectedDate.monthValue}月${selectedDate.dayOfMonth}日 · 星期${HabitRules.weekdayLabels[selectedDate.dayOfWeek.value - 1]}",
                            modifier = Modifier.weight(1f), fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
                        Text(habitDayStatus(selected), color = if (selected.done) AccentDark else Muted, fontSize = 12.sp)
                    }
                    if (month != currentMonth) TextButton(onClick = { selectMonth(currentMonth, today) }, modifier = Modifier.align(Alignment.CenterHorizontally)) {
                        Text("回到本月", color = AccentDark, fontSize = 12.sp)
                    }
                }
            }
        }
    }
}

@Composable
private fun HabitSelector(habits: List<Habit>, selected: Habit, onSelect: (String) -> Unit) {
    var open by remember { mutableStateOf(false) }
    Box(Modifier.fillMaxWidth()) {
        Row(Modifier.fillMaxWidth().heightIn(min = 48.dp).clickable { open = true }.semantics {
            contentDescription = "选择要查看的习惯，当前为${selected.title}"
        }.testTag("habit-review-select"), verticalAlignment = Alignment.CenterVertically) {
            Text(selected.title, modifier = Modifier.weight(1f), fontSize = 16.sp, fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis)
            Icon(Icons.Outlined.KeyboardArrowDown, null, tint = Muted)
        }
        DropdownMenu(expanded = open, onDismissRequest = { open = false }) {
            habits.forEach { habit -> DropdownMenuItem(text = { Text(habit.title, color = if (habit.id == selected.id) AccentDark else Ink) }, onClick = {
                onSelect(habit.id); open = false
            }, trailingIcon = if (habit.id == selected.id) ({ Icon(Icons.Outlined.Check, null, tint = Accent) }) else null) }
        }
    }
    HorizontalDivider(color = Line)
}

@Composable
private fun HabitMonthPicker(selectedMonth: YearMonth, habit: Habit, habits: List<Habit>, logs: List<HabitLog>, today: LocalDate,
    onBack: () -> Unit, onSelect: (YearMonth, LocalDate?) -> Unit,
) {
    val currentMonth = YearMonth.from(today)
    val years = HabitRules.availableYears(habits, logs, today)
    var year by remember(selectedMonth) { mutableIntStateOf(if (selectedMonth.year in years) selectedMonth.year else today.year) }
    var choosingYear by remember { mutableStateOf(false) }
    val counts = logs.filter { it.habitId == habit.id }.mapNotNull { log -> runCatching { YearMonth.from(LocalDate.parse(log.date)) to log.date }.getOrNull() }
        .groupBy({ it.first }, { it.second }).mapValues { it.value.distinct().size }
    Column(Modifier.fillMaxWidth().verticalScroll(rememberScrollState()).padding(horizontal = 20.dp).testTag("habit-month-picker")) {
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            TextButton(onClick = onBack, contentPadding = PaddingValues(0.dp)) { Text("返回记录", color = Muted, fontSize = 12.sp) }
            Spacer(Modifier.weight(1f))
            TextButton(onClick = { onSelect(currentMonth, today) }, contentPadding = PaddingValues(0.dp)) { Text("回到本月", color = AccentDark, fontSize = 12.sp) }
        }
        Box(Modifier.fillMaxWidth().padding(bottom = 14.dp)) {
            OutlinedButton(onClick = { choosingYear = true }, modifier = Modifier.fillMaxWidth().testTag("habit-year-select"), shape = RoundedCornerShape(11.dp),
                border = BorderStroke(1.dp, Line), colors = ButtonDefaults.outlinedButtonColors(contentColor = Ink)) {
                Text("$year 年", modifier = Modifier.weight(1f), textAlign = TextAlign.Start, fontSize = 14.sp)
                Icon(Icons.Outlined.KeyboardArrowDown, null, tint = Muted)
            }
            DropdownMenu(expanded = choosingYear, onDismissRequest = { choosingYear = false }, modifier = Modifier.heightIn(max = 280.dp)) {
                years.forEach { value -> DropdownMenuItem(text = { Text("$value 年", color = if (value == year) AccentDark else Ink) }, onClick = {
                    year = value; choosingYear = false
                }) }
            }
        }
        (1..12).chunked(4).forEach { row ->
            Row(Modifier.fillMaxWidth().padding(bottom = 8.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                row.forEach { number ->
                    val target = YearMonth.of(year, number)
                    val future = target > currentMonth
                    val selected = target == selectedMonth
                    val count = counts[target] ?: 0
                    OutlinedButton(enabled = !future, onClick = { onSelect(target, null) },
                        modifier = Modifier.weight(1f).height(58.dp).testTag("habit-month-$target").semantics {
                            contentDescription = "${year}年${number}月，${if (future) "尚未到来" else if (count > 0) "打卡${count}天" else "没有打卡记录"}"
                        }, shape = RoundedCornerShape(11.dp), contentPadding = PaddingValues(horizontal = 2.dp, vertical = 8.dp),
                        border = BorderStroke(1.dp, if (selected) Accent else Line),
                        colors = ButtonDefaults.outlinedButtonColors(containerColor = if (selected) AccentSoft else Color.White,
                            contentColor = if (selected) AccentDark else Ink)) {
                        Column(horizontalAlignment = Alignment.CenterHorizontally) {
                            Text("${number}月", fontSize = 14.sp)
                            if (count > 0) Box(Modifier.padding(top = 6.dp).size(4.dp).clip(CircleShape).background(Accent))
                            else Spacer(Modifier.height(10.dp))
                        }
                    }
                }
            }
        }
        Text("小圆点表示这个月有打卡记录", color = Muted, fontSize = 11.sp, textAlign = TextAlign.Center,
            modifier = Modifier.fillMaxWidth().padding(top = 4.dp, bottom = 8.dp))
    }
}

@Composable
private fun MonthRhythmSelector(habit: Habit, days: List<HabitDay>, selectedDate: LocalDate, onSelect: (LocalDate) -> Unit) {
    val index = days.indexOfFirst { it.date == selectedDate }.coerceAtLeast(0)
    fun select(value: Int) { if (days.isNotEmpty()) onSelect(days[value.coerceIn(0, days.lastIndex)].date) }
    val selected = days[index]
    val description = "${habit.title}，${selectedDate.year}年${selectedDate.monthValue}月${selectedDate.dayOfMonth}日，${habitDayStatus(selected)}"
    Canvas(Modifier.fillMaxWidth().height(66.dp).testTag("habit-rhythm")
        .pointerInput(days) { scrubHabitDays(days.size, ::select) }
        .onKeyEvent { event ->
            if (event.type != KeyEventType.KeyDown || days.isEmpty()) return@onKeyEvent false
            when (event.key) {
                Key.DirectionLeft, Key.DirectionDown -> select(index - 1)
                Key.DirectionRight, Key.DirectionUp -> select(index + 1)
                Key.MoveHome -> select(0)
                Key.MoveEnd -> select(days.lastIndex)
                Key.PageUp -> select(index - 7)
                Key.PageDown -> select(index + 7)
                else -> return@onKeyEvent false
            }
            true
        }
        .focusable()
        .semantics {
            contentDescription = "${habit.title}月度日期"
            stateDescription = description
            progressBarRangeInfo = ProgressBarRangeInfo(index.toFloat(), 0f..days.lastIndex.toFloat(), (days.size - 2).coerceAtLeast(0))
            setProgress { value -> select(value.roundToInt()); true }
            customActions = listOf(
                CustomAccessibilityAction("前一天") { if (days.isEmpty()) false else { select(index - 1); true } },
                CustomAccessibilityAction("后一天") { if (days.isEmpty()) false else { select(index + 1); true } },
            )
        }) {
        val cell = size.width / days.size
        val centerY = size.height / 2 - 3.dp.toPx()
        days.forEachIndexed { position, day ->
            val x = (position + .5f) * cell
            val height = when { day.done -> 29.dp.toPx(); day.scheduled -> 16.dp.toPx(); else -> 5.dp.toPx() }
            val width = if (day.done) 5.dp.toPx() else if (day.scheduled) 4.dp.toPx() else 3.dp.toPx()
            val color = when { day.done -> Accent; day.future && day.scheduled -> Color(0xFFE2E2E2); day.scheduled -> Color(0xFFCFCFCF); else -> Color(0xFFE8E8E8) }
            drawRoundRect(color, topLeft = Offset(x - width / 2, centerY - height / 2), size = Size(width, height), cornerRadius = CornerRadius(width / 2))
            if (day.today && !day.done) drawRoundRect(Accent, topLeft = Offset(x - width / 2, centerY - height / 2), size = Size(width, height),
                cornerRadius = CornerRadius(width / 2), style = Stroke(1.dp.toPx()))
            if (position == index) drawRoundRect(Ink, topLeft = Offset(x - 5.dp.toPx(), size.height - 5.dp.toPx()),
                size = Size(10.dp.toPx(), 2.dp.toPx()), cornerRadius = CornerRadius(2.dp.toPx()))
        }
        drawLine(Line, Offset(0f, size.height - 1.dp.toPx()), Offset(size.width, size.height - 1.dp.toPx()), 1.dp.toPx())
    }
    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
        listOf(1, 7, 14, 21, 28).filter { it <= days.size }.forEach { Text("${it}日", color = Muted, fontSize = 10.sp, style = NumeralStyle) }
    }
}

private suspend fun PointerInputScope.scrubHabitDays(count: Int, onIndex: (Int) -> Unit) {
    if (count == 0) return
    val width = size.width.toFloat().coerceAtLeast(1f)
    awaitEachGesture {
        val down = awaitFirstDown(requireUnconsumed = false)
        onIndex((down.position.x / width * count).toInt().coerceIn(0, count - 1))
        while (true) {
            val change = awaitPointerEvent().changes.firstOrNull { it.id == down.id } ?: break
            if (!change.pressed) break
            onIndex((change.position.x / width * count).toInt().coerceIn(0, count - 1))
        }
    }
}

private fun habitDayStatus(day: HabitDay): String = when {
    day.done -> "已打卡"
    day.future -> "尚未到来"
    !day.scheduled -> "没有安排"
    day.today -> "今天还未打卡"
    else -> "这一天没有打卡"
}

@Composable
private fun HabitDragHandle() {
    Box(Modifier.padding(top = 8.dp).size(width = 36.dp, height = 4.dp).clip(RoundedCornerShape(2.dp)).background(Line).clearAndSetSemantics {})
}
