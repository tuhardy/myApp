package com.focusassistant.app.domain

import java.time.LocalDate
import java.time.ZoneId
import java.time.ZonedDateTime
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class MusicTest {
    private val utc = ZoneId.of("UTC")
    private val tracks = listOf(
        MusicTrack("sunny", "晴天", "周杰伦", 269),
        MusicTrack("if", "如果可以", "韦礼安", 274),
        MusicTrack("lucky", "小幸运", "田馥甄", 266)
    )
    private fun at(value: String) = ZonedDateTime.parse(value).toInstant().toEpochMilli()
    private fun listen(id: String, track: String, at: String, seconds: Long? = 100) = MusicListen(id, track, at(at), seconds)

    @Test fun playlistValidationMatchesBrowserRules() {
        val existing = listOf(MusicPlaylist("one", "通勤路上", emptyList()))
        val validated = MusicPlaylists.validate(MusicPlaylist("two", "  散步时听  ", listOf("a", "a", "b")), existing, setOf("a", "b"))
        assertEquals(MusicPlaylist("two", "散步时听", listOf("a", "b")), validated)
        assertTrue(runCatching { MusicPlaylists.validate(MusicPlaylist("two", "通勤路上", emptyList()), existing, setOf("a")) }.exceptionOrNull()?.message?.contains("同名") == true)
        assertTrue(runCatching { MusicPlaylists.validate(MusicPlaylist("two", " ", emptyList()), existing, setOf("a")) }.isFailure)
        assertTrue(runCatching { MusicPlaylists.validate(MusicPlaylist("two", "x".repeat(31), emptyList()), existing, setOf("a")) }.isFailure)
        assertTrue(runCatching { MusicPlaylists.validate(MusicPlaylist("two", "新歌单", listOf("missing")), existing, setOf("a")) }.isFailure)
    }

    @Test fun libraryRemovalCleansListensPlaylistsAndQueueWithoutTouchingSource() {
        val playlists = listOf(MusicPlaylist("p", "通勤", listOf("sunny", "if", "sunny")))
        val listens = listOf(listen("1", "sunny", "2026-10-30T08:00:00Z"), listen("2", "if", "2026-10-30T09:00:00Z"))
        val removed = MusicLibrary.remove("sunny", tracks, listens, playlists)
        assertEquals(listOf("if", "lucky"), removed.tracks.map { it.id })
        assertEquals(listOf("if"), removed.listens.map { it.trackId })
        assertEquals(listOf("if"), removed.playlists.single().trackIds)
        assertEquals(listOf("if", "lucky"), MusicQueue.removeTrack(listOf("sunny", "if", "sunny", "lucky"), "sunny"))
        assertTrue(runCatching { MusicLibrary.remove("missing", tracks, listens, playlists) }.isFailure)
        assertEquals(3, playlists.single().trackIds.size)
    }

    @Test fun summaryFiltersPeriodsAndRanksByPlaysThenSecondsThenTitle() {
        val records = listOf(
            listen("1", "sunny", "2026-10-30T08:00:00Z"),
            listen("2", "sunny", "2026-10-30T09:00:00Z", 120),
            listen("3", "if", "2026-10-29T20:00:00Z", 274),
            listen("4", "lucky", "2026-09-30T20:00:00Z", 266),
            listen("5", "sunny", "2025-10-30T20:00:00Z", 259)
        )
        val day = MusicListening.summary(records, tracks, Period.DAY, LocalDate.parse("2026-10-30"), utc)
        assertEquals(MusicSummary(2, 220, 1, 220, listOf(MusicRankedTrack(tracks[0], 2, 220, at("2026-10-30T09:00:00Z")))), day)
        assertEquals("sunny", MusicListening.summary(records, tracks, Period.WEEK, LocalDate.parse("2026-10-30"), utc).ranking.first().track.id)
        assertEquals(3, MusicListening.summary(records, tracks, Period.MONTH, LocalDate.parse("2026-10-30"), utc).plays)
        assertEquals(4, MusicListening.summary(records, tracks, Period.YEAR, LocalDate.parse("2026-10-30"), utc).plays)
        assertTrue(MusicListening.summary(records, tracks, Period.YEAR, LocalDate.parse("2024-01-01"), utc).ranking.isEmpty())
    }

    @Test fun equalPlaysUseListenedSecondsThenTitle() {
        val records = listOf(
            listen("1", "lucky", "2026-10-30T08:00:00Z", 100),
            listen("2", "if", "2026-10-30T09:00:00Z", 100),
            listen("3", "sunny", "2026-10-30T10:00:00Z", 200)
        )
        assertEquals(listOf("sunny", "if", "lucky"), MusicListening.summary(records, tracks, Period.DAY,
            LocalDate.parse("2026-10-30"), utc).ranking.map { it.track.id })
    }

    @Test fun suggestionUsesRealFavoritesAndFallsBackWithoutValidHistory() {
        val records = listOf(
            listen("1", "if", "2026-10-30T08:00:00Z", 999),
            listen("2", "sunny", "2026-10-30T09:00:00Z", 10),
            listen("3", "sunny", "2026-10-30T10:00:00Z", 10),
            listen("4", "missing", "2026-10-30T11:00:00Z", 9999)
        )
        assertEquals(MusicSuggestion(tracks[0], personalized = true), MusicRecommendation.pick(tracks, records))
        assertEquals(MusicSuggestion(tracks[1], personalized = true), MusicRecommendation.pick(tracks, listOf(
            listen("5", "sunny", "2026-10-30T09:00:00Z", 100),
            listen("6", "if", "2026-10-30T10:00:00Z", 200)
        )))
        assertEquals(MusicSuggestion(tracks[0], personalized = false), MusicRecommendation.pick(tracks, emptyList()))
        assertEquals(MusicSuggestion(tracks[0], personalized = false),
            MusicRecommendation.pick(tracks, listOf(listen("7", "missing", "2026-10-30T09:00:00Z"))))
        assertEquals(null, MusicRecommendation.pick(emptyList(), records))
    }

    @Test fun invalidDurationFallsBackAndUnknownTracksAreSkipped() {
        val records = listOf(
            listen("1", "sunny", "2026-10-30T08:00:00Z", -1),
            listen("2", "missing", "2026-10-30T09:00:00Z", 999)
        )
        val summary = MusicListening.summary(records, tracks, Period.DAY, LocalDate.parse("2026-10-30"), utc)
        assertEquals(1, summary.plays)
        assertEquals(269L, summary.seconds)
    }

    @Test fun rangeUsesLocalWeekAndExclusiveEndBoundary() {
        val records = listOf(
            listen("before", "sunny", "2026-10-25T23:59:59Z"),
            listen("first", "sunny", "2026-10-26T00:00:00Z"),
            listen("last", "sunny", "2026-11-01T23:59:59Z"),
            listen("after", "sunny", "2026-11-02T00:00:00Z")
        )
        val summary = MusicListening.summary(records, tracks, Period.WEEK, LocalDate.parse("2026-10-30"), utc)
        assertEquals(2, summary.plays)
        assertEquals(200L, summary.seconds)
        assertEquals(at("2026-11-01T23:59:59Z"), summary.ranking.single().lastPlayedAt)
    }

    @Test fun trendFillsBinsAndMatchesSummaryAcrossPeriods() {
        val records = listOf(
            listen("1", "sunny", "2024-02-01T08:00:00Z", 100),
            listen("2", "if", "2024-02-29T23:59:59Z", 200),
            listen("3", "lucky", "2024-03-01T00:00:00Z", 300)
        )
        val anchor = LocalDate.parse("2024-02-20")
        Period.entries.forEach { period ->
            val trend = MusicListening.trend(records, tracks, period, anchor, utc)
            val summary = MusicListening.summary(records, tracks, period, anchor, utc)
            assertEquals(summary.seconds, trend.sumOf { it.seconds })
        }
        assertEquals(24, MusicListening.trend(records, tracks, Period.DAY, anchor, utc).size)
        assertEquals(29, MusicListening.trend(records, tracks, Period.MONTH, anchor, utc).size)
        assertEquals(12, MusicListening.trend(records, tracks, Period.YEAR, anchor, utc).size)
        assertEquals(200L, MusicListening.trend(records, tracks, Period.MONTH, anchor, utc).last().seconds)
    }

    @Test fun activeDayAverageRoundsAndComparisonUsesPreviousWholePeriod() {
        val records = listOf(
            listen("1", "sunny", "2026-10-30T08:00:00Z", 100),
            listen("2", "if", "2026-10-30T09:00:00Z", 101),
            listen("3", "lucky", "2026-10-29T09:00:00Z", 50),
            listen("4", "sunny", "2026-10-23T09:00:00Z", 80)
        )
        val anchor = LocalDate.parse("2026-10-30")
        val summary = MusicListening.summary(records, tracks, Period.WEEK, anchor, utc)
        assertEquals(2, summary.activeDays)
        assertEquals(126L, summary.averageSeconds)
        assertEquals(Comparison(251, 80), MusicListening.compare(records, tracks, Period.WEEK, anchor, utc))
    }

    @Test fun dailySecondsUsesLocalDatesIncludingDst() {
        val zone = ZoneId.of("America/New_York")
        val records = listOf(
            listen("1", "sunny", "2026-11-01T05:30:00Z", 60),
            listen("2", "if", "2026-11-01T06:30:00Z", 90)
        )
        assertEquals(mapOf(LocalDate.parse("2026-11-01") to 150L), MusicListening.dailySeconds(records, tracks, zone))
    }

    @Test fun emptyInputProducesZeroSummaryAndZeroFilledTrend() {
        val summary = MusicListening.summary(emptyList(), tracks, Period.DAY, LocalDate.parse("2026-10-30"), utc)
        assertEquals(MusicSummary(0, 0, 0, 0, emptyList()), summary)
        assertTrue(MusicListening.trend(emptyList(), tracks, Period.DAY, LocalDate.parse("2026-10-30"), utc).all { it.seconds == 0L })
    }

    @Test fun bilibiliEntryUsesPartOwnerAndLocalFallbacks() {
        val sample = """{"media_type":2,"is_completed":true,"total_time_milli":225186,"title":"【囧菌翻唱】东京不太热","bvid":"BV1as411D7rn","owner_name":"封茗囧菌","page_data":{"cid":3533764,"part":"【囧菌翻唱】东京不太热"}}"""
        val metadata = BilibiliMusicImport.parseEntry(sample, "c_3533764")
        assertEquals(BilibiliMusicEntry("【囧菌翻唱】东京不太热", "封茗囧菌", 225, true, "BV1as411D7rn", 3533764), metadata)
        assertEquals(metadata.title, BilibiliMusicImport.candidateTitle(metadata, "16", 1))
        assertEquals("${metadata.title}（16）", BilibiliMusicImport.candidateTitle(metadata, "16", 2))
        assertEquals(false, BilibiliMusicImport.parseEntry(sample.replace("\"is_completed\":true", "\"is_completed\":false"), "c_3533764").completed)
    }

    @Test fun damagedBilibiliEntryDoesNotInventMetadata() {
        assertEquals(BilibiliMusicEntry("c_3533764", "", 0, true),
            BilibiliMusicImport.parseEntry("not-json", " c_3533764 "))
        assertEquals(BilibiliMusicEntry("主标题", "UP", 0, true),
            BilibiliMusicImport.parseEntry("""{"title":" 主标题 ","owner_name":" UP ","page_data":{"part":"  "}}""", ""))
        assertEquals("未命名音频", BilibiliMusicImport.parseEntry(null, "").title)
    }

    @Test fun playbackQueueEditingAndListeningThresholdRules() {
        val ids = listOf("a", "b", "c")
        assertEquals(MusicQueueSections(listOf("a"), "b", listOf("c")), MusicQueue.sections(ids, "b"))
        assertEquals(MusicQueueSections(emptyList(), null, ids), MusicQueue.sections(ids, null))
        assertEquals(listOf("a", "c", "b"), MusicQueue.moveUpcoming(ids, "a", 0, 1))
        assertEquals(ids, MusicQueue.moveUpcoming(ids, "b", 0, 1))
        assertEquals(listOf("b", "a", "c"), MusicQueue.move(ids, 1, 0))
        assertEquals(ids, MusicQueue.move(ids, -1, 2))
        assertEquals(listOf("a", "c"), MusicQueue.remove(ids, 1))
        assertEquals(listOf("b"), MusicQueue.clearUpcoming(ids, "b"))
        assertEquals(emptyList<String>(), MusicQueue.clearUpcoming(ids, null))
        assertEquals("c", MusicQueue.nextId(ids, "b", wrap = false))
        assertEquals(null, MusicQueue.nextId(ids, "c", wrap = false))
        assertEquals("a", MusicQueue.nextId(ids, "c", wrap = true))
        assertEquals(8L, MusicListenSession.seconds(8_500, 1_000, 1_499))
        assertEquals(10L, MusicListenSession.seconds(8_500, 1_000, 2_500))
        assertEquals(8L, MusicListenSession.seconds(8_500, null, 99_999))
        assertEquals(false, MusicListenSession.recordable(9))
        assertEquals(true, MusicListenSession.recordable(10))
    }

    @Test fun bilibiliSharedDirectoryAndDeduplicationRules() {
        assertEquals(3, BilibiliMusicImport.CACHE_DEPTH)
        assertEquals(3533764L, BilibiliMusicImport.cacheCid(" c_3533764 "))
        assertEquals(0L, BilibiliMusicImport.cacheCid("16"))
        assertEquals(0L, BilibiliMusicImport.cacheCid("c_0"))
        assertEquals(0L, BilibiliMusicImport.cacheCid("c_12a"))
        assertEquals(42L, BilibiliMusicImport.sourceCid(BilibiliMusicImport.parseEntry(null, "c_42"), "c_42"))
        assertEquals(7L, BilibiliMusicImport.sourceCid(BilibiliMusicEntry("标题", "", 1, true, cid = 7), "c_42"))
        assertEquals("内部存储/Music/专注助手/B站导入", BilibiliMusicImport.treeLabel("primary:Music/专注助手/B站导入"))
        assertEquals("内部存储", BilibiliMusicImport.treeLabel("primary:"))
        assertEquals("1A2B-3C4D/Music", BilibiliMusicImport.treeLabel("1A2B-3C4D:Music/"))
        val imported = listOf(MusicTrack("a", "A", "", 1, sourceCid = 7), MusicTrack("b", "B", "", 1))
        assertEquals(setOf(7L), BilibiliMusicImport.importedCids(imported))
    }
}
