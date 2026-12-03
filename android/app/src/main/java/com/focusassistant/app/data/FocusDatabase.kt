package com.focusassistant.app.data

import androidx.room.Dao
import androidx.room.Database
import androidx.room.Entity
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.PrimaryKey
import androidx.room.Query
import androidx.room.RoomDatabase
import androidx.room.migration.Migration
import androidx.sqlite.db.SupportSQLiteDatabase
import kotlinx.coroutines.flow.Flow

@Entity(tableName = "projects")
internal data class ProjectRow(@PrimaryKey val id: String, val payload: String, val position: Int)
@Entity(tableName = "todos")
internal data class TodoRow(@PrimaryKey val id: String, val payload: String, val position: Int)
@Entity(tableName = "habits")
internal data class HabitRow(@PrimaryKey val id: String, val payload: String, val position: Int)
@Entity(tableName = "habit_logs")
internal data class HabitLogRow(@PrimaryKey val id: String, val payload: String, val position: Int)
@Entity(tableName = "sessions")
internal data class SessionRow(@PrimaryKey val id: String, val payload: String, val position: Int)
@Entity(tableName = "progress")
internal data class ProgressRow(@PrimaryKey val id: String, val payload: String, val position: Int)
@Entity(tableName = "settings")
internal data class SettingsRow(@PrimaryKey val id: Int = 1, val payload: String)
@Entity(tableName = "active_timer")
internal data class TimerRow(@PrimaryKey val id: Int = 1, val payload: String)
@Entity(tableName = "store_revision")
internal data class RevisionRow(@PrimaryKey val id: Int = 1, val revision: Long = 0)
@Entity(tableName = "diary")
internal data class DiaryRow(@PrimaryKey val id: String, val payload: String, val position: Int)
@Entity(tableName = "diary_drafts")
internal data class DiaryDraftRow(@PrimaryKey val id: String, val payload: String, val position: Int)
@Entity(tableName = "asset_accounts")
internal data class AssetAccountRow(@PrimaryKey val id: String, val payload: String, val position: Int)
@Entity(tableName = "asset_snapshots")
internal data class AssetSnapshotRow(@PrimaryKey val id: String, val payload: String, val position: Int)
@Entity(tableName = "wishes")
internal data class WishRow(@PrimaryKey val id: String, val payload: String, val position: Int)
@Entity(tableName = "job_opportunities")
internal data class JobOpportunityRow(@PrimaryKey val id: String, val payload: String, val position: Int)
@Entity(tableName = "auto_apply_records")
internal data class AutoApplyRecordRow(@PrimaryKey val id: String, val payload: String, val position: Int)
@Entity(tableName = "auto_apply_settings")
internal data class AutoApplySettingsRow(@PrimaryKey val id: Int = 1, val payload: String)
@Entity(tableName = "music_tracks")
internal data class MusicTrackRow(@PrimaryKey val id: String, val payload: String, val position: Int)
@Entity(tableName = "music_listens")
internal data class MusicListenRow(@PrimaryKey val id: String, val payload: String, val position: Int)
@Entity(tableName = "music_playlists")
internal data class MusicPlaylistRow(@PrimaryKey val id: String, val payload: String, val position: Int)

