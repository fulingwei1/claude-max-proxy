#!/bin/bash
# Claude MAX 代理服务停止脚本

PROXY_DIR="$(cd "$(dirname "$0")" && pwd)"
PID_FILE="$PROXY_DIR/.pid"

if [ -f "$PID_FILE" ]; then
    PID=$(cat "$PID_FILE")
    if kill -0 "$PID" 2>/dev/null; then
        kill "$PID"
        rm "$PID_FILE"
        echo "Claude MAX Proxy 已停止 (PID: $PID)"
    else
        rm "$PID_FILE"
        echo "代理进程不存在，已清理 PID 文件"
    fi
else
    # 尝试按进程名杀死
    pkill -f "node.*claude-max-proxy.*server.js" && echo "代理已停止" || echo "未找到运行中的代理"
fi
