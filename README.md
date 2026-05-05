# SoulRoute 前端

SoulRoute 前端是基于 `Vue 3 + Vite` 的灵旅 AI 智能体交互界面，面向旅行规划、多轮对话、ReAct 过程展示、历史会话和用户旅行偏好管理。

## 核心能力

- **单一对话入口**：用户通过一个主输入框发起旅行规划、攻略生成、PDF 生成等任务。
- **ReAct 实时过程**：通过 SSE 展示智能体执行步骤、工具调用、观察结果和最终回复。
- **历史会话侧栏**：左侧展示历史会话记录，支持切换会话并加载消息。
- **用户注册登录**：支持账号注册、登录和本地保存 Bearer Token。
- **旅行偏好管理**：支持保存预算、出行方式、饮食、节奏、住宿等旅行偏好。
- **PDF 下载**：后端生成 PDF 后，前端识别文件信息并提供可下载入口。
- **服务状态提示**：展示后端健康状态和当前请求状态。

## 技术栈

- Vue 3
- Vite 6
- lucide-vue-next
- Fetch API + Server-Sent Events

## 项目结构

```text
src
├── App.vue                  # 主界面、登录注册、对话、历史会话和偏好面板
├── main.js                  # Vue 入口
├── services/
│   └── soulrouteApi.js      # 后端 API、认证 Token、SSE 流处理
└── styles.css               # 全局样式与响应式布局
```

## 环境要求

- Node.js 18+
- npm
- 已启动 SoulRoute 后端服务，默认地址为 `http://localhost:8123`

## 安装依赖

```powershell
npm install
```

## 本地开发

```powershell
npm run dev
```

Vite 默认监听所有网卡，启动后可通过控制台输出的地址访问。

开发环境中 `/api` 会由 `vite.config.js` 代理到后端 `http://localhost:8123`，并关闭代理缓冲以支持 ReAct SSE 实时输出。

## 构建

```powershell
npm run build
```

## 预览构建产物

```powershell
npm run preview
```

## API 配置

默认 API 前缀为 `/api`。如需指定后端地址，可通过环境变量覆盖：

```powershell
$env:VITE_API_BASE="http://localhost:8123/api"
npm run dev
```

常用后端接口：

- `POST /api/auth/register`：注册用户。
- `POST /api/auth/login`：用户登录。
- `GET /api/conversations`：获取历史会话。
- `GET /api/conversations/{id}/messages`：获取会话消息。
- `POST /api/preferences`：保存旅行偏好。
- `GET /api/preferences`：获取旅行偏好。
- `GET /api/travel/agent/stream`：ReAct 智能体 SSE 流式执行。
- `GET /api/travel/pdf/download`：下载生成的 PDF。

## 开发注意

- 前端会把登录 Token 保存在浏览器本地存储中，用于后续请求的 `Authorization` 头。
- 匿名用户仍可对话，但历史会话和偏好保存依赖登录态。
- ReAct 步骤、工具调用和最终回答都由 SSE 事件驱动更新，调试流式问题时优先查看浏览器 Network 面板中的事件流。
