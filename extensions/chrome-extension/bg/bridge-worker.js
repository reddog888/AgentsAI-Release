/**
 * @module BridgeWorkerFacade
 * @description Facade điều phối trung tâm của Extension Bridge Worker.
 * Tập hợp và tái xuất khẩu toàn bộ các module chức năng chuyên biệt trong thư mục `./worker/`:
 * 
 * - {@link inTabChatGptExecutor}: Executor chạy trong ngữ cảnh isolated world của tab chatgpt.com (`./worker/tab-executor.js`)
 * - {@link executeChatGptWebInTab}: Điều phối ủy quyền thực thi tác vụ trên tab Chrome (`./worker/task-dispatcher.js`)
 * - {@link pollBridgeLoop}, {@link startBridgeWorker}, {@link stopBridgeWorker}: Vòng lặp long-polling nhận task (`./worker/bridge-poller.js`)
 * - {@link sendBridgeCompleteWithRetry}: Gửi kết quả hoàn tất về Fastify server với retry (`./worker/bridge-sender.js`)
 * - {@link isChatGPTUrl}, {@link jwtEmailFromToken}, {@link getTabLoginEmail}: Tiện ích URL và danh tính tab (`./worker/tab-utils.js`)
 * 
 * Tuân thủ nghiêm ngặt tiêu chuẩn kiến trúc Modularity & Separation of Concerns (SoC) của AgentsFullAI.
 * Patch F1: Work Mode guard chưa bật trong executor; không coi nhãn comment là bằng chứng enforcement.
 */

export { inTabChatGptExecutor } from './worker/tab-executor.js';
export { executeChatGptWebInTab } from './worker/task-dispatcher.js';
export { pollBridgeLoop, startBridgeWorker, stopBridgeWorker } from './worker/bridge-poller.js';
export { sendBridgeCompleteWithRetry } from './worker/bridge-sender.js';
export { isChatGPTUrl, jwtEmailFromToken, getTabLoginEmail } from './worker/tab-utils.js';