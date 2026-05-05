<script setup>
import { computed, onMounted, ref } from 'vue'
import {
  Bot,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  Compass,
  FileText,
  Globe2,
  Loader2,
  Map,
  MessageCircle,
  Route,
  Send,
  Sparkles,
  TerminalSquare,
  WifiOff,
  Wrench,
} from 'lucide-vue-next'
import { checkHealth, sendTravelMessage } from './services/soulrouteApi'

const modes = [
  {
    id: 'chat',
    label: '普通规划',
    icon: MessageCircle,
    endpoint: '/travel/chat',
    description: '围绕目的地、天数、预算和偏好生成常规旅行建议。',
  },
  {
    id: 'report',
    label: '攻略报告',
    icon: FileText,
    endpoint: '/travel/chat-with-report',
    description: '返回标题和建议列表，适合沉淀成完整攻略。',
  },
  {
    id: 'rag',
    label: '知识库增强',
    icon: Globe2,
    endpoint: '/travel/chat-with-rag',
    description: '结合旅行知识库补充景点、季节和避坑信息。',
  },
  {
    id: 'tools',
    label: '工具调用',
    icon: Wrench,
    endpoint: '/travel/chat-with-tools',
    description: '可调用搜索、网页抓取、文件和 PDF 等后端工具。',
  },
  {
    id: 'mcp',
    label: 'MCP 扩展',
    icon: TerminalSquare,
    endpoint: '/travel/chat-with-mcp',
    description: '接入 MCP 工具能力，适合更复杂的外部信息查询。',
  },
]

const quickPrompts = [
  '我从上海出发，想去成都玩 4 天，预算 3500 元，喜欢美食和轻松路线。',
  '帮我规划一次情侣去大理的 5 天路线，想拍照、住得舒服一些。',
  '一家三口带 6 岁小孩去北京 3 天，帮我安排不要太累的行程。',
  '我要去深圳出差两天，晚上有空，推荐高效的短途体验。',
]

const activeMode = ref('chat')
const message = ref('')
const chatId = ref(`soulroute-${Date.now()}`)
const health = ref({ status: 'checking', text: '检查中' })
const isSending = ref(false)
const messages = ref([
  {
    role: 'assistant',
    content:
      '我是 SoulRoute 灵旅助手。告诉我出发地、目的地、旅行天数、预算、同行人员和偏好，我会帮你整理路线、交通、住宿、美食和避坑建议。',
    meta: '系统引导',
  },
])

const selectedMode = computed(() => modes.find((mode) => mode.id === activeMode.value))
const canSend = computed(() => message.value.trim().length > 0 && !isSending.value)

function normalizeResponse(data) {
  if (typeof data === 'string') {
    return data
  }

  if (data && Array.isArray(data.suggestions)) {
    const items = data.suggestions.map((item) => `- ${item}`).join('\n')
    return `${data.title || '旅行攻略'}\n\n${items}`
  }

  return JSON.stringify(data, null, 2)
}

async function refreshHealth() {
  health.value = { status: 'checking', text: '检查中' }
  try {
    const result = await checkHealth()
    health.value = {
      status: result === 'ok' ? 'online' : 'warning',
      text: result === 'ok' ? '后端在线' : `后端响应：${result}`,
    }
  } catch (error) {
    health.value = { status: 'offline', text: '后端未连接' }
  }
}

async function submitMessage() {
  const content = message.value.trim()
  if (!content || isSending.value) return

  messages.value.push({
    role: 'user',
    content,
    meta: selectedMode.value.label,
  })
  message.value = ''
  isSending.value = true

  try {
    const data = await sendTravelMessage({
      mode: activeMode.value,
      message: content,
      chatId: chatId.value,
    })
    messages.value.push({
      role: 'assistant',
      content: normalizeResponse(data),
      meta: selectedMode.value.endpoint,
    })
  } catch (error) {
    messages.value.push({
      role: 'assistant',
      content:
        '请求没有成功。当前后端已实现 TravelApp 能力，但仓库里暂时只暴露了 /api/health 控制器；需要补齐 travel controller 后，这里的对话接口就能接通。',
      meta: error.message,
      error: true,
    })
  } finally {
    isSending.value = false
  }
}

function applyQuickPrompt(prompt) {
  message.value = prompt
}

function newConversation() {
  chatId.value = `soulroute-${Date.now()}`
  messages.value = [
    {
      role: 'assistant',
      content: '新的旅行会话已创建。你可以切换规划模式，然后告诉我这次出行的关键信息。',
      meta: '新会话',
    },
  ]
}

onMounted(refreshHealth)
</script>

<template>
  <main class="app-shell">
    <aside class="sidebar">
      <section class="brand">
        <div class="brand-mark">
          <Compass :size="28" />
        </div>
        <div>
          <p class="eyebrow">AI Travel Planner</p>
          <h1>SoulRoute</h1>
        </div>
      </section>

      <section class="status-line" :class="health.status">
        <CheckCircle2 v-if="health.status === 'online'" :size="18" />
        <Loader2 v-else-if="health.status === 'checking'" :size="18" class="spin" />
        <WifiOff v-else :size="18" />
        <span>{{ health.text }}</span>
        <button type="button" @click="refreshHealth">刷新</button>
      </section>

      <section class="mode-panel">
        <div class="section-title">
          <Route :size="18" />
          <span>规划模式</span>
        </div>
        <button
          v-for="mode in modes"
          :key="mode.id"
          type="button"
          class="mode-button"
          :class="{ active: activeMode === mode.id }"
          @click="activeMode = mode.id"
        >
          <component :is="mode.icon" :size="20" />
          <span>{{ mode.label }}</span>
        </button>
      </section>

      <section class="session-card">
        <div class="section-title">
          <ClipboardList :size="18" />
          <span>会话</span>
        </div>
        <p>{{ chatId }}</p>
        <button type="button" @click="newConversation">新建会话</button>
      </section>
    </aside>

    <section class="workspace">
      <header class="topbar">
        <div>
          <p class="eyebrow">当前能力</p>
          <h2>{{ selectedMode.label }}</h2>
          <p>{{ selectedMode.description }}</p>
        </div>
        <div class="endpoint-pill">
          <Map :size="18" />
          <span>{{ selectedMode.endpoint }}</span>
        </div>
      </header>

      <section class="suggestions">
        <button
          v-for="prompt in quickPrompts"
          :key="prompt"
          type="button"
          @click="applyQuickPrompt(prompt)"
        >
          <Sparkles :size="16" />
          <span>{{ prompt }}</span>
        </button>
      </section>

      <section class="chat-surface" aria-live="polite">
        <article
          v-for="(item, index) in messages"
          :key="`${item.role}-${index}`"
          class="message"
          :class="[item.role, { error: item.error }]"
        >
          <div class="avatar">
            <Bot v-if="item.role === 'assistant'" :size="20" />
            <CalendarDays v-else :size="20" />
          </div>
          <div class="bubble">
            <div class="message-meta">{{ item.meta }}</div>
            <p>{{ item.content }}</p>
          </div>
        </article>
      </section>

      <form class="composer" @submit.prevent="submitMessage">
        <textarea
          v-model="message"
          rows="3"
          placeholder="输入你的旅行需求，例如：从杭州出发去西安 4 天，喜欢历史、美食，预算 3000 元..."
          @keydown.enter.exact.prevent="submitMessage"
        />
        <button type="submit" :disabled="!canSend">
          <Loader2 v-if="isSending" :size="20" class="spin" />
          <Send v-else :size="20" />
          <span>{{ isSending ? '生成中' : '发送' }}</span>
        </button>
      </form>
    </section>
  </main>
</template>
