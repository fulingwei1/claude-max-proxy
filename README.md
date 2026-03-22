# claude-max-proxy

**English** | [中文](#中文)

---

## English

A lightweight proxy server that wraps the **Claude CLI** and exposes an **OpenAI-compatible REST API**. If you have a **Claude MAX subscription**, you can use Claude models through any OpenAI-compatible client — without needing an Anthropic API key.

### How It Works

```
Your App / Tool
(OpenAI SDK / curl / OpenClaw / etc.)
        │
        │  POST /v1/chat/completions
        ▼
┌─────────────────────────┐
│   claude-max-proxy      │  ← This project (Node.js, port 9099)
│  OpenAI-compatible API  │
└──────────┬──────────────┘
           │  spawn subprocess
           ▼
    claude CLI (local binary)
           │
           │  uses your logged-in session
           ▼
   Anthropic servers (Claude MAX)
```

The proxy translates OpenAI `chat/completions` requests into `claude -p` CLI calls, then converts the output back into OpenAI-format responses — both streaming (SSE) and non-streaming.

### Prerequisites

| Requirement | Details |
|---|---|
| **Claude MAX subscription** | Active subscription at [claude.ai](https://claude.ai) |
| **Claude CLI installed & logged in** | `~/.local/bin/claude` must exist and be authenticated |
| **Node.js ≥ 18** | `node --version` |

To install and log in to the Claude CLI:
```bash
npm install -g @anthropic-ai/claude-code
claude login
```

### Installation

```bash
# 1. Clone the repository
git clone https://github.com/fulingwei1/claude-max-proxy.git
cd claude-max-proxy

# 2. Install dependencies
npm install

# 3. Start the proxy
./start.sh
# or: node server.js
```

The server listens on `http://127.0.0.1:9099`.

### Start / Stop

```bash
# Start (runs in background, logs to proxy.log)
./start.sh

# Stop
./stop.sh

# View live logs
tail -f proxy.log

# Run in foreground (development)
npm run dev
```

### API Endpoints

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/health` | Health check |
| `GET` | `/v1/models` | List available models |
| `POST` | `/v1/chat/completions` | Chat completion (streaming & non-streaming) |

#### Available Models

| Model ID | Alias |
|----------|-------|
| `claude-opus-4-6` | `claude-opus` |
| `claude-sonnet-4-6` | `claude-sonnet` |
| `claude-haiku-4-5` | — |

### Usage Examples

#### curl (non-streaming)

```bash
curl http://127.0.0.1:9099/v1/chat/completions \
  -H "Content-Type: application/json" \
  -d '{
    "model": "claude-sonnet-4-6",
    "messages": [{"role": "user", "content": "Hello! Who are you?"}]
  }'
```

#### curl (streaming)

```bash
curl http://127.0.0.1:9099/v1/chat/completions \
  -H "Content-Type: application/json" \
  -d '{
    "model": "claude-sonnet-4-6",
    "messages": [{"role": "user", "content": "Write a haiku about coding."}],
    "stream": true
  }'
```

#### Python (OpenAI SDK)

```python
from openai import OpenAI

client = OpenAI(
    base_url="http://127.0.0.1:9099/v1",
    api_key="not-needed",  # any non-empty string
)

response = client.chat.completions.create(
    model="claude-sonnet-4-6",
    messages=[{"role": "user", "content": "Explain recursion simply."}],
)
print(response.choices[0].message.content)
```

#### OpenAI SDK (Node.js / TypeScript)

```typescript
import OpenAI from "openai";

const client = new OpenAI({
  baseURL: "http://127.0.0.1:9099/v1",
  apiKey: "not-needed",
});

const response = await client.chat.completions.create({
  model: "claude-sonnet-4-6",
  messages: [{ role: "user", content: "Hello!" }],
});
console.log(response.choices[0].message.content);
```

#### Configure in OpenClaw / Continue.dev / any OpenAI-compatible tool

Set:
- **API Base URL**: `http://127.0.0.1:9099/v1`
- **API Key**: `any-value` (the field is required by most clients but ignored by this proxy)
- **Model**: `claude-sonnet-4-6` (or any model from the list above)

### FAQ

**Q: Do I need an Anthropic API key?**
No. This proxy uses the `claude` CLI with your existing Claude MAX subscription login session.

**Q: Does it support streaming?**
Yes. Pass `"stream": true` in your request body.

**Q: Does it support system prompts?**
Yes. Include a `{"role": "system", "content": "..."}` message in the `messages` array.

**Q: Can I run it on a server / expose it to the internet?**
The proxy binds to `127.0.0.1` (localhost only) by design. Do **not** expose it publicly — it has no authentication layer and uses your personal Claude account.

**Q: Claude CLI is at a different path.**
Edit the `CLAUDE_BIN` constant in `server.js` to point to your actual `claude` binary path.

### Limitations

- **No authentication** — local use only
- **No tool/function calling** — plain text completions only
- **No image/vision support** — text-only
- **Rate limits** apply based on your Claude MAX subscription
- Concurrent requests spawn separate `claude` processes; heavy parallel use may hit rate limits

### License

MIT © 2026 fulingwei1

---

## 中文

