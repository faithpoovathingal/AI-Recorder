package com.faithpoovathingal.airecorder.data.db

import android.content.Context
import androidx.room.*
import androidx.room.migration.Migration
import androidx.sqlite.db.SupportSQLiteDatabase
import kotlinx.coroutines.flow.Flow

// ---------- Entities ----------

@Entity(tableName = "sessions")
data class SessionEntity(
    @PrimaryKey val sessionId: String,          // e.g. "interview_20261201_1430"
    val title: String,
    val audioMasterPath: String,
    val audioEnhancedPath: String? = null,      // filled by PC after ffmpeg cleanup
    val distanceMode: String = "NORMAL",        // NORMAL | FAR_FIELD
    val createdAt: Long,
    val updatedAt: Long,
    val durationMs: Long = 0,
    val pipelineStatus: String = "recorded",    // recorded|live_synced|offline_transcribed|gemini_validated|proofread_complete
    val syncStatus: String = "pending",         // pending|synced|failed
    val liveDraftJson: String = "[]",           // JSON array of live segments
    val offlineAsrJson: String = "[]",          // filled by PC
    val geminiValidatedJson: String = "[]",     // filled by PC
    val finalEditedJson: String = "[]",         // PC proofread editor output
)

@Entity(tableName = "markers")
data class MarkerEntity(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val sessionId: String,
    val markerId: String,                       // client-side UUID
    val timestampMs: Long,
    val type: String,                           // new_speaker | key_story | check_name
    val note: String = "",
    val createdAt: Long,
)

// ---------- DAOs ----------

@Dao
interface SessionDao {
    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsert(session: SessionEntity)

    @Query("SELECT * FROM sessions ORDER BY createdAt DESC")
    fun observeAll(): Flow<List<SessionEntity>>

    @Query("SELECT * FROM sessions WHERE sessionId = :id")
    suspend fun get(id: String): SessionEntity?

    @Query("SELECT * FROM sessions WHERE syncStatus = 'pending' LIMIT 5")
    suspend fun getPendingSync(): List<SessionEntity>

    @Query("UPDATE sessions SET syncStatus = :status, updatedAt = :ts WHERE sessionId = :id")
    suspend fun updateSyncStatus(id: String, status: String, ts: Long)

    @Query("UPDATE sessions SET pipelineStatus = :status, updatedAt = :ts WHERE sessionId = :id")
    suspend fun updatePipelineStatus(id: String, status: String, ts: Long)

    @Query("UPDATE sessions SET liveDraftJson = :json, updatedAt = :ts WHERE sessionId = :id")
    suspend fun updateLiveDraft(id: String, json: String, ts: Long)

    @Query("UPDATE sessions SET offlineAsrJson = :json, pipelineStatus = 'offline_transcribed', updatedAt = :ts WHERE sessionId = :id")
    suspend fun updateOfflineAsr(id: String, json: String, ts: Long)

    @Query("UPDATE sessions SET geminiValidatedJson = :json, pipelineStatus = 'gemini_validated', updatedAt = :ts WHERE sessionId = :id")
    suspend fun updateGeminiValidated(id: String, json: String, ts: Long)

    @Query("UPDATE sessions SET finalEditedJson = :json, pipelineStatus = 'proofread_complete', updatedAt = :ts WHERE sessionId = :id")
    suspend fun updateFinalEdited(id: String, json: String, ts: Long)

    @Query("UPDATE sessions SET audioEnhancedPath = :path, updatedAt = :ts WHERE sessionId = :id")
    suspend fun updateEnhancedAudio(id: String, path: String, ts: Long)

    @Delete
    suspend fun delete(session: SessionEntity)
}

@Dao
interface MarkerDao {
    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsert(marker: MarkerEntity)

    @Query("SELECT * FROM markers WHERE sessionId = :sessionId ORDER BY timestampMs")
    suspend fun getForSession(sessionId: String): List<MarkerEntity>

    @Query("DELETE FROM markers WHERE sessionId = :sessionId")
    suspend fun deleteForSession(sessionId: String)
}

// ---------- Database ----------

@Database(entities = [SessionEntity::class, MarkerEntity::class], version = 1, exportSchema = false)
abstract class SessionDatabase : RoomDatabase() {
    abstract fun sessionDao(): SessionDao
    abstract fun markerDao(): MarkerDao

    companion object {
        @Volatile private var INSTANCE: SessionDatabase? = null

        fun get(context: Context): SessionDatabase =
            INSTANCE ?: synchronized(this) {
                Room.databaseBuilder(context.applicationContext, SessionDatabase::class.java, "airecorder.db")
                    .fallbackToDestructiveMigration()
                    .build()
                    .also { INSTANCE = it }
            }
    }
}