@Dao
internal interface FocusDao {
    @Query("SELECT * FROM projects ORDER BY position") suspend fun projects(): List<ProjectRow>
    @Query("SELECT * FROM todos ORDER BY position") suspend fun todos(): List<TodoRow>
    @Query("SELECT * FROM habits ORDER BY position") suspend fun habits(): List<HabitRow>
    @Query("SELECT * FROM habit_logs ORDER BY position") suspend fun habitLogs(): List<HabitLogRow>
    @Query("SELECT * FROM sessions ORDER BY position") suspend fun sessions(): List<SessionRow>
    @Query("SELECT * FROM progress ORDER BY position") suspend fun progress(): List<ProgressRow>
    @Query("SELECT * FROM settings WHERE id = 1") suspend fun settings(): SettingsRow?
    @Query("SELECT * FROM active_timer WHERE id = 1") suspend fun timer(): TimerRow?
    @Query("SELECT revision FROM store_revision WHERE id = 1") fun observeRevision(): Flow<Long?>
    @Query("SELECT revision FROM store_revision WHERE id = 1") suspend fun revision(): Long?
    @Insert(onConflict = OnConflictStrategy.IGNORE) suspend fun initializeRevision(row: RevisionRow)
    @Query("UPDATE store_revision SET revision = revision + 1 WHERE id = 1") suspend fun bumpRevision()
    @Insert(onConflict = OnConflictStrategy.REPLACE) suspend fun putProjects(rows: List<ProjectRow>)
    @Insert(onConflict = OnConflictStrategy.REPLACE) suspend fun putTodos(rows: List<TodoRow>)
    @Insert(onConflict = OnConflictStrategy.REPLACE) suspend fun putHabits(rows: List<HabitRow>)
    @Insert(onConflict = OnConflictStrategy.REPLACE) suspend fun putHabitLogs(rows: List<HabitLogRow>)
    @Insert(onConflict = OnConflictStrategy.REPLACE) suspend fun putSessions(rows: List<SessionRow>)
    @Insert(onConflict = OnConflictStrategy.REPLACE) suspend fun putProgress(rows: List<ProgressRow>)
    @Insert(onConflict = OnConflictStrategy.REPLACE) suspend fun putSettings(row: SettingsRow)
    @Insert(onConflict = OnConflictStrategy.REPLACE) suspend fun putTimer(row: TimerRow)
    @Query("DELETE FROM projects WHERE id IN (:ids)") suspend fun removeProjects(ids: List<String>)
    @Query("DELETE FROM todos WHERE id IN (:ids)") suspend fun removeTodos(ids: List<String>)
    @Query("DELETE FROM habits WHERE id IN (:ids)") suspend fun removeHabits(ids: List<String>)
    @Query("DELETE FROM habit_logs WHERE id IN (:ids)") suspend fun removeHabitLogs(ids: List<String>)
    @Query("DELETE FROM sessions WHERE id IN (:ids)") suspend fun removeSessions(ids: List<String>)
    @Query("DELETE FROM progress WHERE id IN (:ids)") suspend fun removeProgress(ids: List<String>)
    @Query("DELETE FROM active_timer") suspend fun clearTimer()
    @Query("SELECT * FROM diary ORDER BY position") suspend fun diaries(): List<DiaryRow>
    @Insert(onConflict = OnConflictStrategy.REPLACE) suspend fun putDiaries(rows: List<DiaryRow>)
    @Query("DELETE FROM diary WHERE id IN (:ids)") suspend fun removeDiaries(ids: List<String>)
    @Query("SELECT * FROM diary_drafts ORDER BY position") suspend fun diaryDrafts(): List<DiaryDraftRow>
    @Insert(onConflict = OnConflictStrategy.REPLACE) suspend fun putDiaryDrafts(rows: List<DiaryDraftRow>)
    @Query("DELETE FROM diary_drafts WHERE id IN (:ids)") suspend fun removeDiaryDrafts(ids: List<String>)
    @Query("SELECT * FROM asset_accounts ORDER BY position") suspend fun assetAccounts(): List<AssetAccountRow>
    @Insert(onConflict = OnConflictStrategy.REPLACE) suspend fun putAssetAccounts(rows: List<AssetAccountRow>)
    @Query("DELETE FROM asset_accounts WHERE id IN (:ids)") suspend fun removeAssetAccounts(ids: List<String>)
    @Query("SELECT * FROM asset_snapshots ORDER BY position") suspend fun assetSnapshots(): List<AssetSnapshotRow>
    @Insert(onConflict = OnConflictStrategy.REPLACE) suspend fun putAssetSnapshots(rows: List<AssetSnapshotRow>)
    @Query("DELETE FROM asset_snapshots WHERE id IN (:ids)") suspend fun removeAssetSnapshots(ids: List<String>)
    @Query("SELECT * FROM wishes ORDER BY position") suspend fun wishes(): List<WishRow>
    @Insert(onConflict = OnConflictStrategy.REPLACE) suspend fun putWishes(rows: List<WishRow>)
    @Query("DELETE FROM wishes WHERE id IN (:ids)") suspend fun removeWishes(ids: List<String>)
    @Query("SELECT * FROM job_opportunities ORDER BY position") suspend fun jobOpportunities(): List<JobOpportunityRow>
    @Insert(onConflict = OnConflictStrategy.REPLACE) suspend fun putJobOpportunities(rows: List<JobOpportunityRow>)
    @Query("DELETE FROM job_opportunities WHERE id IN (:ids)") suspend fun removeJobOpportunities(ids: List<String>)
    @Query("SELECT * FROM auto_apply_records ORDER BY position") suspend fun autoApplyRecords(): List<AutoApplyRecordRow>
    @Insert(onConflict = OnConflictStrategy.REPLACE) suspend fun putAutoApplyRecords(rows: List<AutoApplyRecordRow>)
    @Query("DELETE FROM auto_apply_records WHERE id IN (:ids)") suspend fun removeAutoApplyRecords(ids: List<String>)
    @Query("SELECT * FROM auto_apply_settings WHERE id = 1") suspend fun autoApplySettings(): AutoApplySettingsRow?
    @Insert(onConflict = OnConflictStrategy.REPLACE) suspend fun putAutoApplySettings(row: AutoApplySettingsRow)
    @Query("SELECT * FROM music_tracks ORDER BY position") suspend fun musicTracks(): List<MusicTrackRow>
    @Insert(onConflict = OnConflictStrategy.REPLACE) suspend fun putMusicTracks(rows: List<MusicTrackRow>)
    @Query("DELETE FROM music_tracks WHERE id IN (:ids)") suspend fun removeMusicTracks(ids: List<String>)
    @Query("SELECT * FROM music_listens ORDER BY position") suspend fun musicListens(): List<MusicListenRow>
    @Insert(onConflict = OnConflictStrategy.REPLACE) suspend fun putMusicListens(rows: List<MusicListenRow>)
    @Query("DELETE FROM music_listens WHERE id IN (:ids)") suspend fun removeMusicListens(ids: List<String>)
    @Query("SELECT * FROM music_playlists ORDER BY position") suspend fun musicPlaylists(): List<MusicPlaylistRow>
    @Insert(onConflict = OnConflictStrategy.REPLACE) suspend fun putMusicPlaylists(rows: List<MusicPlaylistRow>)
    @Query("DELETE FROM music_playlists WHERE id IN (:ids)") suspend fun removeMusicPlaylists(ids: List<String>)
}

