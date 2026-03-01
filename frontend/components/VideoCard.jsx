import { useNavigate, Link } from 'react-router-dom'
import { mediaUrl, formatViews, getInitial } from '../services/api.js'

export default function VideoCard({ video }) {
  const navigate = useNavigate()
  const thumbSrc = video.thumbnail_path ? mediaUrl(video.thumbnail_path) : null

  return (
    <article className="video-card" onClick={() => navigate(`/watch/${video.id}`)}>
      <div className="video-thumb">
        {thumbSrc ? (
          <img
            src={thumbSrc}
            alt={video.title}
            loading="lazy"
            onError={(e) => { e.target.style.display = 'none' }}
          />
        ) : (
          <div className="thumb-placeholder">
            <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
              <polygon points="5 3 19 12 5 21 5 3" />
            </svg>
            <span>No Preview</span>
          </div>
        )}
      </div>

      <div className="video-info">
        <div className="video-info-avatar">
          <div className="avatar" style={{ width: 34, height: 34, fontSize: '0.8rem' }}>
            {getInitial(video.username || video.user_id)}
          </div>
        </div>
        <div className="video-meta">
          <h3 className="video-title">{video.title}</h3>
          <p className="video-channel">
            <Link
              to={`/channel/${video.user_id}`}
              onClick={(e) => e.stopPropagation()}
              style={{ color: 'var(--text-muted)' }}
            >
              {video.username ?? 'Unknown channel'}
            </Link>
          </p>
          <p className="video-stats">{formatViews(video.views ?? 0)}</p>
        </div>
      </div>
    </article>
  )
}

export function VideoCardSkeleton() {
  return (
    <div>
      <div className="skeleton skeleton-thumb" />
      <div style={{ padding: '10px 4px 0', display: 'flex', gap: 10 }}>
        <div className="skeleton" style={{ width: 34, height: 34, borderRadius: '50%', flexShrink: 0 }} />
        <div style={{ flex: 1 }}>
          <div className="skeleton skeleton-line full" />
          <div className="skeleton skeleton-line medium" />
          <div className="skeleton skeleton-line short" />
        </div>
      </div>
    </div>
  )
}
