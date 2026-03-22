#!/usr/bin/env node
// Claude MAX 代理服务 - 将 claude CLI 包装为 OpenAI 兼容 API
// 使用用户已登录的 Claude MAX 订阅，无需 API Key

import express from 'express';
import { spawn } from 'child_process';
import { randomUUID } from 'crypto';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = 9099;

// Claude CLI 路径（支持 zsh 函数包装下的实际二进制）
const CLAUDE_BIN = `${process.env.HOME}/.local/bin/claude`;

app.use(express.json({ limit: '10mb' }));

// 日志工具
function log(level, msg, data) {
  const ts = new Date().toISOString();
  const extra = data ? ' ' + JSON.stringify(data) : '';
  console.log(`[${ts}] [${level}] ${msg}${extra}`);
}

// ── 健康检查 ──────────────────────────────────────────────
app.get('/health', (req, res) => {
  res.json({ status: 'ok', service: 'claude-max-proxy', version: '1.0.0' });
});

// ── 模型列表 ──────────────────────────────────────────────
app.get('/v1/models', (req, res) => {
  const models = [
    { id: 'claude-opus-4-6',    object: 'model', created: 1, owned_by: 'anthropic' },
    { id: 'claude-sonnet-4-6',  object: 'model', created: 1, owned_by: 'anthropic' },
    { id: 'claude-haiku-4-5',   object: 'model', created: 1, owned_by: 'anthropic' },
    // 别名，方便调用
    { id: 'claude-opus',        object: 'model', created: 1, owned_by: 'anthropic' },
    { id: 'claude-sonnet',      object: 'model', created: 1, owned_by: 'anthropic' },
  ];
  res.json({ object: 'list', data: models });
});

// ── 将 OpenAI messages 转换为 claude CLI 参数 ──────────────
function convertMessages(messages) {
  let systemPrompt = '';
  const conversationParts = [];

  for (const msg of messages) {
    const content = Array.isArray(msg.content)
      ? msg.content.filter(c => c.type === 'text').map(c => c.text).join('\n')
      : (msg.content || '');

    if (msg.role === 'system') {
      // 合并多个 system 消息
      systemPrompt += (systemPrompt ? '\n\n' : '') + content;
    } else if (msg.role === 'user') {
      conversationParts.push(`Human: ${content}`);
    } else if (msg.role === 'assistant') {
      conversationParts.push(`Assistant: ${content}`);
    }
  }

  // 取最后一条用户消息作为主 prompt
  const prompt = conversationParts.join('\n\n') || 'Hello';
  return { systemPrompt, prompt };
}

// ── 构建 claude CLI 参数 ──────────────────────────────────
function buildClaudeArgs(prompt, systemPrompt, modelId, streaming) {
  const args = [
    '-p', prompt,
    '--allowedTools', '',          // 关闭工具调用，纯对话模式
    '--model', modelId,
    '--no-session-persistence',    // 不保存会话
    '--output-format', streaming ? 'stream-json' : 'json',
  ];

  if (streaming) {
    args.push('--verbose');        // stream-json 模式需要 --verbose
  }

  if (systemPrompt) {
    args.push('--system-prompt', systemPrompt);
  }

  return args;
}

// ── 非流式响应处理 ────────────────────────────────────────
function handleNonStreaming(req, res, prompt, systemPrompt, modelId) {
  const completionId = `chatcmpl-${randomUUID()}`;
  const created = Math.floor(Date.now() / 1000);
  const args = buildClaudeArgs(prompt, systemPrompt, modelId, false);

  log('INFO', `[non-stream] model=${modelId} prompt_len=${prompt.length}`);

  let stdout = '';
  let stderr = '';
  let procDone = false;
  const proc = spawn(CLAUDE_BIN, args, { env: process.env });

  proc.stdout.on('data', d => { stdout += d.toString(); });
  proc.stderr.on('data', d => { stderr += d.toString(); });

  proc.on('close', (code, signal) => {
    procDone = true;
    // code 为 null 表示被 signal 杀死（通常是客户端提前断开）
    if (code !== 0 && code !== null) {
      log('ERROR', `claude exit code=${code}`, { stderr: stderr.slice(0, 500) });
      if (!res.headersSent) {
        return res.status(500).json({
          error: { message: stderr || 'Claude process failed', type: 'api_error' }
        });
      }
      return;
    }
    if (code === null) {
      // 客户端断开，进程被取消，不需要响应
      log('INFO', `[non-stream] cancelled by signal=${signal}`);
      return;
    }

    try {
      const parsed = JSON.parse(stdout);
      const resultText = parsed.result || '';

      log('INFO', `[non-stream] done tokens=${parsed.usage?.output_tokens || 0}`);

      res.json({
        id: completionId,
        object: 'chat.completion',
        created,
        model: modelId,
        choices: [{
          index: 0,
          message: { role: 'assistant', content: resultText },
          finish_reason: parsed.stop_reason === 'end_turn' ? 'stop' : (parsed.stop_reason || 'stop'),
        }],
        usage: {
          prompt_tokens: parsed.usage?.input_tokens || 0,
          completion_tokens: parsed.usage?.output_tokens || 0,
          total_tokens: (parsed.usage?.input_tokens || 0) + (parsed.usage?.output_tokens || 0),
        },
      });
    } catch (e) {
      // JSON 解析失败时直接返回原始文本
      res.json({
        id: completionId,
        object: 'chat.completion',
        created,
        model: modelId,
        choices: [{
          index: 0,
          message: { role: 'assistant', content: stdout },
          finish_reason: 'stop',
        }],
        usage: { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 },
      });
    }
  });

  // 监听 socket 关闭（客户端真正断开），而不是 req.close（请求体消费完毕）
  res.on('close', () => { if (!procDone) proc.kill(); });
}

