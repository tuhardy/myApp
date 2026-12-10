package com.focusassistant.app.data

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.provider.DocumentsContract
import com.focusassistant.app.domain.BilibiliMusicImport
import com.focusassistant.app.domain.MusicTrack
import java.io.FileNotFoundException
import java.io.IOException
import java.security.MessageDigest

/** 一首曲目的 SAF 来源。目录用于定位，音频和封面 ID 用于精确删除，不递归删除缓存目录。 */
internal data class MusicSourceRef(
    val treeUri: Uri,
    val directoryId: String,
    val audioId: String,
    val coverId: String,
    val label: String,
)

internal object MusicSources {
    fun fromSource(treeUri: Uri, source: BilibiliMusicSource): MusicSourceRef = MusicSourceRef(
        treeUri, DocumentsContract.getDocumentId(source.rootUri), DocumentsContract.getDocumentId(source.audioUri),
        source.coverUri?.let(DocumentsContract::getDocumentId).orEmpty(),
        BilibiliMusicImport.treeLabel(DocumentsContract.getDocumentId(source.rootUri)),
    )

    fun stored(track: MusicTrack): MusicSourceRef? {
        if (track.sourceTreeUri.isBlank() || track.sourceDirectoryId.isBlank() || track.sourceAudioId.isBlank()) return null
        val label = track.sourcePathLabel.ifBlank { BilibiliMusicImport.treeLabel(track.sourceDirectoryId) }
        return MusicSourceRef(Uri.parse(track.sourceTreeUri), track.sourceDirectoryId, track.sourceAudioId, track.sourceCoverId, label)
    }

    /** 旧歌曲优先使用唯一 CID；有歧义时必须再按音频 SHA-256 唯一匹配。 */
    fun resolve(context: Context, track: MusicTrack): MusicSourceRef? {
        val stored = stored(track)
        val bound = MusicCacheBinding.current(context)
        // 同一棵树沿用精确关联；用户重新绑定不同目录后，允许按 CID/哈希恢复旧关联。
        if (stored != null && (bound == null || bound.uri == stored.treeUri)) return stored
        if (track.sourceCid <= 0) return stored
        if (bound == null) return stored
        val matches = MusicImportScanner.scan(context, bound.uri).sources.filter { source ->
            BilibiliMusicImport.sourceCid(source.metadata, source.candidate.directoryName) == track.sourceCid
        }
        val source = matches.singleOrNull() ?: matches.mapNotNull { candidate ->
            runCatching { contentHash(context, candidate) }.getOrNull()
                ?.takeIf { it == track.contentHash }?.let { candidate }
        }.singleOrNull() ?: return null
        return fromSource(bound.uri, source)
    }

    fun attach(track: MusicTrack, ref: MusicSourceRef): MusicTrack = track.copy(
        sourceTreeUri = ref.treeUri.toString(), sourceDirectoryId = ref.directoryId,
        sourceAudioId = ref.audioId, sourceCoverId = ref.coverId, sourcePathLabel = ref.label,
    )

    fun viewIntent(ref: MusicSourceRef): Intent = viewIntent(ref.treeUri, ref.directoryId)

    fun canWrite(context: Context, treeUri: Uri): Boolean = MusicCacheBinding.writable(context, treeUri)

    fun writableTree(context: Context, treeUri: Uri): Uri? = MusicCacheBinding.writableUri(context, treeUri)

    fun viewRootIntent(directory: BoundMusicDirectory): Intent =
        viewIntent(directory.uri, DocumentsContract.getTreeDocumentId(directory.uri))

    private fun viewIntent(treeUri: Uri, directoryId: String): Intent {
        val uri = DocumentsContract.buildDocumentUriUsingTree(treeUri, directoryId)
        return Intent(Intent.ACTION_VIEW).setDataAndType(uri, DocumentsContract.Document.MIME_TYPE_DIR)
            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
    }

    /** 返回封面删除警告；音频删除失败会中止整个曲库删除流程。视频及其他缓存不动。 */
    fun deleteAudioAndCover(context: Context, ref: MusicSourceRef): String? {
        deleteDocument(context, ref.treeUri, ref.audioId, "audio.m4s")
        if (ref.coverId.isBlank()) return null
        return try {
            deleteDocument(context, ref.treeUri, ref.coverId, "cover.jpg")
            null
        } catch (error: Exception) {
            "音乐源音频已删除，但源封面 cover.jpg 未能删除：${error.message ?: "请前往源文件夹手动处理"}"
        }
    }

    private fun deleteDocument(context: Context, treeUri: Uri, documentId: String, name: String) {
        require(documentId.isNotBlank()) { "未关联音乐源文件 $name，请重新绑定源目录。" }
        val uri = DocumentsContract.buildDocumentUriUsingTree(treeUri, documentId)
        try {
            if (!DocumentsContract.deleteDocument(context.contentResolver, uri)) throw IOException("系统未能删除 $name。")
        } catch (_: FileNotFoundException) {
            // 源文件已由用户删除，允许继续删除应用内副本。
        } catch (error: SecurityException) {
            throw IOException("系统未授予源目录写入权限，请重新绑定目录或前往源文件夹手动删除。", error)
        }
    }

    private fun contentHash(context: Context, source: BilibiliMusicSource): String {
        val digest = MessageDigest.getInstance("SHA-256")
        val input = context.contentResolver.openInputStream(source.audioUri) ?: throw IOException("无法读取源音频")
        input.use { stream ->
            val buffer = ByteArray(DEFAULT_BUFFER_SIZE)
            while (true) {
                val count = stream.read(buffer)
                if (count < 0) break
                digest.update(buffer, 0, count)
            }
        }
        return digest.digest().joinToString("") { "%02x".format(it.toInt() and 255) }
    }
}
