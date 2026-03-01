import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { getHistory, clearHistory, removeHistoryItem, mediaUrl, formatViews, getInitial } from '../services/api.js'

export default function History() {
  const navigate = useNavigate()
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [clearing, setClearing] = useState(false)

  useEffect(() => {
    if (!localStorage.getItem('token')) {
      navigate('/login')
      return
    }
    getHistory()
      .then(setItems)
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false))
  }, [navigate])

  async function handleClearAll() {
    if (!window.confirm('Clear all watch history?')) return
    setClearing(true)
    try {
      await clearHistory()
      setItems([])
    } catch (err) {
      setError(err.message)
    } finally {
      setClearing(false)
    }
  }

  async function handleRemove(videoId) {
    await removeHistoryItem(videoId).catch(() => {})
    setItems((prev) => prev.filter((i) => i.video_id !== videoId))
  }

  return (
    <main className="history-page">
      <div className="history-header">
        <h1 className="section-title">Watch History</h1>
        {items.length > 0 && (
          <button
            className="btn btn-ghost btn-sm"
            disabled={clearing}
            onClick={handleClearAll}
          >
            {clearing ? 'Clearing…' : 'Clear all'}
          </button>
        )}
      </div>

      {error && (
        <div className="alert alert-error">Failed to load history — {error}</div>
      )}

      {loading ? (
        <div className="history-list">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="history-item history-item--skeleton">
              <div className="skeleton history-item-thumb" />
              <div className="history-item-info" style={{ flex: 1 }}>
                <div className="skeleton skeleton-line full" />
                <div className="skeleton skeleton-line medium" style={{ marginTop: 6 }} />
              </div>
            </div>
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="empty-state">
          <span className="empty-state-icon">🕓</span>
          <p className="empty-state-text">No watch history yet</p>
          <p className="empty-state-sub">Videos you watch while signed in will appear here.</p>
        </div>
      ) : (
        <div className="history-list">
          {items.map((item) => {
            const thumbSrc = item.thumbnail_path ? mediaUrl(item.thumbnail_path) : null
            return (
              <div key={item.video_id} className="history-item">
                {/* Thumbnail */}
                <div
                  className="history-item-thumb"
                  onClick={() => navigate(`/watch/${item.video_id}`)}
                >
                  {thumbSrc ? (
                    <img
                      src={thumbSrc}
                      alt={item.title}
                      loading="lazy"
                      onError={(e) => { e.target.style.display = 'none' }}
                    />
                  ) : (
                    <div className="history-item-thumb-placeholder">
                      <svg width="22" height="22" viewBox="0 0 24 24" fill="none"
                        stroke="currentColor" strokeWidth="1.5">
                        <polygon points="5 3 19 12 5 21 5 3" />
                      </svg>
                    </div>
                  )}
                </div>

                {/* Info */}
                <div
                  className="history-item-info"
                  onClick={() => navigate(`/watch/${item.video_id}`)}
                >
                  <p className="history-item-title">{item.title}</p>
                  <p className="history-item-meta">
                    {item.username ?? 'Unknown'} · {formatViews(item.views ?? 0)}
                  </p>
                </div>

                {/* Remove button */}
                <button
                  className="btn-icon history-item-remove"
                  title="Remove from history"
                  onClick={(e) => { e.stopPropagation(); handleRemove(item.video_id) }}
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none"
                    stroke="currentColor" strokeWidth="2.2">
                    <line x1="18" y1="6" x2="6" y2="18" />
                    <line x1="6" y1="6" x2="18" y2="18" />
                  </svg>
                </button>
              </div>
            )
          })}
        </div>
      )}
    </main>
  )
}
