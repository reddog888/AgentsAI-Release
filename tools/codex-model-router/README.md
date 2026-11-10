# Codex + Model Router

Cài trên Windows bằng Node 24+: node tools/codex-model-router/install.mjs từ repo AgentsFullAI. Installer đăng ký MCP STDIO và skill cấp người dùng; giữ cấu hình khác, sao lưu config khi thay đổi và từ chối ghi đè mục không do installer quản lý. Không chia sẻ bản sao lưu config vì có thể chứa thông tin riêng.

Sau cài đặt, tải lại MCP trong Codex; nếu chưa thấy tools/skill, mở lại Codex hoặc chat mới. Không cần restart Anti IDE. Khi cập nhật mã backend, nạp lại tiến trình MCP để nhận phiên bản mới. Dashboard chỉ cần restart nếu tiến trình đó cũng sử dụng mã backend vừa thay đổi.

Chọn skill **Model Router** hoặc gõ **$model-router** kèm yêu cầu. Dùng cùng cấu hình Web Local đang ghim. Khi không yêu cầu Router, Codex làm việc bình thường. Không cần plugin/nút Composer mới.

Scope dùng root dự án tác vụ và ID chat Codex thực tế, không phải cwd MCP. Tài liệu Router ưu tiên .ai/model-router.md của dự án rồi ~/.gemini/config/.ai/model-router.md. Các giá trị nội bộ gemini_executor được giữ tương thích.

Nghiệm thu: công cụ MCP xuất hiện trực tiếp; một probe 1 + 1 và một nhận xét file nhỏ thành công; đúng pin/model, task COMPLETED và released true. Phép thử qua script MCP riêng không thay thế nghiệm thu này. Nếu timeout, giữ Job ID và tra cứu tác vụ cũ, không gửi lại prompt.

Giới hạn hiện hành: toàn hệ thống chỉ có một Hybrid Task hoạt động tại một thời điểm, kể cả khác workspace. Bản tích hợp giữ nguyên giới hạn này; không cam kết chạy Codex và Anti IDE đồng thời.

Kiểm chứng ngày 2026-11-04: installer 3/3, fixture liên quan 85/85, suite tổng thể 735/735 PASS. Codex CLI đã đọc được cấu hình STDIO 30/420 giây. Nghiệm thu trực tiếp trong chat còn chờ nạp lại MCP/skill.

## Ngữ cảnh, cache và khôi phục

Giữ nguyên yêu cầu gốc trong `user_request_original`; dùng `native_summary` để bổ sung nhiệm vụ và các kết luận cần đối chiếu khi câu hỏi nối tiếp thiếu ngữ cảnh. Truyền tài liệu đã chọn qua `selected_documents` và mã nguồn cần đánh giá qua `context_pack`. Không nhầm mức quét với reasoning effort.

Mwapi dùng cache native theo cấu hình hiện hành; Xpiki tiếp tục dùng lịch sử phiên và revision do backend quản lý. Các chỉ số cache không được provider báo cáo không đồng nghĩa cache bằng 0; thời hạn và giá cache phụ thuộc nhà cung cấp. Không đổi account hay gửi lại khi dispatch chưa rõ. Nếu worker còn chạy, giữ Job ID và tra cứu tác vụ đó sau khi chờ.

Lời gọi skill Codex được nhận diện là metadata khi trỏ đúng skill Model Router đã cài; các đường dẫn nguồn khác vẫn qua kiểm tra phạm vi. Thay đổi backend cần nạp lại tiến trình MCP; nếu Dashboard đang dùng backend đã sửa thì restart server theo quy trình của người dùng.

## Trạng thái nghiệm thu sau tối ưu (2026-11-04)

