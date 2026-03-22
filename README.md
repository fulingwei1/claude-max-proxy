# claude-max-proxy

> Use your Claude MAX subscription as an OpenAI-compatible API — no API key required.
>
> 将 Claude MAX 订阅包装为 OpenAI 兼容 API，无需 API Key，零额外费用。

---

## Architecture / 架构

```
Your Tool (Cursor / Zed / Python / curl)
        │
        │  POST /v1/chat/completions  (OpenAI format)
        ▼
┌─────────────────────────────┐
│     claude-max-proxy        │
│         :9099               │
│                             │
│  Express  ──►  claude CLI   │
│              (--output-format│
│               stream-json)  │
└─────────────────────────────┘
        │
        │  subprocess spawn
        ▼
  Claude MAX subscription
  (claude.ai account, logged in via `claude` CLI)
```

No Anthropic API key is needed. The proxy spawns the `claude` CLI binary that is already authenticated with your MAX subscription.

无需 Anthropic API Key。代理直接启动已登录 Claude MAX 账号的 `claude` CLI 二进制文件完成推理。

---

## Prerequisites / 前提条件

| Requirement | Details |
|---|---|
| **Claude MAX subscription** | An active Claude MAX plan (claude.ai) |
| **`claude` CLI installed & logged in** | Run `claude` once to authenticate |
| **Node.js ≥ 18** | `node --version` to verify |

```bash
# Verify claude CLI is ready
claude --version
# Should print something like: claude 2.x.x
```

---

## Installation / 安装

```bash
git clone https://github.com/fulingwei1/claude-max-proxy.git
cd claude-max-proxy
npm install
```

---

## Start & Stop / 启停管理

```bash
# Start (background, logs written to proxy.log)
./start.sh

# Stop
./stop.sh

# Or run in foreground (logs to stdout)
npm start
```

The proxy listens on `http://127.0.0.1:9099` by default.

代理默认监听 `http://127.0.0.1:9099`，仅绑定本地回环地址，不对外暴露。

---

## Configuration / 配置接入

Point any OpenAI-compatible client at the proxy:

| Setting | Value |
|---|---|
| **Base URL** | `http://127.0.0.1:9099/v1` |
| **API Key** | Any non-empty string (e.g. `dummy`) |
| **Model** | See model list below |

### Cursor

```
Settings → Models → OpenAI API Key: dummy
                 → Base URL: http://127.0.0.1:9099/v1
```

### Zed

In `~/.config/zed/settings.json`:

```json
{
  "language_models": {
    "openai": {
      "api_url": "http://127.0.0.1:9099/v1",
      "available_models": [
        { "name": "claude-sonnet-4-6", "max_tokens": 8096 },
        { "name": "claude-opus-4-6",   "max_tokens": 8096 }
      ]
    }
  }
}
```

---

## API Reference / API 文档

### `GET /health`

```bash
curl http://127.0.0.1:9099/health
```

```json
{ "status": "ok", "service": "claude-max-proxy", "version": "1.0.0" }
```

---

### `GET /v1/models`

```bash
curl http://127.0.0.1:9099/v1/models
```

```json
{
  "object": "list",
  "data": [
    { "id": "claude-opus-4-6",   "object": "model", "owned_by": "anthropic" },
    { "id": "claude-sonnet-4-6", "object": "model", "owned_by": "anthropic" },
    { "id": "claude-haiku-4-5",  "object": "model", "owned_by": "anthropic" },
    { "id": "claude-opus",       "object": "model", "owned_by": "anthropic" },
    { "id": "claude-sonnet",     "object": "model", "owned_by": "anthropic" }
  ]
}
```

---

### `POST /v1/chat/completions`

Compatible with the OpenAI Chat Completions API. Supports both **streaming** (`"stream": true`) and non-streaming responses.

#### Non-streaming example / 非流式示例

```bash
curl http://127.0.0.1:9099/v1/chat/completions \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer dummy" \
  -d '{
    "model": "claude-sonnet-4-6",
    "messages": [
      {"role": "user", "content": "Hello, who are you?"}
    ]
  }'
```

#### Streaming example / 流式示例

```bash
curl http://127.0.0.1:9099/v1/chat/completions \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer dummy" \
  -d '{
    "model": "claude-sonnet-4-6",
    "stream": true,
    "messages": [
      {"role": "system", "content": "You are a helpful assistant."},
      {"role": "user",   "content": "Write a haiku about the sea."}
    ]
  }'
```

#### Python openai SDK example / Python 示例

```python
from openai import OpenAI

client = OpenAI(
    base_url="http://127.0.0.1:9099/v1",
    api_key="dummy",
)

response = client.chat.completions.create(
    model="claude-sonnet-4-6",
    messages=[
        {"role": "system", "content": "You are a helpful assistant."},
        {"role": "user",   "content": "Explain quantum entanglement simply."},
    ],
    stream=True,
)

for chunk in response:
    delta = chunk.choices[0].delta.content
    if delta:
        print(delta, end="", flush=True)
```

---

## FAQ

**Q: Do I need an Anthropic API key?**
A: No. The proxy uses your logged-in Claude MAX subscription via the `claude` CLI.

**Q: 需要 Anthropic API Key 吗？**
A: 不需要。代理通过已登录的 Claude MAX 账号（`claude` CLI）完成推理，零额外费用。

---

**Q: Which models are supported?**
A: Any model supported by your `claude` CLI installation. Aliases `claude-opus` and `claude-sonnet` are provided for convenience.

**Q: 支持哪些模型？**
A: 取决于你安装的 `claude` CLI 版本所支持的模型列表。

---

**Q: Can I expose this to the network?**
A: The server binds to `127.0.0.1` only. Do not expose it to the public internet — it has no authentication.

**Q: 可以对外暴露吗？**
A: 服务默认只绑定本地回环地址（127.0.0.1），请勿暴露到公网，因为没有身份验证机制。

---

**Q: Streaming isn't working in my client.**
A: Make sure your client sets `Accept: text/event-stream` or passes `"stream": true`. The proxy uses Server-Sent Events (SSE).

---

## Limitations / 限制与注意事项

- **Rate limits**: Subject to Claude MAX plan limits — the same as using claude.ai interactively.
- **Tool use / function calling**: Not supported. The proxy runs in pure conversation mode (`--allowedTools ""`).
- **Images / multimodal**: Text only in the current version.
- **Session persistence**: Each request is stateless (`--no-session-persistence`).
- **Local only**: No authentication — bind to `127.0.0.1` and never expose to untrusted networks.

---

## License

MIT © fulingwei — see [LICENSE](LICENSE) for details.
