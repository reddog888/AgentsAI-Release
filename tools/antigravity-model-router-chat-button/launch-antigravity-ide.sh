#!/usr/bin/env bash
# Khởi chạy Antigravity IDE với cờ Chrome DevTools Protocol 9337 trên macOS & Linux
if [[ "$OSTYPE" == "darwin"* ]]; then
    open -a "Antigravity IDE" --args --remote-debugging-address=127.0.0.1 --remote-debugging-port=9337 "$@"
elif [[ "$OSTYPE" == "linux-gnu"* ]]; then
    antigravity-ide --remote-debugging-address=127.0.0.1 --remote-debugging-port=9337 "$@"
fi

