#!/usr/bin/env bash
# Script khởi chạy Agents AI Local cho macOS (Macbook) & Linux
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$DIR"

# Kiểm tra nếu cổng 8787 đang được lắng nghe
if lsof -Pi :8787 -sTCP:LISTEN -t >/dev/null 2>&1 ; then
    echo "⚡ Agents AI Local Server đang chạy sẵn sàng trên cổng 8787."
else
    echo "🚀 Đang khởi động Agents AI Local Server..."
    if [ -f "$DIR/AgentsAI-Server.exe" ] && [[ "$OSTYPE" == "msys" || "$OSTYPE" == "win32" ]]; then
        "$DIR/AgentsAI-Server.exe" >/dev/null 2>&1 &
    else
        node "$DIR/server.cjs" >/dev/null 2>&1 &
    fi
    sleep 1.5
fi

# Tự động mở Dashboard trên trình duyệt mặc định
if [[ "$OSTYPE" == "darwin"* ]]; then
    open "http://127.0.0.1:8787/dashboard"
elif [[ "$OSTYPE" == "linux-gnu"* ]]; then
    xdg-open "http://127.0.0.1:8787/dashboard" 2>/dev/null || true
else
    start "http://127.0.0.1:8787/dashboard" 2>/dev/null || true
fi
