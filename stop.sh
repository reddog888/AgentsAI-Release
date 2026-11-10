#!/usr/bin/env bash
# Script tắt Agents AI Local cho macOS (Macbook) & Linux
PID=$(lsof -ti:8787 2>/dev/null)
if [ -n "$PID" ]; then
    kill -9 $PID
    echo "🛑 Đã tắt Agents AI Local Server (PID: $PID) thành công!"
else
    echo "ℹ️ Máy chủ chưa chạy hoặc đã tắt sẵn trên cổng 8787."
fi