一个轻量级代理服务器，将 **Claude CLI** 包装为 **OpenAI 兼容的 REST API**。拥有 **Claude MAX 订阅**的用户，无需 Anthropic API Key，即可通过任何 OpenAI 兼容客户端使用 Claude 模型。

### 工作原理

```
你的应用 / 工具
（OpenAI SDK / curl / OpenClaw 等）
        │
        │  POST /v1/chat/completions
        ▼
┌─────────────────────────┐
│   claude-max-proxy      │  ← 本项目（Node.js，端口 9099）
│  OpenAI 兼容接口层      │
└──────────┬──────────────┘
           │  启动子进程
           ▼
    claude CLI（本地二进制）
           │
           │  使用你已登录的会话
           ▼
   Anthropic 服务器（Claude MAX）
```

代理将 OpenAI `chat/completions` 请求翻译为 `claude -p` CLI 调用，再将输出转换回 OpenAI 格式的响应 —— 支持流式（SSE）和非流式两种模式。

### 前置条件

| 条件 | 说明 |
|---|---|
| **Claude MAX 订阅** | 在 [claude.ai](https://claude.ai) 保持有效订阅 |
| **Claude CLI 已安装并登录** | `~/.local/bin/claude` 必须存在且已登录 |
| **Node.js ≥ 18** | `node --version` 确认版本 |

安装并登录 Claude CLI：
```bash
npm install -g @anthropic-ai/claude-code
claude login
```

### 安装步骤

```bash
# 1. 克隆仓库
git clone https://github.com/fulingwei1/claude-max-proxy.git
cd claude-max-proxy

# 2. 安装依赖
npm install

# 3. 启动代理
./start.sh
# 或者直接运行：node server.js
```

服务监听在 `http://127.0.0.1:9099`。

### 启动 / 停止

```bash
# 启动（后台运行，日志写入 proxy.log）
./start.sh

# 停止
./stop.sh

# 查看实时日志
tail -f proxy.log

# 前台运行（开发模式，代码变更自动重启）
npm run dev
```

### API 接口文档

| 方法 | 路径 | 说明 |
|------|------|------|
| `GET` | `/health` | 健康检查 |
| `GET` | `/v1/models` | 获取可用模型列表 |
| `POST` | `/v1/chat/completions` | 对话补全（支持流式与非流式） |

#### 可用模型

| 模型 ID | 别名 |
|---------|------|
| `claude-opus-4-6` | `claude-opus` |
| `claude-sonnet-4-6` | `claude-sonnet` |
| `claude-haiku-4-5` | — |

### 使用示例

#### curl（非流式）

```bash
curl http://127.0.0.1:9099/v1/chat/completions \
  -H "Content-Type: application/json" \
  -d '{
    "model": "claude-sonnet-4-6",
    "messages": [{"role": "user", "content": "你好，介绍一下你自己"}]
  }'
```

#### curl（流式）

```bash
curl http://127.0.0.1:9099/v1/chat/completions \
  -H "Content-Type: application/json" \
  -d '{
    "model": "claude-sonnet-4-6",
    "messages": [{"role": "user", "content": "写一首关于编程的俳句"}],
    "stream": true
  }'
```

#### Python（OpenAI SDK）

```python
from openai import OpenAI

client = OpenAI(
    base_url="http://127.0.0.1:9099/v1",
    api_key="not-needed",  # 随意填写，不会被校验
)

response = client.chat.completions.create(
    model="claude-sonnet-4-6",
    messages=[{"role": "user", "content": "用简单的语言解释递归"}],
)
print(response.choices[0].message.content)
```

#### 接入 OpenClaw / Continue.dev / 其他 OpenAI 兼容工具

填写以下配置：
- **API Base URL**：`http://127.0.0.1:9099/v1`
- **API Key**：`any-value`（大多数客户端要求此字段非空，代理会忽略该值）
- **模型**：`claude-sonnet-4-6`（或上表中任意模型）

### 常见问题 FAQ

**Q：需要 Anthropic API Key 吗？**
不需要。本代理通过 `claude` CLI 使用你已登录的 Claude MAX 订阅会话，无需 API Key。

**Q：支持流式输出吗？**
支持。在请求体中传入 `"stream": true` 即可。

**Q：支持 System Prompt 吗？**
支持。在 `messages` 数组中包含 `{"role": "system", "content": "..."}` 即可。

**Q：能部署到服务器或对外暴露吗？**
不建议。代理默认只绑定 `127.0.0.1`（仅本机可访问），且没有身份认证层，对外暴露会导致他人使用你的 Claude MAX 配额。

**Q：我的 claude CLI 路径不是默认路径怎么办？**
修改 `server.js` 中的 `CLAUDE_BIN` 常量，指向你实际的 `claude` 二进制文件路径。

### 限制说明

- **无身份认证** —— 仅限本机使用
- **不支持 Function Calling / 工具调用** —— 仅支持纯文本对话
- **不支持图片 / 视觉输入** —— 仅支持文本
- **速率限制**取决于你的 Claude MAX 订阅等级
- 并发请求会各自启动独立的 `claude` 子进程，高并发可能触发速率限制

### 许可证

MIT © 2026 fulingwei1
