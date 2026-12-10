package com.focusassistant.app

import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

/**
 * 进程内界面指令。导出的桌面入口不得读取 extras 执行这些操作，
 * 否则同机其他应用可以伪造 Intent 隐藏界面或跳到求职页。
 */
object AppCommands {
    private val quickHideCount = MutableStateFlow(0)
    private val jobAssistCount = MutableStateFlow(0)
    val quickHide: StateFlow<Int> = quickHideCount.asStateFlow()
    val jobAssist: StateFlow<Int> = jobAssistCount.asStateFlow()

    fun requestQuickHide() { quickHideCount.value += 1 }
    fun requestJobAssist() { jobAssistCount.value += 1 }
}
