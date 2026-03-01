import { useState, useEffect } from 'react'
import {
  getComments, addComment, deleteComment,
  likeComment, dislikeComment,
  getInitial, getCurrentUserId,
} from '../services/api.js'

// ── Single comment row (used for both top-level and replies) ──────────────────
function CommentItem({ comment, currentUserId, isLoggedIn, onDelete, onLike, onDislike, onPostReply, isReply = false }) {
  const [replyOpen, setReplyOpen] = useState(false)
  const [replyText, setReplyText] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const liked = currentUserId && comment.likes.includes(currentUserId)
  const disliked = currentUserId && comment.dislikes.includes(currentUserId)
  const isOwner = currentUserId && comment.user_id === currentUserId

  async function handleReplySubmit(e) {
    e.preventDefault()
    const trimmed = replyText.trim()
    if (!trimmed) return
    setSubmitting(true)
    try {
      await onPostReply(trimmed, comment.id)
      setReplyText('')
      setReplyOpen(false)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className={isReply ? 'comment-reply-item' : 'comment-item'}>
      <div className="avatar" style={{ width: 32, height: 32, fontSize: '0.75rem', flexShrink: 0 }}>
        {getInitial(comment.username)}
      </div>
      <div className="comment-body">
        <p className="comment-author">@{comment.username}</p>
        <p className="comment-text">{comment.content}</p>

        {/* Action bar */}
        <div className="comment-actions">
          {/* Like */}
          <button
            className={`comment-action-btn${liked ? ' active-like' : ''}`}
            onClick={() => isLoggedIn && onLike(comment.id)}
            title="Like"
            disabled={!isLoggedIn}
          >
            <svg viewBox="0 0 24 24" width="16" height="16" fill={liked ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2">
              <path d="M14 9V5a3 3 0 0 0-3-3l-4 9v11h11.28a2 2 0 0 0 2-1.7l1.38-9a2 2 0 0 0-2-2.3H14z" />
              <path d="M7 22H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h3" />
            </svg>
            {comment.likes.length > 0 && <span>{comment.likes.length}</span>}
          </button>

          {/* Dislike */}
          <button
            className={`comment-action-btn${disliked ? ' active-dislike' : ''}`}
            onClick={() => isLoggedIn && onDislike(comment.id)}
            title="Dislike"
            disabled={!isLoggedIn}
          >
            <svg viewBox="0 0 24 24" width="16" height="16" fill={disliked ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2">
              <path d="M10 15v4a3 3 0 0 0 3 3l4-9V2H5.72a2 2 0 0 0-2 1.7l-1.38 9a2 2 0 0 0 2 2.3H10z" />
              <path d="M17 2h2.67A2.31 2.31 0 0 1 22 4v7a2.31 2.31 0 0 1-2.33 2H17" />
            </svg>
            {comment.dislikes.length > 0 && <span>{comment.dislikes.length}</span>}
          </button>

          {/* Reply (only on top-level) */}
          {!isReply && isLoggedIn && (
            <button
              className="comment-action-btn comment-reply-btn"
              onClick={() => setReplyOpen((v) => !v)}
            >
              Reply
            </button>
          )}

          {/* Delete (owner only) */}
          {isOwner && (
            <button
              className="comment-action-btn comment-delete-btn"
              onClick={() => onDelete(comment.id)}
              title="Delete comment"
            >
              <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2">
                <polyline points="3 6 5 6 21 6" />
                <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
                <path d="M10 11v6M14 11v6" />
                <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
              </svg>
            </button>
          )}
        </div>

        {/* Inline reply form */}
        {replyOpen && (
          <form className="comment-reply-form" onSubmit={handleReplySubmit}>
            <textarea
              className="comment-textarea"
              placeholder={`Reply to @${comment.username}…`}
              value={replyText}
              onChange={(e) => setReplyText(e.target.value)}
              rows={2}
              autoFocus
            />
            <div className="comment-reply-form-actions">
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setReplyOpen(false); setReplyText('') }}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary btn-sm" disabled={submitting || !replyText.trim()}>
                {submitting ? <span className="spinner" /> : 'Reply'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}

// ── Main section ──────────────────────────────────────────────────────────────
export default function CommentSection({ videoId }) {
  const [comments, setComments] = useState([])
  const [text, setText] = useState('')
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  const isLoggedIn = !!localStorage.getItem('token')
  const currentUser = localStorage.getItem('username') ?? 'You'
  const currentUserId = getCurrentUserId()

  useEffect(() => {
    if (!videoId) return
    getComments(videoId)
      .then(setComments)
      .catch(() => setComments([]))
      .finally(() => setLoading(false))
  }, [videoId])

  // Top-level comments (no parent)
  const topLevel = comments.filter((c) => !c.parent_id)
  // Replies map: parentId -> [reply, ...]
  const repliesMap = comments
    .filter((c) => c.parent_id)
    .reduce((acc, c) => {
      ;(acc[c.parent_id] = acc[c.parent_id] || []).push(c)
      return acc
    }, {})

  async function handleSubmit(e) {
    e.preventDefault()
    const trimmed = text.trim()
    if (!trimmed) return
    setError('')
    setSubmitting(true)
    try {
      const res = await addComment(videoId, trimmed)
      const newComment = {
        id: res.id,
        user_id: currentUserId ?? '',
        username: currentUser,
        content: trimmed,
        parent_id: null,
        likes: [],
        dislikes: [],
      }
      setComments((prev) => [...prev, newComment])
      setText('')
    } catch (err) {
      setError(err.message)
    } finally {
      setSubmitting(false)
    }
  }

  async function handlePostReply(content, parentId) {
    const res = await addComment(videoId, content, parentId)
    const newReply = {
      id: res.id,
      user_id: currentUserId ?? '',
      username: currentUser,
      content,
      parent_id: parentId,
      likes: [],
      dislikes: [],
    }
    setComments((prev) => [...prev, newReply])
  }

  async function handleDelete(commentId) {
    try {
      await deleteComment(commentId)
      // Remove comment and any of its replies
      setComments((prev) => prev.filter((c) => c.id !== commentId && c.parent_id !== commentId))
    } catch (err) {
      alert(err.message)
    }
  }

  async function handleLike(commentId) {
    try {
      await likeComment(commentId)
      setComments((prev) =>
        prev.map((c) => {
          if (c.id !== commentId) return c
          const alreadyLiked = c.likes.includes(currentUserId)
          return {
            ...c,
            likes: alreadyLiked ? c.likes.filter((id) => id !== currentUserId) : [...c.likes, currentUserId],
            dislikes: c.dislikes.filter((id) => id !== currentUserId),
          }
        })
      )
    } catch { /* ignore */ }
  }

  async function handleDislike(commentId) {
    try {
      await dislikeComment(commentId)
      setComments((prev) =>
        prev.map((c) => {
          if (c.id !== commentId) return c
          const alreadyDisliked = c.dislikes.includes(currentUserId)
          return {
            ...c,
            dislikes: alreadyDisliked ? c.dislikes.filter((id) => id !== currentUserId) : [...c.dislikes, currentUserId],
            likes: c.likes.filter((id) => id !== currentUserId),
          }
        })
      )
    } catch { /* ignore */ }
  }

  const commonProps = { currentUserId, isLoggedIn, onDelete: handleDelete, onLike: handleLike, onDislike: handleDislike, onPostReply: handlePostReply }

  return (
    <section className="comments-section">
      <h2 className="comments-title">
        {loading ? 'Comments' : `${topLevel.length} Comment${topLevel.length !== 1 ? 's' : ''}`}
      </h2>

      {isLoggedIn ? (
        <form className="comment-form" onSubmit={handleSubmit}>
          <div className="avatar" style={{ flexShrink: 0 }}>{getInitial(currentUser)}</div>
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 8 }}>
            <textarea
              className="comment-textarea"
              placeholder="Add a comment…"
              value={text}
              onChange={(e) => setText(e.target.value)}
              rows={2}
            />
            {error && <span style={{ fontSize: '0.8rem', color: '#f55' }}>{error}</span>}
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button
                type="submit"
                className="btn btn-primary btn-sm"
                disabled={submitting || !text.trim()}
              >
                {submitting ? <span className="spinner" /> : 'Post'}
              </button>
            </div>
          </div>
        </form>
      ) : (
        <p style={{ fontSize: '0.875rem', color: 'var(--text-dim)', marginBottom: 20 }}>
          Sign in to leave a comment.
        </p>
      )}

      {loading ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {[1, 2, 3].map((i) => (
            <div key={i} style={{ display: 'flex', gap: 10 }}>
              <div className="skeleton" style={{ width: 32, height: 32, borderRadius: '50%', flexShrink: 0 }} />
              <div style={{ flex: 1 }}>
                <div className="skeleton skeleton-line" style={{ width: '30%', height: 12 }} />
                <div className="skeleton skeleton-line" style={{ width: '80%', height: 12 }} />
              </div>
            </div>
          ))}
        </div>
      ) : topLevel.length === 0 ? (
        <p style={{ color: 'var(--text-dim)', fontSize: '0.875rem' }}>No comments yet. Be the first!</p>
      ) : (
        <ul className="comment-list">
          {topLevel.map((c) => (
            <li key={c.id}>
              <CommentItem comment={c} {...commonProps} />
              {/* Replies thread */}
              {(repliesMap[c.id] ?? []).length > 0 && (
                <div className="comment-replies">
                  {(repliesMap[c.id] ?? []).map((r) => (
                    <CommentItem key={r.id} comment={r} {...commonProps} isReply />
                  ))}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

