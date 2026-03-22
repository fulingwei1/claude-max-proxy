#!/bin/bash
# Claude MAX 代理服务启动脚本

PROXY_DIR="$(cd "$(dirname "$0")" && pwd)"
PID_FILE="$PROXY_DIR/.pid"
LOG_FILE="$PROXY_DIR/proxy.log"

# 检查是否已在运行
if [ -f "$PID_FILE" ]; then
    PID=$(cat "$PID_FILE")
    if kill -0 "$PID" 2>/dev/null; then
        echo "Claude MAX Proxy 已在运行 (PID: $PID)"
        exit 0
    else
        rm "$PID_FILE"
    fi
fi

# 检查端口是否已被占用
if lsof -nP -iTCP:9099 -sTCP:LISTEN > /dev/null 2>&1; then
    echo "端口 9099 已被占用，代理可能已在运行"
    exit 0
fi

# 启动代理
cd "$PROXY_DIR"
node server.js >> "$LOG_FILE" 2>&1 &
echo $! > "$PID_FILE"

echo "Claude MAX Proxy 已启动 (PID: $!, 端口: 9099)"
echo "日志: $LOG_FILE"
