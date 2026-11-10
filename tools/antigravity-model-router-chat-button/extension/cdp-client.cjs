const http = require('node:http');

/**
 * @typedef {object} CdpClient
 * @property {boolean} closed Whether the socket is closed.
 * @property {(method: string, params?: object) => Promise<any>} call Bounded JSON-RPC.
 * @property {(listener: (event: object) => void) => void} onEvent Subscribe to events.
 * @property {() => void} close Reject pending requests and release the socket.
 */

/**
 * Discover renderer targets on the configured loopback port.
 * Timeout: 1.5 seconds; response cap: 2 MiB.
 * @param {number} port
 * @returns {Promise<object[]>}
 */
function listTargets(port) {
  return new Promise((resolve, reject) => {
    const request = http.get({ host: '127.0.0.1', port, path: '/json/list' }, response => {
      if (response.statusCode !== 200) {
        response.resume();
        reject(new Error(`CDP discovery returned HTTP ${response.statusCode}.`));
        return;
      }
      const chunks = [];
      let length = 0;
      response.on('data', chunk => {
        length += chunk.length;
        if (length > 2 * 1024 * 1024) request.destroy(new Error('CDP discovery response too large.'));
        else chunks.push(chunk);
      });
      response.on('error', reject);
      response.on('end', () => {
        try {
          const targets = JSON.parse(Buffer.concat(chunks).toString('utf8'));
          if (!Array.isArray(targets)) throw new Error('Invalid CDP target list.');
          resolve(targets);
        } catch (error) { reject(error); }
      });
    });
    request.setTimeout(1500, () => request.destroy(new Error('CDP discovery timed out.')));
    request.on('error', reject);
  });
}

/**
 * Connect to local CDP with a 2-second handshake and 3-second request timeout.
 * @param {string} url Loopback websocket URL from discovery.
 * @param {number} port Expected port.
 * @param {typeof WebSocket} [WebSocketClass] Injectable transport for offline checks.
 * @returns {Promise<CdpClient>}
 */
function connect(url, port, WebSocketClass = globalThis.WebSocket) {
  const parsed = new URL(url);
  if (parsed.protocol !== 'ws:' || !['127.0.0.1', 'localhost'].includes(parsed.hostname) ||
      Number(parsed.port) !== port || parsed.username || parsed.password) {
    return Promise.reject(new Error('Only the configured loopback CDP endpoint is allowed.'));
  }
  if (!WebSocketClass) return Promise.reject(new Error('This extension host needs Node.js 22+ WebSocket support.'));
  return new Promise((resolve, reject) => {
    const socket = new WebSocketClass(url);
    const pending = new Map();
    const listeners = new Set();
    let counter = 0;
    let opened = false;
    let closed = false;
    const openTimer = setTimeout(() => { reject(new Error('CDP connection timed out.')); socket.close(); }, 2000);
    openTimer.unref?.();
    const fail = error => {
      clearTimeout(openTimer);
      closed = true;
      if (!opened) reject(error);
      for (const entry of pending.values()) { clearTimeout(entry.timer); entry.reject(error); }
      pending.clear();
    };
    socket.addEventListener('error', () => fail(new Error('CDP socket error.')));
    socket.addEventListener('close', () => fail(new Error('CDP connection closed.')));
    socket.addEventListener('message', event => {
      let message;
      try { message = JSON.parse(String(event.data)); } catch { return; }
      if (message.id !== undefined) {
        const entry = pending.get(message.id);
        if (!entry) return;
        clearTimeout(entry.timer);
        pending.delete(message.id);
        if (message.error) entry.reject(new Error(message.error.message || 'CDP request failed.'));
        else entry.resolve(message.result);
      } else {
        for (const listener of listeners) {
          try { listener(message); } catch { /* A renderer event must not crash the host. */ }
        }
      }
    });
    socket.addEventListener('open', () => {
      if (closed) { socket.close(); return; }
      opened = true;
      clearTimeout(openTimer);
      resolve({
        get closed() { return closed; },
        onEvent(listener) { listeners.add(listener); },
        call(method, params = {}) {
          if (closed) return Promise.reject(new Error('CDP connection is closed.'));
          return new Promise((done, failed) => {
            const id = ++counter;
            const timer = setTimeout(() => {
              pending.delete(id);
              failed(new Error(`CDP ${method} timed out.`));
            }, 3000);
            timer.unref?.();
            pending.set(id, { resolve: done, reject: failed, timer });
            try { socket.send(JSON.stringify({ id, method, params })); }
            catch (error) { clearTimeout(timer); pending.delete(id); failed(error); }
          });
        },
        close() { fail(new Error('CDP disposed.')); listeners.clear(); socket.close(); }
      });
    });
  });
}

module.exports = { listTargets, connect };
