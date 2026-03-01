const BASE_URL = 'http://localhost:8000'

function token() {
  return localStorage.getItem('token')
}

function authHeaders() {
  return { Authorization: `Bearer ${token()}` }
}

async function handle(res) {
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    const msg = data.detail || data.message || `HTTP ${res.status}`
    throw new Error(Array.isArray(msg) ? msg.map(e => e.msg).join(', ') : msg)
  }
  return data
}

// ── Auth ─────────────────────────────────────────────────
export async function register({ username, email, password }) {
  const res = await fetch(`${BASE_URL}/users/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, email, password }),
  })
  return handle(res)
}

export async function login(username, password) {
  const form = new FormData()
  form.append('username', username)
  form.append('password', password)
  const res = await fetch(`${BASE_URL}/users/login`, { method: 'POST', body: form })
  return handle(res)
}

// ── Videos ───────────────────────────────────────────────
export async function getVideos() {
  const res = await fetch(`${BASE_URL}/videos/`, {
    headers: token() ? authHeaders() : {},
  })
  return handle(res)
}

export async function getVideo(id) {
  const res = await fetch(`${BASE_URL}/videos/${id}`, {
    headers: token() ? authHeaders() : {},
  })
  return handle(res)
}

export async function likeVideo(id) {
  const res = await fetch(`${BASE_URL}/videos/${id}/like`, {
    method: 'POST',
    headers: authHeaders(),
  })
  return handle(res)
}

export async function getResolutions(id) {
  const res = await fetch(`${BASE_URL}/videos/${id}/resolutions`, {
    headers: token() ? authHeaders() : {},
  })
  return handle(res)
}

export async function uploadVideo(formData, onProgress) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('POST', `${BASE_URL}/videos/upload`)
    xhr.setRequestHeader('Authorization', `Bearer ${token()}`)

    if (onProgress) {
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable) onProgress(Math.round((e.loaded / e.total) * 100))
      }
    }

    xhr.onload = () => {
      try {
        const data = JSON.parse(xhr.responseText)
        if (xhr.status >= 200 && xhr.status < 300) resolve(data)
        else reject(new Error(data.detail || `HTTP ${xhr.status}`))
      } catch {
        reject(new Error('Invalid server response'))
      }
    }

    xhr.onerror = () => reject(new Error('Network error'))
    xhr.send(formData)
  })
}

// ── Comments ─────────────────────────────────────────────
export async function getComments(videoId) {
  const res = await fetch(`${BASE_URL}/comments/${videoId}`)
  return handle(res)
}

export async function addComment(videoId, content, parentId = null) {
  const res = await fetch(`${BASE_URL}/comments/${videoId}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...authHeaders(),
    },
    body: JSON.stringify({ content, parent_id: parentId }),
  })
  return handle(res)
}

export async function deleteComment(commentId) {
  const res = await fetch(`${BASE_URL}/comments/${commentId}`, {
    method: 'DELETE',
    headers: authHeaders(),
  })
  return handle(res)
}

export async function likeComment(commentId) {
  const res = await fetch(`${BASE_URL}/comments/${commentId}/like`, {
    method: 'POST',
    headers: authHeaders(),
  })
  return handle(res)
}

export async function dislikeComment(commentId) {
  const res = await fetch(`${BASE_URL}/comments/${commentId}/dislike`, {
    method: 'POST',
    headers: authHeaders(),
  })
  return handle(res)
}

// Decode JWT sub (user MongoDB _id) from stored token
export function getCurrentUserId() {
  const t = token()
  if (!t) return null
  try {
    const payload = JSON.parse(atob(t.split('.')[1]))
    return payload.sub ?? null
  } catch {
    return null
  }
}

// ── Subscriptions ─────────────────────────────────────────
export async function getChannelInfo(userId) {
  const res = await fetch(`${BASE_URL}/users/${userId}/channel`, {
    headers: token() ? authHeaders() : {},
  })
  return handle(res)
}

export async function getChannelVideos(userId) {
  const res = await fetch(`${BASE_URL}/users/${userId}/videos`, {
    headers: token() ? authHeaders() : {},
  })
  return handle(res)
}

export async function subscribeChannel(userId) {
  const res = await fetch(`${BASE_URL}/users/${userId}/subscribe`, {
    method: 'POST',
    headers: authHeaders(),
  })
  return handle(res)
}

export async function updateProfile(data) {
  const res = await fetch(`${BASE_URL}/users/me/profile`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', ...authHeaders() },
    body: JSON.stringify(data),
  })
  return handle(res)
}

export async function deleteVideo(id) {
  const res = await fetch(`${BASE_URL}/videos/${id}`, {
    method: 'DELETE',
    headers: authHeaders(),
  })
  return handle(res)
}

// ── Watch history ─────────────────────────────────────────
export async function getHistory() {
  const res = await fetch(`${BASE_URL}/users/me/history`, {
    headers: authHeaders(),
  })
  return handle(res)
}

export async function clearHistory() {
  const res = await fetch(`${BASE_URL}/users/me/history`, {
    method: 'DELETE',
    headers: authHeaders(),
  })
  return handle(res)
}

export async function removeHistoryItem(videoId) {
  const res = await fetch(`${BASE_URL}/users/me/history/${videoId}`, {
    method: 'DELETE',
    headers: authHeaders(),
  })
  return handle(res)
}

// ── Helpers ──────────────────────────────────────────────
export function mediaUrl(path) {
  if (!path) return null
  return `${BASE_URL}/${path.replace(/^\/?/, '')}`
}

export function formatViews(n) {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M views`
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K views`
  return `${n} view${n === 1 ? '' : 's'}`
}

export function getInitial(str) {
  return str ? str[0].toUpperCase() : '?'
}
