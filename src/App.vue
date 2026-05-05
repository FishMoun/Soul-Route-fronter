<script setup>
import { computed, nextTick, onMounted, ref } from 'vue'
import {
  Bot,
  CheckCircle2,
  Compass,
  Download,
  LogIn,
  LogOut,
  Loader2,
  MessageSquare,
  Plus,
  Save,
  Send,
  Settings,
  Trash2,
  UserRound,
  WifiOff,
} from 'lucide-vue-next'
import {
  checkHealth,
  clearSession,
  deleteConversation,
  getPreferences,
  getStoredUser,
  getConversation,
  login,
  listConversations,
  pdfDownloadUrl,
  register,
  savePreferences,
  sendReActMessageStream,
} from './services/soulrouteApi'

const welcomeMessage = createMessage({
  role: 'assistant',
  content:
    '我是 SoulRoute 旅行规划助手。你可以直接告诉我目的地、天数、预算、同行人和偏好，我会用本地知识库、搜索和工具能力为你规划路线。',
  meta: 'ReAct',
})

const quickPrompts = [
  '从上海出发去成都 4 天，预算 3500，想吃美食并且路线轻松。',
  '情侣去大理 5 天，想拍照、住得舒服一点，帮我规划。',
  '一家三口带 6 岁孩子去北京 3 天，不要太累。',
  '我想去上海玩三天，帮我生成旅行攻略的pdf',
]

const health = ref({ status: 'checking', text: '检查中' })
const conversations = ref([])
const chatId = ref(createChatId())
const messages = ref([welcomeMessage])
const message = ref('')
const currentUser = ref(getStoredUser())
const authMode = ref('login')
const authForm = ref({ username: '', password: '', displayName: '' })
const authError = ref('')
const isAuthLoading = ref(false)
const preferences = ref(createEmptyPreferences())
const preferenceStatus = ref('')
const isPreferenceOpen = ref(false)
const isSavingPreference = ref(false)
const isSending = ref(false)
const isLoadingHistory = ref(false)
const chatSurface = ref(null)
const lastSseDebug = ref('')
const showSseDebug = import.meta.env.DEV

const canSend = computed(() => message.value.trim().length > 0 && !isSending.value)
const activeConversation = computed(() =>
  conversations.value.find((item) => item.chatId === chatId.value),
)
const isLoggedIn = computed(() => Boolean(currentUser.value))
const authTitle = computed(() => authMode.value === 'login' ? '登录' : '注册')

function createChatId() {
  return `soulroute-${Date.now()}`
}

function createEmptyPreferences() {
  return {
    departureCity: '',
    budgetLevel: '',
    travelPace: '',
    companionType: '',
    interests: '',
    dietaryRestrictions: '',
    accommodationPreference: '',
    extraNotes: '',
  }
}

