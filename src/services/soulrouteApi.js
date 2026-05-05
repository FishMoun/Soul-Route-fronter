const API_BASE = import.meta.env.VITE_API_BASE || '/api'

const modeEndpoints = {
  chat: '/travel/chat',
  report: '/travel/chat-with-report',
  rag: '/travel/chat-with-rag',
  tools: '/travel/chat-with-tools',
  mcp: '/travel/chat-with-mcp',
}

async function request(path, options = {}) {
  const response = await fetch(`${API_BASE}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...options.headers,
    },
    ...options,
  })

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

export async function checkHealth() {
  return request('/health', { method: 'GET' })
}

export async function sendTravelMessage({ mode, message, chatId }) {
  const endpoint = modeEndpoints[mode] || modeEndpoints.chat
  return request(endpoint, {
    method: 'POST',
    body: JSON.stringify({ message, chatId }),
  })
}
