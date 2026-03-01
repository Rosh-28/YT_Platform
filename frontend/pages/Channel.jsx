import { useState, useEffect } from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import {
  getChannelInfo,
  getChannelVideos,
  subscribeChannel,
  updateProfile,
  deleteVideo,
  getCurrentUserId,
  mediaUrl,
  formatViews,
  getInitial,
} from '../services/api.js'

export default function Channel() {
  const { userId } = useParams()
  const navigate = useNavigate()

  const [channel, setChannel] = useState(null)
  const [videos, setVideos] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [subCount, setSubCount] = useState(0)
  const [subscribed, setSubscribed] = useState(false)
  const [subLoading, setSubLoading] = useState(false)

  const [editingDesc, setEditingDesc] = useState(false)
  const [descDraft, setDescDraft] = useState('')
  const [savingDesc, setSavingDesc] = useState(false)

  const [deletingId, setDeletingId] = useState(null)
  const [confirmDelete, setConfirmDelete] = useState(null) // video id to confirm

  const currentUserId = getCurrentUserId()
  const isOwner = currentUserId && currentUserId === userId

  useEffect(() => {
    setLoading(true)
    setError('')
    Promise.all([getChannelInfo(userId), getChannelVideos(userId)])
      .then(([ch, vids]) => {
        setChannel(ch)
        setSubCount(ch.subscriber_count ?? 0)
        setSubscribed(ch.is_subscribed ?? false)
        setDescDraft(ch.channel_description ?? '')
        setVideos(vids)
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false))
  }, [userId])

  async function handleSubscribe() {
    if (!localStorage.getItem('token')) { navigate('/login'); return }
    setSubLoading(true)
    try {
      const res = await subscribeChannel(userId)
      setSubscribed(res.subscribed)
      setSubCount(res.subscriber_count)
    } catch (err) {
      alert(err.message)
    } finally {
      setSubLoading(false)
    }
  }

  async function handleSaveDesc() {
    setSavingDesc(true)
    try {
      await updateProfile({ channel_description: descDraft })
      setChannel((prev) => ({ ...prev, channel_description: descDraft }))
      setEditingDesc(false)
    } catch (err) {
      alert(err.message)
    } finally {
      setSavingDesc(false)
    }
  }

  async function handleDelete(videoId) {
    setDeletingId(videoId)
    try {
      await deleteVideo(videoId)
      setVideos((prev) => prev.filter((v) => v.id !== videoId))
    } catch (err) {
      alert(err.message)
    } finally {
      setDeletingId(null)
      setConfirmDelete(null)
    }
  }

  if (loading) {
    return (
      <div className="channel-page">
        <div className="channel-banner skeleton" style={{ height: 120, borderRadius: 'var(--radius)' }} />
        <div style={{ display: 'flex', gap: 16, alignItems: 'center', padding: '16px 0' }}>
          <div className="skeleton" style={{ width: 72, height: 72, borderRadius: '50%' }} />
          <div style={{ flex: 1 }}>
            <div className="skeleton skeleton-line medium" style={{ marginBottom: 8 }} />
            <div className="skeleton skeleton-line short" />
          </div>
        </div>
        <div className="video-grid" style={{ marginTop: 24 }}>
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i}>
              <div className="skeleton skeleton-thumb" />
              <div className="skeleton skeleton-line full" style={{ marginTop: 8 }} />
              <div className="skeleton skeleton-line medium" style={{ marginTop: 6 }} />
            </div>
          ))}
        </div>
      </div>
    )
  }

  if (error || !channel) {
    return (
      <div className="empty-state" style={{ paddingTop: 80 }}>
        <span className="empty-state-icon">⚠️</span>
        <p className="empty-state-text">{error || 'Channel not found'}</p>
        <button className="btn btn-ghost btn-sm" onClick={() => navigate('/')} style={{ marginTop: 8 }}>
          Go home
        </button>
      </div>
    )
  }

  return (
    <div className="channel-page">
      {/* ── Channel header ─────────────────────────────── */}
      <div className="channel-header">
        <div className="channel-avatar-lg">
          {getInitial(channel.username)}
        </div>
        <div className="channel-header-info">
          <h1 className="channel-username">{channel.username}</h1>
          <p className="channel-stats">
            {subCount.toLocaleString()} subscriber{subCount !== 1 ? 's' : ''}
            &nbsp;·&nbsp;
            {videos.length} video{videos.length !== 1 ? 's' : ''}
          </p>

          {/* Channel description */}
          {!editingDesc ? (
            <div className="channel-desc-row">
              <p className="channel-description">
                {channel.channel_description || (isOwner ? '' : 'No description.')}
              </p>
              {isOwner && (
                <button
                  className="btn btn-ghost btn-sm"
                  onClick={() => setEditingDesc(true)}
                  title="Edit description"
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
                    <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
                  </svg>
                  {channel.channel_description ? 'Edit' : 'Add description'}
                </button>
              )}
            </div>
          ) : (
            <div className="channel-desc-edit">
              <textarea
                className="channel-desc-textarea"
                value={descDraft}
                onChange={(e) => setDescDraft(e.target.value)}
                rows={3}
                placeholder="Describe your channel…"
                autoFocus
              />
              <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                <button
                  className="btn btn-primary btn-sm"
                  onClick={handleSaveDesc}
                  disabled={savingDesc}
                >
                  {savingDesc ? 'Saving…' : 'Save'}
                </button>
                <button
                  className="btn btn-ghost btn-sm"
                  onClick={() => { setEditingDesc(false); setDescDraft(channel.channel_description ?? '') }}
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Subscribe / own channel action */}
        {!isOwner && (
          <button
            className={`btn btn-sm${subscribed ? ' btn-subscribed' : ' btn-primary'}`}
            disabled={subLoading}
            onClick={handleSubscribe}
            style={{ alignSelf: 'flex-start', marginTop: 4 }}
          >
            {subscribed ? 'Subscribed' : 'Subscribe'}
          </button>
        )}
      </div>

      <div className="channel-divider" />

      {/* ── Videos section ─────────────────────────────── */}
      <div className="channel-videos-header">
        <h2 className="section-title" style={{ fontSize: '1.1rem' }}>Videos</h2>
      </div>

      {videos.length === 0 ? (
        <div className="empty-state" style={{ paddingTop: 40 }}>
          <span className="empty-state-icon">📭</span>
          <p className="empty-state-text">No videos yet</p>
          {isOwner && (
            <Link to="/upload" className="btn btn-primary btn-sm" style={{ marginTop: 12 }}>
              Upload a video
            </Link>
          )}
        </div>
      ) : (
        <div className="video-grid">
          {videos.map((v) => (
            <ChannelVideoCard
              key={v.id}
              video={v}
              isOwner={isOwner}
              confirmDelete={confirmDelete}
              deletingId={deletingId}
              onAskDelete={(id) => setConfirmDelete(id)}
              onCancelDelete={() => setConfirmDelete(null)}
              onConfirmDelete={handleDelete}
            />
          ))}
        </div>
      )}

      {/* ── Delete confirmation modal ──────────────────── */}
      {confirmDelete && (
        <div className="modal-overlay" onClick={() => setConfirmDelete(null)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <h3 className="modal-title">Delete video?</h3>
            <p className="modal-body">
              This will permanently remove the video&nbsp;
              <strong>{videos.find((v) => v.id === confirmDelete)?.title}</strong>
              &nbsp;and all its comments. This cannot be undone.
            </p>
            <div className="modal-actions">
              <button
                className="btn btn-danger btn-sm"
                disabled={deletingId === confirmDelete}
                onClick={() => handleDelete(confirmDelete)}
              >
                {deletingId === confirmDelete ? 'Deleting…' : 'Delete'}
              </button>
              <button className="btn btn-ghost btn-sm" onClick={() => setConfirmDelete(null)}>
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function ChannelVideoCard({ video, isOwner, confirmDelete, deletingId, onAskDelete, onCancelDelete, onConfirmDelete }) {
  const navigate = useNavigate()
  const thumbSrc = video.thumbnail_path ? mediaUrl(video.thumbnail_path) : null

  return (
    <article className="video-card channel-video-card">
      <div className="video-thumb" style={{ cursor: 'pointer' }} onClick={() => navigate(`/watch/${video.id}`)}>
        {thumbSrc ? (
          <img src={thumbSrc} alt={video.title} loading="lazy" onError={(e) => { e.target.style.display = 'none' }} />
        ) : (
          <div className="thumb-placeholder">
            <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
              <polygon points="5 3 19 12 5 21 5 3" />
            </svg>
            <span>No Preview</span>
          </div>
        )}
      </div>

      <div className="video-info" style={{ alignItems: 'flex-start' }}>
        <div className="video-meta" style={{ flex: 1 }}>
          <h3 className="video-title" style={{ cursor: 'pointer' }} onClick={() => navigate(`/watch/${video.id}`)}>
            {video.title}
          </h3>
          <p className="video-stats">{formatViews(video.views ?? 0)}</p>
        </div>

        {isOwner && (
          <button
            className="btn btn-danger-ghost btn-icon"
            title="Delete video"
            onClick={(e) => { e.stopPropagation(); onAskDelete(video.id) }}
            style={{ flexShrink: 0 }}
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <polyline points="3 6 5 6 21 6" />
              <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
              <path d="M10 11v6M14 11v6" />
              <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
            </svg>
          </button>
        )}
      </div>
    </article>
  )
}
