import { useState, useEffect, useRef, useCallback } from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import CommentSection from '../components/CommentSection.jsx'
import VideoCard from '../components/VideoCard.jsx'
import { getVideo, getVideos, likeVideo, getResolutions, mediaUrl, formatViews, getInitial, getChannelInfo, subscribeChannel, getCurrentUserId } from '../services/api.js'

export default function Watch() {
  const { id } = useParams()
  const navigate = useNavigate()

  const [video, setVideo] = useState(null)
  const [related, setRelated] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [descExpanded, setDescExpanded] = useState(false)
  const [liked, setLiked] = useState(false)
  const [likeCount, setLikeCount] = useState(0)
  const [liking, setLiking] = useState(false)
  const [subCount, setSubCount] = useState(0)
  const [subscribed, setSubscribed] = useState(false)
  const [subLoading, setSubLoading] = useState(false)

  // ── Playback controls ─────────────────────────────────
  const videoRef = useRef(null)
  const [playbackSpeed, setPlaybackSpeed] = useState(1)
  const [selectedResolution, setSelectedResolution] = useState('Auto')
  const [availableResolutions, setAvailableResolutions] = useState({})
  const [transcoding, setTranscoding] = useState(false)

  const SPEED_OPTIONS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2]

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' })
    setLoading(true)
    setError('')
    setVideo(null)

    Promise.all([getVideo(id), getVideos()])
      .then(([vid, all]) => {
        setVideo(vid)
        setLiked(vid.liked ?? false)
        setLikeCount(vid.likes ?? 0)
        setRelated(all.filter((v) => v.id !== id).slice(0, 10))
        setAvailableResolutions(vid.resolutions ?? {})
        setTranscoding(vid.transcoding ?? false)
        setSelectedResolution('Auto')
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false))
  }, [id])

  // Poll for resolution updates while transcoding is in progress
  useEffect(() => {
    if (!transcoding || !id) return
    const interval = setInterval(async () => {
      try {
        const data = await getResolutions(id)
        setAvailableResolutions(data.resolutions ?? {})
        if (!data.transcoding) {
          setTranscoding(false)
          clearInterval(interval)
        }
      } catch {
        // silently ignore poll errors
      }
    }, 4000)
    return () => clearInterval(interval)
  }, [transcoding, id])

  // Apply playback rate whenever it changes
  useEffect(() => {
    if (videoRef.current) videoRef.current.playbackRate = playbackSpeed
  }, [playbackSpeed])

  // When selectedResolution changes, swap the src while preserving playback position
  const handleResolutionChange = useCallback((label) => {
    const el = videoRef.current
    if (!el || !video) return
    const savedTime = el.currentTime
    const wasPaused = el.paused
    setSelectedResolution(label)
    const newSrc = label === 'Auto'
      ? mediaUrl(video.file_path)
      : mediaUrl(availableResolutions[label])
    el.src = newSrc
    el.load()
    const onReady = () => {
      el.currentTime = savedTime
      el.playbackRate = playbackSpeed
      if (!wasPaused) el.play().catch(() => {})
      el.removeEventListener('loadedmetadata', onReady)
    }
    el.addEventListener('loadedmetadata', onReady)
  }, [video, availableResolutions, playbackSpeed])

  if (loading) {
    return (
      <div className="watch-layout">
        <div>
          <div className="skeleton" style={{ aspectRatio: '16/9', borderRadius: 8, width: '100%' }} />
          <div className="skeleton skeleton-line full" style={{ marginTop: 16 }} />
          <div className="skeleton skeleton-line medium" style={{ marginTop: 8 }} />
        </div>
        <div>
          <div className="skeleton skeleton-line full" style={{ marginBottom: 14 }} />
          {[1, 2, 3].map((i) => (
            <div key={i} style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
              <div className="skeleton" style={{ width: 120, aspectRatio: '16/9', borderRadius: 6 }} />
              <div style={{ flex: 1 }}>
                <div className="skeleton skeleton-line full" />
                <div className="skeleton skeleton-line short" />
              </div>
            </div>
          ))}
        </div>
      </div>
    )
  }

  if (error || !video) {
    return (
      <div className="empty-state" style={{ paddingTop: 80 }}>
        <span className="empty-state-icon">⚠️</span>
        <p className="empty-state-text">{error || 'Video not found'}</p>
        <button className="btn btn-ghost btn-sm" onClick={() => navigate('/')} style={{ marginTop: 8 }}>
          Go home
        </button>
      </div>
    )
  }

  const videoSrc = mediaUrl(video.file_path)
  const thumbSrc = video.thumbnail_path ? mediaUrl(video.thumbnail_path) : null
  const shortDesc = video.description?.slice(0, 200)
  const longDesc = video.description
  const isTrimmed = longDesc && longDesc.length > 200

  const resolutionLabels = ['Auto', ...Object.keys(availableResolutions).sort((a, b) => {
    const order = ['360p', '480p', '720p', '1080p']
    return order.indexOf(a) - order.indexOf(b)
  })]

  return (
    <div className="watch-layout">
      {/* ── Main column ───────────────────────────────────── */}
      <div className="watch-main">
        <div className="video-player-wrapper">
          <video
            ref={videoRef}
            controls
            autoPlay
            poster={thumbSrc ?? undefined}
            style={{ borderRadius: 8 }}
            onPlay={() => { if (videoRef.current) videoRef.current.playbackRate = playbackSpeed }}
          >
            <source src={videoSrc} />
            Your browser does not support HTML5 video.
          </video>
        </div>

        {/* ── Video controls bar: resolution + playback speed ── */}
        <div className="video-controls-bar">
          <div className="vcb-group">
            <span className="vcb-label">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <rect x="2" y="3" width="20" height="14" rx="2" />
                <path d="M8 21h8M12 17v4" />
              </svg>
              Quality
            </span>
            <div className="vcb-pills">
              {resolutionLabels.map((label) => (
                <button
                  key={label}
                  className={`vcb-pill${selectedResolution === label ? ' active' : ''}`}
                  onClick={() => handleResolutionChange(label)}
                >
                  {label}
                </button>
              ))}
              {transcoding && (
                <span className="vcb-pill vcb-transcoding" title="More resolutions encoding">⏳ encoding…</span>
              )}
            </div>
          </div>

          <div className="vcb-group">
            <span className="vcb-label">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
              </svg>
              Speed
            </span>
            <div className="vcb-pills">
              {SPEED_OPTIONS.map((s) => (
                <button
                  key={s}
                  className={`vcb-pill${playbackSpeed === s ? ' active' : ''}`}
                  onClick={() => setPlaybackSpeed(s)}
                >
                  {s === 1 ? 'Normal' : `${s}×`}
                </button>
              ))}
            </div>
          </div>
        </div>

        <h1 className="watch-title">{video.title}</h1>

        <div className="watch-meta-bar">
          <span className="watch-stats">{formatViews(video.views ?? 0)}</span>
          <div className="watch-actions">
            <button
              className={`btn btn-sm${liked ? ' btn-primary' : ' btn-ghost'}`}
              style={{ gap: 6 }}
              disabled={liking}
              title={liked ? 'Unlike' : 'Like'}
              onClick={async () => {
                const savedToken = localStorage.getItem('token')
                if (!savedToken) { alert('Sign in to like videos'); return }
                setLiking(true)
                // Optimistic update
                setLiked((prev) => !prev)
                setLikeCount((prev) => liked ? prev - 1 : prev + 1)
                try {
                  const res = await likeVideo(video.id)
                  setLiked(res.liked)
                  setLikeCount(res.likes)
                } catch {
                  // Revert on error
                  setLiked((prev) => !prev)
                  setLikeCount((prev) => liked ? prev + 1 : prev - 1)
                } finally {
                  setLiking(false)
                }
              }}
            >
              <svg width="15" height="15" viewBox="0 0 24 24"
                fill={liked ? 'currentColor' : 'none'}
                stroke="currentColor" strokeWidth="2">
                <path d="M14 9V5a3 3 0 0 0-3-3l-4 9v11h11.28a2 2 0 0 0 2-1.7l1.38-9a2 2 0 0 0-2-2.3H14z" />
                <path d="M7 22H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h3" />
              </svg>
              {likeCount}
            </button>
            <button
              className="btn btn-ghost btn-sm"
              onClick={() => {
                navigator.clipboard?.writeText(window.location.href)
              }}
              title="Copy link"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8" />
                <polyline points="16 6 12 2 8 6" />
                <line x1="12" y1="2" x2="12" y2="15" />
              </svg>
              Share
            </button>
          </div>
        </div>

        <div className="watch-channel-row">
          <Link to={`/channel/${video.user_id}`} style={{ display: 'flex', alignItems: 'center', gap: 12, flex: 1, textDecoration: 'none' }}>
            <div className="channel-avatar">{getInitial(video.username || video.user_id)}</div>
            <div style={{ flex: 1 }}>
              <p className="channel-name">{video.username ?? 'Unknown channel'}</p>
              <p style={{ fontSize: '0.8rem', color: 'var(--text-dim)' }}>
                {subCount.toLocaleString()} subscriber{subCount !== 1 ? 's' : ''}
              </p>
            </div>
          </Link>
          {video.user_id !== getCurrentUserId() && (
            <button
              className={`btn btn-sm${subscribed ? ' btn-subscribed' : ' btn-primary'}`}
              disabled={subLoading}
              onClick={async () => {
                if (!localStorage.getItem('token')) { navigate('/login'); return }
                setSubLoading(true)
                try {
                  const res = await subscribeChannel(video.user_id)
                  setSubscribed(res.subscribed)
                  setSubCount(res.subscriber_count)
                } finally {
                  setSubLoading(false)
                }
              }}
            >
              {subscribed ? 'Subscribed' : 'Subscribe'}
            </button>
          )}
        </div>

        {video.description && (
          <div className="watch-description">
            {descExpanded || !isTrimmed ? longDesc : shortDesc}
            {isTrimmed && (
              <button
                style={{
                  background: 'none', border: 'none', color: 'var(--text)', fontWeight: 600,
                  cursor: 'pointer', padding: '4px 0 0', display: 'block', fontSize: '0.875rem'
                }}
                onClick={() => setDescExpanded((v) => !v)}
              >
                {descExpanded ? 'Show less' : '…more'}
              </button>
            )}
          </div>
        )}

        <CommentSection videoId={id} />
      </div>

      {/* ── Sidebar ───────────────────────────────────────── */}
      <aside className="watch-sidebar">
        <p className="sidebar-title">Up next</p>
        {related.length === 0 ? (
          <p style={{ color: 'var(--text-dim)', fontSize: '0.875rem' }}>No other videos yet.</p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            {related.map((v) => (
              <div
                key={v.id}
                className="sidebar-video"
                onClick={() => navigate(`/watch/${v.id}`)}
              >
                <div className="sidebar-thumb">
                  {v.thumbnail_path ? (
                    <img src={mediaUrl(v.thumbnail_path)} alt={v.title} loading="lazy" />
                  ) : (
                    <div style={{
                      width: '100%', height: '100%', display: 'flex', alignItems: 'center',
                      justifyContent: 'center', background: 'var(--surface)', color: 'var(--text-dim)'
                    }}>
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                        <polygon points="5 3 19 12 5 21 5 3" />
                      </svg>
                    </div>
                  )}
                </div>
                <div className="sidebar-meta">
                  <p className="sidebar-meta-title">{v.title}</p>
                  <p className="sidebar-meta-sub">{formatViews(v.views ?? 0)}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </aside>
    </div>
  )
}
