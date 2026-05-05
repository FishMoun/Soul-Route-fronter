const API_BASE = import.meta.env.VITE_API_BASE || '/api'
const DEBUG_SSE = import.meta.env.DEV
const TOKEN_KEY = 'soulroute-token'
const USER_KEY = 'soulroute-user'

function debugSseLog(...args) {
  if (!DEBUG_SSE) return
  console.debug('[SSE]', ...args)
}

async function request(path, options = {}) {
  const token = getToken()
  const response = await fetch(`${API_BASE}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
    ...options,
  })

  if (response.status === 204) {
    return null
  }

  const contentType = response.headers.get('content-type') || ''
  const data = contentType.includes('application/json')
    ? await response.json()
    : await response.text()

  if (!response.ok) {
    const message = typeof data === 'string' ? data : data.message || JSON.stringify(data)
    throw new Error(message || `请求失败：${response.status}`)
  }

  return data
}

export function getToken() {
  return localStorage.getItem(TOKEN_KEY)
}

export function getStoredUser() {
  const raw = localStorage.getItem(USER_KEY)
  if (!raw) return null
  try {
    return JSON.parse(raw)
  } catch {
    return null
  }
}

export function setSession(session) {
  localStorage.setItem(TOKEN_KEY, session.token)
  localStorage.setItem(USER_KEY, JSON.stringify(session.user))
}

export function clearSession() {
  localStorage.removeItem(TOKEN_KEY)
  localStorage.removeItem(USER_KEY)
}

export async function login({ username, password }) {
  const session = await request('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ username, password }),
  })
  setSession(session)
  return session
}

export async function register({ username, password, displayName }) {
  const session = await request('/auth/register', {
    method: 'POST',
    body: JSON.stringify({ username, password, displayName }),
  })
  setSession(session)
  return session
}

export async function checkHealth() {
  return request('/health', { method: 'GET' })
}

export async function sendReActMessage({ message, chatId }) {
  return request('/travel/react', {
    method: 'POST',
    body: JSON.stringify({ message, chatId }),
  })
}

export async function sendReActMessageStream({ message, chatId, onEvent }) {
  const token = getToken()
  const response = await fetch(`${API_BASE}/travel/react/stream`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'text/event-stream',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ message, chatId }),
  })

  if (!response.ok || !response.body) {
    const text = await response.text()
    throw new Error(text || `请求失败：${response.status}`)
  }

  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''

  while (true) {
    const { value, done } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })
    debugSseLog('chunk', buffer)
    const chunks = buffer.split(/\r?\n\r?\n/)
    buffer = chunks.pop() || ''
    for (const chunk of chunks) {
      const event = parseSseChunk(chunk)
      if (event && onEvent) {
        debugSseLog('event', event)
        onEvent(event)
      }
    }
  }

  if (buffer.trim()) {
    const event = parseSseChunk(buffer)
    if (event && onEvent) {
      debugSseLog('event', event)
      onEvent(event)
    }
  }
}

function parseSseChunk(chunk) {
  let type = 'message'
  const dataLines = []
  for (const line of chunk.split(/\r?\n/)) {
    if (line.startsWith('event:')) {
      type = line.slice(6).trim()
    } else if (line.startsWith('data:')) {
      dataLines.push(line.slice(5).trimStart())
    }
  }
  if (dataLines.length === 0) return null
  const dataText = dataLines.join('\n')
  try {
    return { type, data: JSON.parse(dataText) }
  } catch {
    return { type, data: dataText }
  }
}

export async function listConversations() {
  return request('/travel/conversations', { method: 'GET' })
}

export async function getConversation(chatId) {
  return request(`/travel/conversations/${encodeURIComponent(chatId)}`, { method: 'GET' })
}

export async function deleteConversation(chatId) {
  return request(`/travel/conversations/${encodeURIComponent(chatId)}`, { method: 'DELETE' })
}

export function pdfDownloadUrl(fileName) {
  return `${API_BASE}/travel/files/pdf/${encodeURIComponent(fileName)}`
}

export async function getPreferences() {
  return request('/users/me/preferences', { method: 'GET' })
}

export async function savePreferences(preferences) {
  return request('/users/me/preferences', {
    method: 'PUT',
    body: JSON.stringify(preferences),
  })
}

export async function listSkills() {
  return request('/travel/skills', { method: 'GET' })
}

export async function evolveSkill(payload) {
  return request('/travel/skills/evolve', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}
