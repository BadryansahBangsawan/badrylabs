package com.badrylabs.hq.data

import android.content.Context
import androidx.room.Dao
import androidx.room.Database
import androidx.room.Entity
import androidx.room.PrimaryKey
import androidx.room.Query
import androidx.room.Room
import androidx.room.RoomDatabase
import androidx.room.Upsert
import kotlinx.coroutines.flow.Flow

/** The last answer of one screen, as JSON, and when it arrived (epoch milliseconds). */
@Entity(tableName = "answers")
data class Answer(@PrimaryKey val key: String, val body: String, val at: Long)

@Dao
interface AnswerDao {
    @Query("SELECT * FROM answers WHERE `key` = :key")
    suspend fun get(key: String): Answer?

    @Query("SELECT * FROM answers WHERE `key` = :key")
    fun observe(key: String): Flow<Answer?>

    @Query("SELECT * FROM answers WHERE `key` IN (:keys) OR `key` LIKE :prefix || '%' ORDER BY at DESC LIMIT 6")
    fun newest(keys: List<String>, prefix: String): Flow<List<Answer>>

    @Upsert
    suspend fun put(answer: Answer)

    @Query("DELETE FROM answers WHERE `key` = :key")
    suspend fun delete(key: String)

    @Query("DELETE FROM answers")
    suspend fun clear()
}

@Database(entities = [Answer::class], version = 1, exportSchema = false)
abstract class Cache : RoomDatabase() {
    abstract fun answers(): AnswerDao

    companion object {
        // A cache: after a schema change it is simply filled again.
        fun open(context: Context): Cache = Room.databaseBuilder(context, Cache::class.java, "cache.db")
            .fallbackToDestructiveMigration(dropAllTables = true)
            .build()
    }
}
