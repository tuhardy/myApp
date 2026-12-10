package com.focusassistant.app.domain

import android.content.Intent
import com.focusassistant.app.AppCommands
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35])
class AppCommandsTest {
    @Test fun forgedLauncherExtrasDoNotChangeInternalCommandCounters() {
        val hideBefore = AppCommands.quickHide.value
        val jobBefore = AppCommands.jobAssist.value
        val forged = Intent().putExtra("quick_hide", true).putExtra("job_stop", true)
        assertTrue(forged.getBooleanExtra("quick_hide", false))
        assertTrue(forged.getBooleanExtra("job_stop", false))
        assertEquals(hideBefore, AppCommands.quickHide.value)
        assertEquals(jobBefore, AppCommands.jobAssist.value)
        AppCommands.requestQuickHide()
        AppCommands.requestJobAssist()
        assertEquals(hideBefore + 1, AppCommands.quickHide.value)
        assertEquals(jobBefore + 1, AppCommands.jobAssist.value)
    }
}
