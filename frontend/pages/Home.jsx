import { useState, useEffect } from 'react'
import { useSearchParams, Link } from 'react-router-dom'
import VideoCard, { VideoCardSkeleton } from '../components/VideoCard.jsx'
import { getVideos } from '../services/api.js'

export default function Home() {
  const [videos, setVideos] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [searchParams] = useSearchParams()
  const query = searchParams.get('q') ?? ''

  useEffect(() => {
    setLoading(true)
    getVideos()
      .then(setVideos)
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false))
  }, [])

  const displayed = query
    ? videos.filter((v) =>
        v.title.toLowerCase().includes(query.toLowerCase()) ||
        (v.description ?? '').toLowerCase().includes(query.toLowerCase())
      )
    : videos

  return (
    <main className="home">
      <div className="home-header">
        {query ? (
          <h1 className="section-title">
            Results for &ldquo;{query}&rdquo; · {displayed.length} found
          </h1>
        ) : (
          <h1 className="section-title">All Videos</h1>
        )}
        {!loading && !error && displayed.length > 0 && !query && (
          <span style={{ fontSize: '0.8125rem', color: 'var(--text-dim)' }}>
            {videos.length} video{videos.length !== 1 ? 's' : ''}
          </span>
        )}
      </div>

      {error && (
        <div className="alert alert-error">
          Could not load videos — make sure the backend is running. ({error})
        </div>
      )}

      {loading ? (
        <div className="video-grid">
          {Array.from({ length: 8 }).map((_, i) => (
            <VideoCardSkeleton key={i} />
          ))}
        </div>
      ) : displayed.length === 0 ? (
        <div className="empty-state">
          <span className="empty-state-icon">📭</span>
          <p className="empty-state-text">
            {query ? `No videos match "${query}"` : 'No videos yet'}
          </p>
          <p className="empty-state-sub">
            {query ? (
              <Link to="/" style={{ color: 'var(--accent)' }}>Clear search</Link>
            ) : (
              <>Be the first — <Link to="/upload" style={{ color: 'var(--accent)' }}>upload a video</Link></>
            )}
          </p>
        </div>
      ) : (
        <div className="video-grid">
          {displayed.map((v) => (
            <VideoCard key={v.id} video={v} />
          ))}
        </div>
      )}
    </main>
  )
}