// ── 流式响应处理（SSE） ───────────────────────────────────
function handleStreaming(req, res, prompt, systemPrompt, modelId) {
  const completionId = `chatcmpl-${randomUUID()}`;
  const created = Math.floor(Date.now() / 1000);
  const args = buildClaudeArgs(prompt, systemPrompt, modelId, true);

  log('INFO', `[stream] model=${modelId} prompt_len=${prompt.length}`);

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');

  // 发送 SSE 数据块的辅助函数
  function sendChunk(textDelta) {
    const chunk = {
      id: completionId,
      object: 'chat.completion.chunk',
      created,
      model: modelId,
      choices: [{
        index: 0,
        delta: { content: textDelta },
        finish_reason: null,
      }],
    };
    res.write(`data: ${JSON.stringify(chunk)}\n\n`);
  }

  function sendDone() {
    const doneChunk = {
      id: completionId,
      object: 'chat.completion.chunk',
      created,
      model: modelId,
      choices: [{
        index: 0,
        delta: {},
        finish_reason: 'stop',
      }],
    };
    res.write(`data: ${JSON.stringify(doneChunk)}\n\n`);
    res.write('data: [DONE]\n\n');
    res.end();
  }

  const proc = spawn(CLAUDE_BIN, args, { env: process.env });
  let buffer = '';
  let finished = false;

  proc.stdout.on('data', data => {
    buffer += data.toString();
    // 按换行分割，处理完整的 JSON 行
    const lines = buffer.split('\n');
    buffer = lines.pop(); // 保留不完整的最后一行

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) continue;

      try {
        const evt = JSON.parse(trimmed);

        if (evt.type === 'assistant' && evt.message?.content) {
          // 提取文本 delta 并流式发送
          for (const block of evt.message.content) {
            if (block.type === 'text' && block.text) {
              sendChunk(block.text);
            }
          }
        } else if (evt.type === 'result') {
          // 最终结果，关闭流
          if (!finished) {
            finished = true;
            log('INFO', `[stream] done stop_reason=${evt.stop_reason}`);
            sendDone();
          }
        }
        // 其他事件类型（system、rate_limit_event 等）忽略
      } catch (e) {
        // 忽略非 JSON 行
      }
    }
  });

  proc.stderr.on('data', d => {
    log('WARN', 'claude stderr:', d.toString().trim().slice(0, 200));
  });

  proc.on('close', (code, signal) => {
    if (!finished) {
      finished = true;
      if (code !== 0 && code !== null) {
        log('ERROR', `claude stream exit code=${code}`);
      }
      sendDone();
    }
  });

  // 监听 socket 关闭（客户端真正断开），而不是 req.close
  res.on('close', () => {
    if (!finished) {
      proc.kill();
    }
  });
}

// ── Chat Completions 端点 ─────────────────────────────────
app.post('/v1/chat/completions', (req, res) => {
  const { messages, model, stream = false } = req.body;

  if (!messages || !Array.isArray(messages) || messages.length === 0) {
    return res.status(400).json({
      error: { message: '`messages` is required and must be a non-empty array', type: 'invalid_request_error' }
    });
  }

  const { systemPrompt, prompt } = convertMessages(messages);

  // 模型 ID 映射：支持别名
  const modelMap = {
    'claude-opus':   'claude-opus-4-6',
    'claude-sonnet': 'claude-sonnet-4-6',
    'claude-haiku':  'claude-haiku-4-5',
  };
  const modelId = modelMap[model] || model || 'claude-sonnet-4-6';

  if (stream) {
    handleStreaming(req, res, prompt, systemPrompt, modelId);
  } else {
    handleNonStreaming(req, res, prompt, systemPrompt, modelId);
  }
});

// ── 404 兜底 ──────────────────────────────────────────────
app.use((req, res) => {
  res.status(404).json({ error: { message: `Not found: ${req.method} ${req.path}`, type: 'not_found' } });
});

// ── 启动服务 ──────────────────────────────────────────────
app.listen(PORT, '127.0.0.1', () => {
  log('INFO', `Claude MAX Proxy 启动成功`);
  log('INFO', `监听地址: http://127.0.0.1:${PORT}`);
  log('INFO', `端点列表:`);
  log('INFO', `  GET  /health`);
  log('INFO', `  GET  /v1/models`);
  log('INFO', `  POST /v1/chat/completions`);
});
