/**
 * Agents AI Local — Models & Reasoning Configuration Utilities & Storage Service
 * Quản lý registry model của người dùng qua REST API SQLite (/api/models) và đồng bộ bộ nhớ đệm RAM.
 */
(() => {
  'use strict';

  const REGISTRY_STORAGE_KEY = 'agents_ai_model_registry';

  const DEFAULT_REGISTRY = {
    openai: {
      name: 'OpenAI',
      supportReasoning: true,
      models: [
        { id: 'auto', name: 'Mặc định (Auto)', builtin: true }
      ]
    },
    claude: {
      name: 'Claude',
      supportReasoning: true,
      models: [
        { id: 'auto', name: 'Mặc định (Auto)', builtin: true }
      ]
    },
    gemini: {
      name: 'Gemini',
      supportReasoning: true,
      models: [
        { id: 'auto', name: 'Mặc định (Auto)', builtin: true }
      ]
    }
  };

  const EFFORT_LEVELS = {
    1: { level: 1, key: 'none', text: 'Tối thiểu', fill: '0%', tierClass: 'tier-badge-free' },
    2: { level: 2, key: 'low', text: 'Nhẹ', fill: '20%', tierClass: 'tier-badge-go' },
    3: { level: 3, key: 'medium', text: 'Vừa', fill: '40%', tierClass: 'tier-badge-plus' },
    4: { level: 4, key: 'high', text: 'Cao', fill: '60%', tierClass: 'tier-badge-pro' },
    5: { level: 5, key: 'xhigh', text: 'Rất cao', fill: '80%', tierClass: 'tier-badge-k12' },
    6: { level: 6, key: 'max', text: 'Tối đa', fill: '100%', tierClass: 'tier-badge-ultra' }
  };

  /**
   * Chuẩn hóa loại bỏ hậu tố legacy `-wm` nếu có
   */
  function normalizeLegacyModelId(rawId) {
    if (!rawId) return 'auto';
    let id = String(rawId).trim();
    if (id.toLowerCase().endsWith('-wm')) {
      id = id.slice(0, -3);
    }
    return id;
  }

  /**
   * Dự phòng tên hiển thị nếu người dùng để trống ô Tên
   */
  function formatModelName(modelId) {
    if (!modelId) return '';
    const norm = normalizeLegacyModelId(modelId);
    if (norm === 'auto') return 'Mặc định (Auto)';
    return String(modelId).trim();
  }

  /** Convert server metadata once for initial load and mutation ACKs.
   * @param {Object} model Complete server model, optionally merged with an existing entry.
   * @returns {Object} Browser model preserving transports, aliases and CAS timestamp.
   * @note This is a presentation mapping, never a provider capability inference.
   */
  function toClientModel(model) {
    return {
      ...model, builtin: Boolean(model.is_builtin), supportsReasoning: Boolean(model.supports_reasoning),
      defaultEffort: model.default_effort
    };
  }

  // Remote in-memory catalog synced from SQLite REST API
  let remoteCatalog = null;
  let isMigrating = false;

  async function syncRemoteCatalog(options = {}) {
    try {
      const force = Boolean(options?.force);
      const data = window.fetchAPI
        ? await window.fetchAPI('/api/models', {}, { force })
        : await fetch('/api/models').then(r => (r.ok ? r.json() : null));
      if (data && data.ok && Array.isArray(data.models)) {
        const grouped = {
          openai: { name: 'OpenAI', models: [] },
          claude: { name: 'Claude', models: [] },
          gemini: { name: 'Gemini', models: [] }
        };
        for (const m of data.models) {
          if (grouped[m.provider]) {
            grouped[m.provider].models.push(toClientModel(m));
          }
        }
        remoteCatalog = grouped;

        // Perform one-time idempotent migration from localStorage if exists
        if (data.user_catalog_only) {
          const legacy = localStorage.getItem(REGISTRY_STORAGE_KEY);
          if (legacy) {
            localStorage.setItem(REGISTRY_STORAGE_KEY + '_backup', legacy);
            localStorage.removeItem(REGISTRY_STORAGE_KEY);
          }
        } else if (!isMigrating) {
          isMigrating = true;
          migrateLegacyLocalStorage(data.models)
            .catch(e => console.warn('[Migration Warning]:', e))
            .finally(() => { isMigrating = false; });
        }

        return remoteCatalog;
      }
    } catch (e) {
      console.warn('[ModelRegistry] Lỗi nạp catalog từ API:', e);
    }
    return null;
  }

  // Idempotent On-Access Migration from legacy localStorage to SQLite with Data Loss Protection
  async function migrateLegacyLocalStorage(existingServerModels = []) {
    try {
      const raw = localStorage.getItem(REGISTRY_STORAGE_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw);
      if (!saved || typeof saved !== 'object') return;
      const serverSet = new Set((Array.isArray(existingServerModels) ? existingServerModels : []).map(m => `${m.provider}:${m.id.toLowerCase()}`));

      let hasFailures = false;
      let changed = false;
      const updatedSaved = { ...saved };

      for (const prov of ['openai', 'claude', 'gemini']) {
        if (saved[prov] && Array.isArray(saved[prov].models)) {
          const remainingModels = [];

          for (const m of saved[prov].models) {
            const cleanId = normalizeLegacyModelId(m?.id || '').toLowerCase();
            if (!cleanId || cleanId === 'auto' || m?.builtin) continue;
            const key = `${prov}:${cleanId}`;

            if (serverSet.has(key)) {
              // Already exists on server -> successfully saved, omit from remaining
              continue;
            }

            try {
              const res = await fetch(`/api/models/${prov}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  id: cleanId,
                  name: m.name || formatModelName(cleanId)
                })
              });

              const data = await res.json().catch(() => ({}));
              if (res.ok) {
                // Backend confirmed success
                serverSet.add(key);
                changed = true;
              } else if (res.status === 409) {
                const check = await fetch('/api/models?provider=' + encodeURIComponent(prov));
                const current = check.ok ? await check.json() : null;
                if (current?.ok && current.models?.some(item => item.provider === prov && item.id.toLowerCase() === cleanId)) serverSet.add(key);
                else { hasFailures = true; remainingModels.push(m); }
              } else {
                hasFailures = true;
                remainingModels.push(m);
                console.warn(`[ModelRegistry Migration Warning] Thất bại khi lưu model "${cleanId}" của ${prov}: HTTP ${res.status} - ${data?.error || 'Conflict'}`);
              }
            } catch (netErr) {
              hasFailures = true;
              remainingModels.push(m);
              console.warn(`[ModelRegistry Migration Warning] Lỗi kết nối khi migrate model "${cleanId}" của ${prov}:`, netErr);
            }
          }

          if (remainingModels.length > 0) {
            updatedSaved[prov] = {
              ...saved[prov],
              models: remainingModels
            };
          } else {
            delete updatedSaved[prov];
          }
        }
      }

      // Safe prune: Chỉ xóa hoàn toàn khỏi localStorage nếu 100% mục thành công
      if (!hasFailures) {
        localStorage.removeItem(REGISTRY_STORAGE_KEY);
      } else {
        localStorage.setItem(REGISTRY_STORAGE_KEY, JSON.stringify(updatedSaved));
        console.warn('[ModelRegistry Migration Warning] Một số model chưa được backend xác nhận lưu thành công đã được giữ lại trong localStorage.');
      }

      if (changed) window.invalidateApiCache?.('/api/models');
      await syncRemoteCatalog();
    } catch (err) {
      console.warn('[ModelRegistry] Migration error:', err);
    }
  }

  // Background catalog initialization
  if (typeof window !== 'undefined' && window.fetch) {
    syncRemoteCatalog();
  }

  // Model Registry Service
  const ModelRegistry = {
    syncRemote: syncRemoteCatalog,

    load() {
      if (remoteCatalog) return remoteCatalog;
      try {
        const raw = localStorage.getItem(REGISTRY_STORAGE_KEY);
        if (raw) {
          const saved = JSON.parse(raw);
          const merged = { ...DEFAULT_REGISTRY };
          for (const prov of Object.keys(DEFAULT_REGISTRY)) {
            if (saved[prov] && Array.isArray(saved[prov].models)) {
              const customModels = [];
              const seen = new Set();

              for (const m of saved[prov].models) {
                if (m.id === 'auto' || m.builtin) continue;
                const cleanId = normalizeLegacyModelId(m.id);
                if (!cleanId || seen.has(cleanId.toLowerCase())) continue;

                seen.add(cleanId.toLowerCase());
                customModels.push({
                  id: cleanId,
                  name: m.name ? normalizeLegacyModelId(m.name) : formatModelName(cleanId),
                  builtin: false
                });
              }

              merged[prov] = {
                ...DEFAULT_REGISTRY[prov],
                models: [
                  ...DEFAULT_REGISTRY[prov].models,
                  ...customModels
                ]
              };
            }
          }
          return merged;
        }
      } catch (e) {
        console.warn('Lỗi khi nạp Model Registry:', e);
      }
      return JSON.parse(JSON.stringify(DEFAULT_REGISTRY));
    },

    save(registry) {
      try {
        localStorage.setItem(REGISTRY_STORAGE_KEY, JSON.stringify(registry));
      } catch (e) {
        console.warn('Không thể lưu Model Registry:', e);
      }
    },

    getModels(provider) {
      if (remoteCatalog && remoteCatalog[provider]?.models) {
        return remoteCatalog[provider].models;
      }
      const reg = this.load();
      return (reg[provider] && reg[provider].models) ? reg[provider].models : (DEFAULT_REGISTRY[provider]?.models || []);
    },

    hasModel(provider, modelId) {
      const cleanId = normalizeLegacyModelId(modelId);
      if (!cleanId || cleanId === 'auto') return true;
      const list = this.getModels(provider);
      return list.some(m => m.id.toLowerCase() === cleanId.toLowerCase());
    },

    getModel(provider, modelId) {
      const normId = normalizeLegacyModelId(modelId);
      const list = this.getModels(provider);
      return list.find(m => m.id.toLowerCase() === normId.toLowerCase()) || {
        id: normId,
        name: formatModelName(normId),
        builtin: false
      };
    },

    async add(provider, modelId, modelName, options = {}) {
      const cleanId = normalizeLegacyModelId(modelId);
      if (!cleanId) return { success: false, error: 'Mã model không hợp lệ.' };

      try {
        const res = await fetch(`/api/models/${provider}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...options, id: cleanId, name: modelName || formatModelName(cleanId) })
        });

        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.ok) {
          // Nếu model đã tồn tại (409) trên SQLite, lập tức đồng bộ lại catalog để model xuất hiện trên UI
          if (res.status === 409) {
            await syncRemoteCatalog();
          }
          return { success: false, error: data.error || `HTTP ${res.status}`, status: res.status, alreadyExisted: res.status === 409 };
        }

        // Đồng bộ bảo đảm: luôn cập nhật remoteCatalog sau khi backend xác nhận
        window.invalidateApiCache?.('/api/models');
        if (!remoteCatalog || !remoteCatalog[provider]) {
          await syncRemoteCatalog();
        } else {
          const idx = remoteCatalog[provider].models.findIndex(m => m.id.toLowerCase() === cleanId.toLowerCase());
          const newEntry = toClientModel(data.model);
          if (idx !== -1) {
            remoteCatalog[provider].models[idx] = newEntry;
          } else {
            remoteCatalog[provider].models.push(newEntry);
          }
        }

        return { success: true, modelId: cleanId, model: data.model };
      } catch (err) {
        return { success: false, error: err.message || 'Lỗi mạng khi thêm model.' };
      }
    },

    async update(provider, oldId, newId, newName, options = {}) {
      const cleanOld = normalizeLegacyModelId(oldId).toLowerCase();
      const cleanNew = normalizeLegacyModelId(newId).toLowerCase();
      if (cleanOld === 'auto' || cleanNew === 'auto') return { success: false, error: 'Không thể chỉnh sửa chế độ Mặc định (Auto).' };
      if (!cleanNew) return { success: false, error: 'Mã model mới không hợp lệ.' };

      try {
        const res = await fetch(`/api/models/${provider}/${encodeURIComponent(cleanOld)}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...options, id: cleanNew, name: newName || formatModelName(cleanNew), expected_updated_at: this.getModel(provider, cleanOld).updated_at })
        });

        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.ok) {
          return { success: false, error: data.error || `HTTP ${res.status}` };
        }

        window.invalidateApiCache?.('/api/models');
        // Cập nhật remoteCatalog trong RAM hoặc đồng bộ lại từ backend
        if (!remoteCatalog || !remoteCatalog[provider]) {
          await syncRemoteCatalog();
        } else {
          const provData = remoteCatalog[provider];
          const idx = provData.models.findIndex(m => m.id.toLowerCase() === cleanOld.toLowerCase());
          if (idx !== -1) {
            Object.assign(provData.models[idx], toClientModel({ ...provData.models[idx], ...data.model }), { id: cleanNew, name: newName || formatModelName(cleanNew) });
          }
        }

        return { success: true, modelId: cleanNew };
      } catch (err) {
        return { success: false, error: err.message || 'Lỗi mạng khi cập nhật model.' };
      }
    },

    async remove(provider, modelId) {
      const cleanId = normalizeLegacyModelId(modelId).toLowerCase();
      if (cleanId === 'auto') return { success: false, error: 'Không thể xóa chế độ Auto.' };

      try {
        const res = await fetch(`/api/models/${provider}/${encodeURIComponent(cleanId)}`, {
          method: 'DELETE',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ expected_updated_at: this.getModel(provider, cleanId).updated_at })
        });

        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.ok) {
          return { success: false, error: data.error || `HTTP ${res.status}` };
        }

        window.invalidateApiCache?.('/api/models');
        // Cập nhật remoteCatalog trong RAM hoặc đồng bộ lại từ backend
        if (!remoteCatalog || !remoteCatalog[provider]) {
          await syncRemoteCatalog();
        } else {
          remoteCatalog[provider].models = remoteCatalog[provider].models.filter(m => m.id.toLowerCase() !== cleanId.toLowerCase());
        }

        return { success: true, deleted_id: cleanId };
      } catch (err) {
        return { success: false, error: err.message || 'Lỗi mạng khi xóa model.' };
      }
    }
  };

  /**
   * Storage Key theo Provider (một cấu hình duy nhất cho toàn bộ tài khoản của AI)
   */
  function getStorageConfigKey(provider) {
    return `agents_ai_model_config_${provider}`;
  }

  /**
   * Nạp cấu hình Model đang kích hoạt cấp Provider
   */
  function loadActiveConfig(provider) {
    try {
      const rawProv = localStorage.getItem(getStorageConfigKey(provider));
      if (rawProv) {
        const cfg = JSON.parse(rawProv);
        if (cfg && typeof cfg === 'object') {
          cfg.modelId = normalizeLegacyModelId(cfg.modelId || 'auto');
          cfg.reasoningStep = parseInt(cfg.reasoningStep, 10) || 3;
          return cfg;
        }
      }
    } catch (e) {
      console.warn('[ModelConfig] Lỗi nạp cấu hình active model:', e);
    }

    return {
      provider,
      strategy: 'auto',
      modelId: 'auto',
      reasoningStep: 3
    };
  }

  /**
   * Lưu cấu hình Model cấp Provider (áp dụng cho toàn bộ tài khoản của AI)
   */
  async function saveActiveConfig(provider, cfg) {
    try {
      const cleanCfg = {
        provider,
        strategy: cfg?.modelId === 'auto' ? 'auto' : 'custom',
        modelId: normalizeLegacyModelId(cfg?.modelId || 'auto'),
        reasoningStep: Math.min(6, Math.max(1, parseInt(cfg?.reasoningStep, 10) || 3)),
        updatedAt: new Date().toISOString()
      };

      // Đồng bộ trực tiếp về SQLite system_state trên backend server với Network ACK
      const res = await fetch('/api/accounts/model-config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider,
          config: cleanCfg
        })
      });

      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(errJson.error || `HTTP ${res.status}`);
      }

      const data = await res.json();
      if (!data?.success) {
        throw new Error(data?.error || 'Lưu thất bại trên máy chủ.');
      }

      const finalConfig = data.config || cleanCfg;

      try {
        localStorage.setItem(getStorageConfigKey(provider), JSON.stringify(finalConfig));
      } catch (storageErr) {
        console.warn('[ModelConfig] SQLite đã lưu thành công nhưng không thể ghi cache localStorage:', storageErr);
      }

      window.dispatchEvent(new CustomEvent('AGENTS_AI_MODEL_CONFIG_CHANGED', {
        detail: { provider, config: finalConfig }
      }));
      return true;
    } catch (e) {
      console.warn('[ModelConfig] Không thể lưu cấu hình Model:', e);
      throw e;
    }
  }

  // Export globally
  window.DEFAULT_REGISTRY = DEFAULT_REGISTRY;
  window.EFFORT_LEVELS = EFFORT_LEVELS;
  window.normalizeLegacyModelId = normalizeLegacyModelId;
  window.formatModelName = formatModelName;
  window.ModelRegistry = ModelRegistry;
  window.getStorageConfigKey = getStorageConfigKey;
  window.loadActiveConfig = loadActiveConfig;
  window.saveActiveConfig = saveActiveConfig;
  window.migrateLegacyLocalStorage = migrateLegacyLocalStorage;
})();