@Database(entities = [ProjectRow::class, TodoRow::class, HabitRow::class, HabitLogRow::class, SessionRow::class, ProgressRow::class, SettingsRow::class, TimerRow::class, RevisionRow::class, DiaryRow::class, DiaryDraftRow::class, AssetAccountRow::class, AssetSnapshotRow::class, WishRow::class, JobOpportunityRow::class, AutoApplyRecordRow::class, AutoApplySettingsRow::class, MusicTrackRow::class, MusicListenRow::class, MusicPlaylistRow::class], version = 10, exportSchema = false)
internal abstract class FocusDatabase : RoomDatabase() {
    abstract fun dao(): FocusDao

    companion object {
        /** v1 → v2 只新增日记表，覆盖升级保留原有专注、待办与设置数据。 */
        val MIGRATION_1_2 = object : Migration(1, 2) {
            override fun migrate(db: SupportSQLiteDatabase) {
                db.execSQL("CREATE TABLE IF NOT EXISTS `diary` (`id` TEXT NOT NULL, `payload` TEXT NOT NULL, `position` INTEGER NOT NULL, PRIMARY KEY(`id`))")
            }
        }
        /** v2 → v3 只新增日记草稿表，退到后台或被系统结束后草稿仍在。 */
        val MIGRATION_2_3 = object : Migration(2, 3) {
            override fun migrate(db: SupportSQLiteDatabase) {
                db.execSQL("CREATE TABLE IF NOT EXISTS `diary_drafts` (`id` TEXT NOT NULL, `payload` TEXT NOT NULL, `position` INTEGER NOT NULL, PRIMARY KEY(`id`))")
            }
        }
        /** v3 → v4 只新增资产账户、余额快照与心愿表，原有数据不动。 */
        val MIGRATION_3_4 = object : Migration(3, 4) {
            override fun migrate(db: SupportSQLiteDatabase) {
                listOf("asset_accounts", "asset_snapshots", "wishes").forEach {
                    db.execSQL("CREATE TABLE IF NOT EXISTS `$it` (`id` TEXT NOT NULL, `payload` TEXT NOT NULL, `position` INTEGER NOT NULL, PRIMARY KEY(`id`))")
                }
            }
        }
        /** v4 → v5 只新增本地求职职位表，现有数据不动。 */
        val MIGRATION_4_5 = object : Migration(4, 5) {
            override fun migrate(db: SupportSQLiteDatabase) {
                db.execSQL("CREATE TABLE IF NOT EXISTS `job_opportunities` (`id` TEXT NOT NULL, `payload` TEXT NOT NULL, `position` INTEGER NOT NULL, PRIMARY KEY(`id`))")
            }
        }
        /** v5 → v6 只新增自动投递记录与设置表，现有数据不动。 */
        val MIGRATION_5_6 = object : Migration(5, 6) {
            override fun migrate(db: SupportSQLiteDatabase) {
                db.execSQL("CREATE TABLE IF NOT EXISTS `auto_apply_records` (`id` TEXT NOT NULL, `payload` TEXT NOT NULL, `position` INTEGER NOT NULL, PRIMARY KEY(`id`))")
                db.execSQL("CREATE TABLE IF NOT EXISTS `auto_apply_settings` (`id` INTEGER NOT NULL, `payload` TEXT NOT NULL, PRIMARY KEY(`id`))")
            }
        }
        /** v6 → v7 只新增本机音乐曲库，音频本体另存应用私有目录。 */
        val MIGRATION_6_7 = object : Migration(6, 7) {
            override fun migrate(db: SupportSQLiteDatabase) {
                db.execSQL("CREATE TABLE IF NOT EXISTS `music_tracks` (`id` TEXT NOT NULL, `payload` TEXT NOT NULL, `position` INTEGER NOT NULL, PRIMARY KEY(`id`))")
            }
        }
        /** v7 → v8 只新增真实收听事件表，曲库、音频与其他本机数据不动。 */
        val MIGRATION_7_8 = object : Migration(7, 8) {
            override fun migrate(db: SupportSQLiteDatabase) {
                db.execSQL("CREATE TABLE IF NOT EXISTS `music_listens` (`id` TEXT NOT NULL, `payload` TEXT NOT NULL, `position` INTEGER NOT NULL, PRIMARY KEY(`id`))")
            }
        }
        /** v8 → v9 只新增本机歌单表，曲目顺序存于各自 payload，其他数据不动。 */
        val MIGRATION_8_9 = object : Migration(8, 9) {
            override fun migrate(db: SupportSQLiteDatabase) {
                db.execSQL("CREATE TABLE IF NOT EXISTS `music_playlists` (`id` TEXT NOT NULL, `payload` TEXT NOT NULL, `position` INTEGER NOT NULL, PRIMARY KEY(`id`))")
            }
        }
        /** v9 → v10 只新增习惯与每日打卡表，旧专注、待办和本机内容原样保留。 */
        val MIGRATION_9_10 = object : Migration(9, 10) {
            override fun migrate(db: SupportSQLiteDatabase) {
                db.execSQL("CREATE TABLE IF NOT EXISTS `habits` (`id` TEXT NOT NULL, `payload` TEXT NOT NULL, `position` INTEGER NOT NULL, PRIMARY KEY(`id`))")
                db.execSQL("CREATE TABLE IF NOT EXISTS `habit_logs` (`id` TEXT NOT NULL, `payload` TEXT NOT NULL, `position` INTEGER NOT NULL, PRIMARY KEY(`id`))")
            }
        }
    }
}
