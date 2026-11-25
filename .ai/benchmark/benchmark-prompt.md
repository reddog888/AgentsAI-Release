# Hướng Dẫn Benchmark Chuẩn Đa Gateway — AgentsFullAI

Tài liệu này cung cấp mẫu prompt và quy trình kiểm thử chuẩn để đo lường và so sánh chi phí, tốc độ và tỷ lệ hit cache trên toàn bộ các nhà cung cấp Gateway (Mwapi, LinksAPI, Boxying, UU API, Xpiki...) một cách siêu tiết kiệm (< 1.300 tokens, chi phí < $0.005/lượt).

---

## 1. File Ngữ Cảnh Chuẩn (Đã cấu hình sẵn)
- Đường dẫn: `.ai/benchmark/benchmark-context.md`
- Độ dài: ~1.320 tokens (vừa vặn vượt ngưỡng tối thiểu 1.024 tokens của Anthropic để kích hoạt Prompt Caching, nhưng không lãng phí token dư thừa).

---

## 2. Câu Prompt Benchmark Chuẩn (Sao chép và gửi)

### Cách 1: Tối ưu & Siêu tiết kiệm nhất (~1.350 tokens) — KHUYÊN DÙNG
Gõ `@model-router` kết hợp đính kèm file benchmark. Cách này không bị đội thêm 12.000 tokens từ file đặc tả router:
```markdown
@model-router @[d:\Quan_ly_server_android\AgentsFullAI\.ai\benchmark\benchmark-context.md] Hãy tóm tắt ngắn gọn 3 điểm cốt lõi trong đúng 3 gạch đầu dòng, dưới 50 từ.
```

### Cách 2: Đính kèm qua nút chọn tài liệu Router trên toolbar
Nếu bạn đã bấm nút tài liệu Router (hoặc đính kèm `model-router.md`):
```markdown
@[d:\Quan_ly_server_android\AgentsFullAI\.ai\model-router.md] Hãy đọc tệp .ai/benchmark/benchmark-context.md và tóm tắt ngắn gọn 3 điểm cốt lõi trong đúng 3 gạch đầu dòng, dưới 50 từ.
```

---

## 3. Quy Trình Đo Lường 2 Lượt (Two-Turn Benchmark)

Để đo lường đầy đủ cả **Cache Ghi (Write)** và **Cache Đọc (Read)**:

### Lượt 1 (Tạo Cache mới — Cold Start):
1. Gửi câu prompt chuẩn ở trên.
2. Kiểm tra modal **Show List Req** trên Web Local:
   - `Input`: ~100-200 tokens
   - `Cache Write (Ghi)`: ~1.200-1.350 tokens (được lưu vào bộ nhớ đệm 5 phút của nhà cung cấp)
   - `Cache Read (Đọc)`: 0
   - `Output`: ~40-60 tokens
   - `Chi phí`: Thấp (< $0.004)

### Lượt 2 (Đọc từ Cache — Warm Cache Hit):
1. Gửi lại **nguyên văn câu prompt trên một lần nữa** (trong vòng 5 phút).
2. Kiểm tra lại modal **Show List Req**:
   - `Input`: ~100-200 tokens
   - `Cache Write (Ghi)`: 0
   - `Cache Read (Đọc)`: ~1.200-1.350 tokens (hit cache thành công 100%!)
   - `Output`: ~40-60 tokens
   - `Chi phí`: **Giảm 80% - 90%** so với Lượt 1!

---

## 4. Bảng So Sánh Chi Phí Ước Tính Cho Mẫu Benchmark Này

| Gateway | Token Ghi Cache (~1.300) | Token Đọc Cache (~1.300) | Chi Phí Lượt 1 | Chi Phí Lượt 2 | Tốc Độ Dự Kiến |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **LinksAPI (kiro)** | $1.18/1M | $0.047/1M | ~$0.0019 | ~$0.0004 | Nhanh (~15-20s) |
| **Boxying (claude_kiro)**| $1.87/1M | $0.075/1M | ~$0.0029 | ~$0.0006 | Trung bình (~25-40s) |
| **UU API (standard)** | $2.50/1M | $0.100/1M | ~$0.0039 | ~$0.0008 | Nhanh (~15-25s) |
| **Mwapi (markup 7x)** | $14.00/1M | $2.800/1M | ~$0.0210 | ~$0.0045 | Chậm (~40-60s) |
| **Anthropic Official** | $18.75/1M | $1.500/1M | ~$0.0280 | ~$0.0030 | Rất nhanh (~5-10s) |
