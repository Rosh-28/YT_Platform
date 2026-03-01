import { useState, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { uploadVideo } from '../services/api.js'

const ACCEPTED = 'video/mp4,video/webm,video/ogg,video/quicktime'

export default function Upload() {
  const navigate = useNavigate()
  const fileInputRef = useRef(null)

  const [file, setFile] = useState(null)
  const [dragOver, setDragOver] = useState(false)
  const [form, setForm] = useState({ title: '', description: '' })
  const [errors, setErrors] = useState({})
  const [progress, setProgress] = useState(0)
  const [uploading, setUploading] = useState(false)
  const [done, setDone] = useState(false)
  const [serverError, setServerError] = useState('')

  function pickFile(f) {
    if (!f) return
    if (!f.type.startsWith('video/')) {
      setErrors((p) => ({ ...p, file: 'Please select a video file.' }))
      return
    }
    setFile(f)
    setErrors((p) => ({ ...p, file: '' }))
    if (!form.title) {
      const name = f.name.replace(/\.[^/.]+$/, '').replace(/[-_]/g, ' ')
      setForm((p) => ({ ...p, title: name }))
    }
  }

  function handleDrop(e) {
    e.preventDefault()
    setDragOver(false)
    const f = e.dataTransfer.files[0]
    pickFile(f)
  }

  function validate() {
    const e = {}
    if (!file) e.file = 'Please select a video file.'
    if (!form.title.trim()) e.title = 'Title is required.'
    return e
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setServerError('')
    const e2 = validate()
    if (Object.keys(e2).length) { setErrors(e2); return }

    const fd = new FormData()
    fd.append('file', file)
    fd.append('title', form.title.trim())
    fd.append('description', form.description.trim())

    setUploading(true)
    setProgress(0)
    try {
      await uploadVideo(fd, setProgress)
      setDone(true)
      setTimeout(() => navigate('/'), 2000)
    } catch (err) {
      setServerError(err.message)
    } finally {
      setUploading(false)
    }
  }

  return (
    <div className="upload-page">
      <div className="upload-header">
        <h1>Upload a video</h1>
        <p>Share your video with the world</p>
      </div>

      <div className="upload-card">
        {done ? (
          <div className="empty-state" style={{ padding: '40px 0' }}>
            <span style={{ fontSize: '3rem' }}>✅</span>
            <p className="empty-state-text">Video uploaded!</p>
            <p className="empty-state-sub" style={{ color: 'var(--text-dim)' }}>Redirecting to home…</p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} noValidate>
            {/* Drop zone */}
            {!file ? (
              <div
                className={`drop-zone${dragOver ? ' drag-over' : ''}`}
                onClick={() => fileInputRef.current?.click()}
                onDragOver={(e) => { e.preventDefault(); setDragOver(true) }}
                onDragLeave={() => setDragOver(false)}
                onDrop={handleDrop}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => e.key === 'Enter' && fileInputRef.current?.click()}
              >
                <span className="drop-icon">🎬</span>
                <p className="drop-text">Drag & drop your video here</p>
                <p className="drop-hint">or click to browse · MP4, WebM, MOV supported</p>
              </div>
            ) : (
              <div className="file-selected">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <polygon points="23 7 16 12 23 17 23 7" />
                  <rect x="1" y="5" width="15" height="14" rx="2" ry="2" />
                </svg>
                <span className="file-name">{file.name}</span>
                <span style={{ color: 'var(--text-dim)', fontSize: '0.75rem', whiteSpace: 'nowrap' }}>
                  {(file.size / 1024 / 1024).toFixed(1)} MB
                </span>
                <button
                  type="button"
                  className="btn-icon"
                  style={{ padding: 4 }}
                  onClick={() => { setFile(null); setProgress(0) }}
                  title="Remove file"
                >
                  ✕
                </button>
              </div>
            )}
            <input
              ref={fileInputRef}
              type="file"
              accept={ACCEPTED}
              style={{ display: 'none' }}
              onChange={(e) => pickFile(e.target.files[0])}
            />
            {errors.file && <p className="form-error" style={{ marginBottom: 12 }}>{errors.file}</p>}

            {/* Title */}
            <div className="form-group">
              <label className="form-label" htmlFor="vid-title">Title <span style={{ color: '#f55' }}>*</span></label>
              <input
                id="vid-title"
                className="form-input"
                type="text"
                placeholder="Give your video a title"
                value={form.title}
                onChange={(e) => {
                  setForm((p) => ({ ...p, title: e.target.value }))
                  setErrors((p) => ({ ...p, title: '' }))
                }}
                maxLength={150}
              />
              {errors.title && <p className="form-error">{errors.title}</p>}
            </div>

            {/* Description */}
            <div className="form-group">
              <label className="form-label" htmlFor="vid-desc">Description</label>
              <textarea
                id="vid-desc"
                className="form-input"
                style={{ resize: 'vertical', minHeight: 90 }}
                placeholder="Tell viewers about your video…"
                value={form.description}
                onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
                rows={3}
                maxLength={2000}
              />
            </div>

            {serverError && <div className="alert alert-error">{serverError}</div>}

            {/* Progress */}
            {uploading && (
              <div className="upload-progress">
                <div className="upload-progress-bar" style={{ width: `${progress}%` }} />
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 20, gap: 10 }}>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => navigate('/')}
                disabled={uploading}
              >
                Cancel
              </button>
              <button type="submit" className="btn btn-primary" disabled={uploading}>
                {uploading ? (
                  <>
                    <span className="spinner" />
                    Uploading {progress}%
                  </>
                ) : (
                  'Publish video'
                )}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}