- Suite tổng thể: 737/737 PASS; runner: 63/63 PASS. Bao gồm bảo toàn nội dung gốc/summary, truyền tài liệu, history/revision/CAS, cache telemetry, kết quả muộn và chống gửi trùng.
- Tra cứu SQLite đã đối chiếu provider request ID với đúng job và nội dung phản hồi. Không có bằng chứng mất kết quả trong hai lượt live vừa thử.
- Hai lượt gửi Xpiki: lượt đầu model hiểu nhầm phải tự gọi Router; lượt chẩn đoán với system role rõ trả đúng 42 và complete/release thành công. Lượt chẩn đoán chứng minh hướng sửa, chưa thay thế nghiệm thu system mặc định mới.
- Đã bổ sung phân vai mặc định cho lượt Claude API mới; lịch sử/system của phiên Xpiki đã lưu được giữ nguyên. Prompt tùy chỉnh giữ quyền kiểm soát hiện có của caller.
- Xpiki chưa báo cache counters trong hai lượt live; trạng thái là chưa được báo cáo, không kết luận cache bằng 0 hay đảm bảo tiết kiệm.
- Còn chờ nạp lại MCP để thử system mặc định mới. Giới hạn nghiệm thu là 3 lần HTTP model gửi/provider; Xpiki đã dùng 2 lần, còn tối đa 1 lần trong đợt này. Mwapi chỉ thử khi người dùng chủ động ghim tài khoản tương ứng; không tự đổi pin.


### Nghiệm thu mặc định sau nạp lại MCP — 2026-11-04
- Job task-1793788352288-vynhil: Haiku qua Xpiki trả đúng 42 cho 27 + 15 với system mặc định mới, 1 model turn, 0 tool calls, 5.477 ms theo duration_ms (tức khoảng 5,5 giây). COMPLETED, released=true.
- Không dùng system prompt tùy chỉnh; budget max_context_expansions=0 để giới hạn nghiệm thu 1 lần HTTP model gửi.
- Tổng đợt nghiệm thu Xpiki: 3 lần gửi, đạt giới hạn đã chốt. Provider không báo cache counters ở lượt cuối (not_reported, hit=null); không xác nhận cache hit hay cache miss.
- Còn nghiệm thu cache thật Mwapi khi người dùng ghim tài khoản Mwapi; không tự đổi tài khoản.

- Mwapi: lượt nghiệm thu đầu req-mwapi-cache-acceptance-20261104-01 / task-1793788507929-se3tjh bị provider trả HTTP 429 rate_limit_exceeded, thông báo hết hạn mức API key 5 giờ. Không retry, không đổi account; chưa có câu trả lời hoặc cache counters để nghiệm thu. Đợt Mwapi đã gửi 1/3 lượt, còn tối đa 2 lượt sau khi người dùng xác nhận tài khoản đủ hạn mức hoặc chủ động đổi pin.

- Mwapi lượt 2 task-1793788670611-9v8a3u: yêu cầu claude-haiku-5-5 nhưng phản hồi được bảo vệ trên đĩa ghi model=claude-haiku-4-5, text=42, input_tokens=33697, output_tokens=1, không có cache counters. Đã đọc bằng cơ chế DPAPI hiện có, không gửi lại API. MODEL_EXECUTION_MISMATCH giữ nguyên là đúng với dữ liệu quan sát; chưa có tài liệu Mwapi xác nhận đây là alias tương đương. Còn tối đa 1 lượt nghiệm thu, chờ người dùng chọn model phù hợp hoặc hướng xử lý provider.

- Nghiệm thu sau restart: task-1793790442796-db200u qua MCP mới giữ model=claude-haiku-5-5 theo snapshot; model_execution ghi requested_model=request_wire_model=claude-haiku-5-5 và provider_reported_model=claude-haiku-4-5. Tra cứu lại SQLite giữ nguyên đầy đủ cặp giá trị, FAILED/worker_continues=false. Khóa và báo cáo mới đã được kiểm chứng live; nhãn phản hồi provider vẫn lệch nên chưa nghiệm thu thành công nội dung/cache Mwapi. Đã dùng đủ 3 lượt Mwapi; không gửi thêm hoặc tự đồng nhất hai model khác nhau.
