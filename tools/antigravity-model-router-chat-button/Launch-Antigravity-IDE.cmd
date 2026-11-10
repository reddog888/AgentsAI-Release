@echo off
setlocal
rem Save and close all Antigravity IDE windows before first launching with CDP.
rem This targets Antigravity IDE only, not the standalone Antigravity app.
set ELECTRON_RUN_AS_NODE=
set VSCODE_DEV=
start "" "%LOCALAPPDATA%\Programs\Antigravity IDE\Antigravity IDE.exe" --remote-debugging-address=127.0.0.1 --remote-debugging-port=9337 %*
endlocal