function formatTime(value) {
  if (!value) return ''
  return new Intl.DateTimeFormat('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(value))
}

function createMessage(item) {
  return {
    steps: [],
    streaming: false,
    statusText: '',
    ...item,
    download: item.role === 'assistant' ? extractPdfDownload(item.content) : null,
  }
}

function normalizeMessages(items) {
  if (!Array.isArray(items) || items.length === 0) {
    return [welcomeMessage]
  }
  return items.map((item) => createMessage({
    role: item.role,
    content: item.content,
    meta: item.meta || 'ReAct',
  }))
}

function normalizeAnswer(result) {
  if (!result) return ''
  if (typeof result === 'string') return result
  return result.answer || JSON.stringify(result, null, 2)
}

function extractPdfDownload(content) {
  if (!content) return null
  const match = content.match(/([^\\/\s]+\.pdf)/i)
  if (!match) return null
  const fileName = match[1].replace(/[，。；;,.]+$/, '')
  return {
    fileName,
    url: pdfDownloadUrl(fileName),
  }
}

function actionLabel(action) {
  const labels = {
    travelKnowledgeSearch: '检索本地旅行知识库',
    searchWeb: '搜索网页信息',
    scrapeWebPage: '读取网页内容',
    generatePDF: '生成 PDF 文件',
    writeFile: '写入文件',
    finish: '整理最终回答',
  }
  return labels[action] || action || '思考中'
}

function stepStatus(step) {
  if (step.action === 'finish') return '完成'
  if (step.observation) return '已观察'
  return '执行中'
}

function shortText(value, maxLength = 180) {
  if (!value) return ''
  return value.length > maxLength ? `${value.slice(0, maxLength)}...` : value
}

async function scrollToBottom() {
  await nextTick()
  if (chatSurface.value) {
    chatSurface.value.scrollTop = chatSurface.value.scrollHeight
  }
}

async function refreshHealth() {
  health.value = { status: 'checking', text: '检查中' }
  try {
    const result = await checkHealth()
    health.value = {
      status: result === 'ok' ? 'online' : 'warning',
      text: result === 'ok' ? '后端在线' : `后端响应：${result}`,
    }
  } catch {
    health.value = { status: 'offline', text: '后端未连接' }
  }
}

async function refreshConversations() {
  conversations.value = await listConversations()
}

async function submitAuth() {
  authError.value = ''
  isAuthLoading.value = true
  try {
    const action = authMode.value === 'login' ? login : register
    const session = await action(authForm.value)
    currentUser.value = session.user
    authForm.value = { username: '', password: '', displayName: '' }
    chatId.value = createChatId()
    messages.value = [welcomeMessage]
    await Promise.all([refreshConversations(), loadPreferences()])
  } catch (error) {
    authError.value = error.message || '认证失败'
  } finally {
    isAuthLoading.value = false
  }
}

async function logout() {
  clearSession()
  currentUser.value = null
  conversations.value = []
  preferences.value = createEmptyPreferences()
  preferenceStatus.value = ''
  newConversation()
  await refreshConversations()
}

async function loadPreferences() {
  if (!isLoggedIn.value) return
  try {
    const result = await getPreferences()
    preferences.value = { ...createEmptyPreferences(), ...result }
  } catch (error) {
    preferenceStatus.value = error.message || '偏好加载失败'
  }
}

async function submitPreferences() {
  if (!isLoggedIn.value) return
  isSavingPreference.value = true
  preferenceStatus.value = ''
  try {
    const result = await savePreferences(preferences.value)
    preferences.value = { ...createEmptyPreferences(), ...result }
    preferenceStatus.value = '已保存'
  } catch (error) {
    preferenceStatus.value = error.message || '保存失败'
  } finally {
    isSavingPreference.value = false
  }
}

async function loadConversation(id) {
  if (!id || id === chatId.value) return
  isLoadingHistory.value = true
  try {
    const detail = await getConversation(id)
    chatId.value = detail.chatId
    messages.value = normalizeMessages(detail.messages)
    await scrollToBottom()
  } finally {
    isLoadingHistory.value = false
  }
}

function newConversation() {
  chatId.value = createChatId()
  message.value = ''
  messages.value = [welcomeMessage]
  scrollToBottom()
}

async function removeConversation(id) {
  await deleteConversation(id)
  if (id === chatId.value) {
    newConversation()
  }
  await refreshConversations()
}

function applyQuickPrompt(prompt) {
  message.value = prompt
}

async function submitMessage() {
  const content = message.value.trim()
  if (!content || isSending.value) return

  messages.value.push(createMessage({ role: 'user', content, meta: '你' }))
  const assistantMessage = createMessage({
    role: 'assistant',
    content: '',
    meta: 'ReAct · 实时运行',
    streaming: true,
    statusText: '智能体开始思考',
  })
  messages.value.push(assistantMessage)

  message.value = ''
  isSending.value = true
  await scrollToBottom()

  try {
    await sendReActMessageStream({
      message: content,
      chatId: chatId.value,
      onEvent: async ({ type, data }) => {
        if (import.meta.env.DEV) {
          console.debug('[SSE][UI]', type, data)
          lastSseDebug.value = `${type} · ${new Date().toLocaleTimeString('zh-CN')}`
        }
        if (type === 'status') {
          assistantMessage.statusText = data.message || '智能体正在思考'
        }
        if (type === 'step') {
          assistantMessage.steps.push(data)
          assistantMessage.statusText = `${actionLabel(data.action)} · 第 ${data.step} 步`
        }
        if (type === 'final') {
          assistantMessage.streaming = false
          assistantMessage.meta = data?.steps?.length ? `ReAct · ${data.steps.length} 步` : 'ReAct'
          assistantMessage.content = normalizeAnswer(data)
          assistantMessage.download = extractPdfDownload(assistantMessage.content)
          await refreshConversations()
        }
        if (type === 'error') {
          assistantMessage.streaming = false
          assistantMessage.error = true
          assistantMessage.meta = '错误'
          assistantMessage.content = data.message || '实时输出失败'
        }
        await scrollToBottom()
      },
    })
  } catch (error) {
    assistantMessage.streaming = false
    assistantMessage.error = true
    assistantMessage.meta = '错误'
    assistantMessage.content = `请求失败：${error.message}`
  } finally {
    isSending.value = false
    await scrollToBottom()
  }
}

onMounted(async () => {
  await Promise.all([refreshHealth(), refreshConversations(), loadPreferences()])
})
</script>

<template>
  <main class="app-shell">
    <aside class="sidebar">
      <section class="brand">
        <div class="brand-mark">
          <Compass :size="26" />
        </div>
        <div>
          <p class="eyebrow">SoulRoute</p>
          <h1>旅行智能体</h1>
        </div>
      </section>

      <section class="status-line" :class="health.status">
        <CheckCircle2 v-if="health.status === 'online'" :size="18" />
        <Loader2 v-else-if="health.status === 'checking'" :size="18" class="spin" />
        <WifiOff v-else :size="18" />
        <span>{{ health.text }}</span>
        <button type="button" @click="refreshHealth">刷新</button>
      </section>

      <section class="account-panel">
        <form v-if="!isLoggedIn" class="auth-form" @submit.prevent="submitAuth">
          <div class="auth-tabs">
            <button type="button" :class="{ active: authMode === 'login' }" @click="authMode = 'login'">登录</button>
            <button type="button" :class="{ active: authMode === 'register' }" @click="authMode = 'register'">注册</button>
          </div>
          <input v-model="authForm.username" autocomplete="username" placeholder="用户名" />
          <input v-model="authForm.password" autocomplete="current-password" placeholder="密码" type="password" />
          <input
            v-if="authMode === 'register'"
            v-model="authForm.displayName"
            placeholder="昵称"
          />
          <button type="submit" class="primary-mini" :disabled="isAuthLoading">
            <Loader2 v-if="isAuthLoading" :size="16" class="spin" />
            <LogIn v-else :size="16" />
            <span>{{ authTitle }}</span>
          </button>
          <p v-if="authError" class="form-error">{{ authError }}</p>
        </form>

        <div v-else class="user-card">
          <div>
            <span>当前用户</span>
            <strong>{{ currentUser.displayName || currentUser.username }}</strong>
          </div>
          <button type="button" class="icon-button" title="旅行偏好" @click="isPreferenceOpen = !isPreferenceOpen">
            <Settings :size="17" />
          </button>
          <button type="button" class="icon-button" title="退出登录" @click="logout">
            <LogOut :size="17" />
          </button>
        </div>
      </section>

      <section v-if="isLoggedIn && isPreferenceOpen" class="preference-panel">
        <div class="section-title">
          <Settings :size="17" />
          <span>旅行偏好</span>
        </div>
        <input v-model="preferences.departureCity" placeholder="常用出发地" />
        <input v-model="preferences.budgetLevel" placeholder="预算偏好，例如 经济 / 舒适 / 高端" />
        <input v-model="preferences.travelPace" placeholder="行程节奏，例如 轻松 / 紧凑" />
        <input v-model="preferences.companionType" placeholder="同行类型，例如 情侣 / 亲子 / 独行" />
        <textarea v-model="preferences.interests" rows="2" placeholder="兴趣偏好，例如 美食、历史、人文、拍照" />
        <textarea v-model="preferences.dietaryRestrictions" rows="2" placeholder="饮食限制" />
        <input v-model="preferences.accommodationPreference" placeholder="住宿偏好" />
        <textarea v-model="preferences.extraNotes" rows="2" placeholder="其他备注" />
        <button type="button" class="primary-mini" :disabled="isSavingPreference" @click="submitPreferences">
          <Loader2 v-if="isSavingPreference" :size="16" class="spin" />
          <Save v-else :size="16" />
          <span>保存偏好</span>
        </button>
        <p v-if="preferenceStatus" class="form-hint">{{ preferenceStatus }}</p>
      </section>

      <section class="history-header">
        <div class="section-title">
          <MessageSquare :size="18" />
          <span>历史会话</span>
        </div>
        <button type="button" class="icon-button" title="新建会话" @click="newConversation">
          <Plus :size="18" />
        </button>
      </section>

      <section class="history-list">
        <button
          v-for="item in conversations"
          :key="item.chatId"
          type="button"
          class="history-item"
          :class="{ active: item.chatId === chatId }"
          @click="loadConversation(item.chatId)"
        >
          <span class="history-title">{{ item.title }}</span>
          <span class="history-meta">{{ formatTime(item.updatedAt) }} · {{ item.messageCount }} 条</span>
          <Trash2
            :size="16"
            class="delete-icon"
            @click.stop="removeConversation(item.chatId)"
          />
        </button>
        <p v-if="conversations.length === 0" class="empty-history">暂无历史会话</p>
      </section>
    </aside>

    <section class="workspace">
      <header class="topbar">
        <div>
          <p class="eyebrow">ReAct Agent</p>
          <h2>{{ activeConversation?.title || '新的旅行会话' }}</h2>
        </div>
        <span v-if="showSseDebug" class="chat-id">SSE: {{ lastSseDebug || 'none' }}</span>
        <span class="chat-id">{{ chatId }}</span>
      </header>

      <section class="suggestions">
        <button
          v-for="prompt in quickPrompts"
          :key="prompt"
          type="button"
          @click="applyQuickPrompt(prompt)"
        >
          {{ prompt }}
        </button>
      </section>

      <section ref="chatSurface" class="chat-surface" aria-live="polite">
        <div v-if="isLoadingHistory" class="loading-line">
          <Loader2 :size="18" class="spin" />
          <span>正在加载会话</span>
        </div>

        <article
          v-for="(item, index) in messages"
          :key="`${item.role}-${index}`"
          class="message"
          :class="[item.role, { error: item.error }]"
        >
          <div class="avatar">
            <Bot v-if="item.role === 'assistant'" :size="19" />
            <UserRound v-else :size="19" />
          </div>
          <div class="bubble">
            <div class="message-meta">{{ item.meta }}</div>

            <div v-if="item.streaming || item.steps.length" class="agent-progress">
              <div class="agent-status">
                <Loader2 v-if="item.streaming" :size="16" class="spin" />
                <CheckCircle2 v-else :size="16" />
                <span>{{ item.statusText || '智能体执行完成' }}</span>
              </div>

              <ol class="step-list">
                <li v-for="step in item.steps" :key="step.step" class="step-item">
                  <div class="step-line">
                    <span class="step-index">{{ step.step }}</span>
                    <strong>{{ actionLabel(step.action) }}</strong>
                    <span>{{ stepStatus(step) }}</span>
                  </div>
                  <p v-if="step.thought">{{ step.thought }}</p>
                  <p v-if="step.observation" class="observation">
                    {{ shortText(step.observation) }}
                  </p>
                </li>
              </ol>
            </div>

            <p v-if="item.content">{{ item.content }}</p>
            <a
              v-if="item.download"
              class="download-link"
              :href="item.download.url"
              :download="item.download.fileName"
            >
              <Download :size="18" />
              <span>下载 PDF</span>
              <strong>{{ item.download.fileName }}</strong>
            </a>
          </div>
        </article>
      </section>

      <form class="composer" @submit.prevent="submitMessage">
        <textarea
          v-model="message"
          rows="3"
          placeholder="输入你的旅行需求，例如：从杭州出发去西安 4 天，喜欢历史和美食，预算 3000。"
          @keydown.enter.exact.prevent="submitMessage"
        />
        <button type="submit" :disabled="!canSend">
          <Loader2 v-if="isSending" :size="20" class="spin" />
          <Send v-else :size="20" />
          <span>{{ isSending ? '思考中' : '发送' }}</span>
        </button>
      </form>
    </section>
  </main>
</template>
