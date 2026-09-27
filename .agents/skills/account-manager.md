---
name: account-manager
description: Quản lý trạng thái quota, danh sách tài khoản active/cooldown, chuyển tài khoản sticky hoặc đóng gói context handoff giữa các AI.
---

# Account Manager Skill

Kỹ năng này giúp điều phối tài khoản và kiểm soát quota trực tiếp từ khung chat của Antigravity IDE.

## Các Công Cụ MCP Hỗ Trợ
1. `get_account_status`: Xem danh sách tất cả tài khoản Claude, GPT, Gemini, thời gian đếm ngược cooldown còn lại.
2. `switch_active_account`: Chuyển đổi thủ công tài khoản đang phục vụ (ví dụ chuyển sang `claude_b` hoặc `openai_a`).
3. `handoff_context`: Đóng gói ngữ cảnh khi muốn chuyển việc từ AI này sang AI khác mà không bị mất dòng suy nghĩ.
4. `sync_brain`: Ghi các tài liệu hoặc artifact quan trọng vào Antigravity Brain (`C:\Users\vminh\.gemini\antigravity-ide\brain`).
