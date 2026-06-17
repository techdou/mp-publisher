/**
 * IndexedDB 封装 —— 模版库 + 草稿
 * 沿用 HVE 风格：window.MPP_X = (function(){ ... return {...}; })() IIFE 模块
 *
 * 两个对象仓库（object store）：
 *   - templates : 模版库（内置 + 克隆 + 手工）
 *   - drafts    : 渲染器输入草稿（自动保存）
 *
 * 关键设计：读写请求的 resolve 由 IDBRequest.onsuccess 决定，
 * 而不是事务 oncomplete（事务完成 ≠ 拿到请求结果）。
 */
window.MPP_DB = (function () {
  const DB_NAME = 'mp-publisher';
  const DB_VERSION = 1;
  const STORE_TEMPLATES = 'templates';
  const STORE_DRAFTS = 'drafts';

  let _db = null;
  let _opening = null;

  /** 打开/升级数据库，返回 Promise<IDBDatabase>。并发调用复用同一个 opening promise。 */
  function open() {
    if (_db) return Promise.resolve(_db);
    if (_opening) return _opening;
    _opening = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains(STORE_TEMPLATES)) {
          const s = db.createObjectStore(STORE_TEMPLATES, { keyPath: 'id' });
          s.createIndex('source', 'source', { unique: false });
          s.createIndex('createdAt', 'createdAt', { unique: false });
        }
        if (!db.objectStoreNames.contains(STORE_DRAFTS)) {
          db.createObjectStore(STORE_DRAFTS, { keyPath: 'key' });
        }
      };
      req.onsuccess = (e) => { _db = e.target.result; _opening = null; resolve(_db); };
      req.onerror = (e) => { _opening = null; reject(e.target.error); };
    });
    return _opening;
  }

  /**
   * 在事务上跑一个会返回 IDBRequest 的操作，返回该 request 的结果 Promise。
   * 用于 get/put/delete 等单请求操作 —— 结果由 request.onsuccess 决定。
   */
  function request(storeName, mode, fn) {
    return open().then((db) => new Promise((resolve, reject) => {
      let tx, store, req;
      try {
        tx = db.transaction(storeName, mode);
        store = tx.objectStore(storeName);
        req = fn(store);
      } catch (err) {
        return reject(err);
      }
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
      // 事务错误也 reject（abort 时 request 可能没触发 onerror）
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    }));
  }

  /**
   * 写操作（put/delete/clear）：不关心返回值，等事务 oncomplete。
   */
  function writeTx(storeName, fn) {
    return open().then((db) => new Promise((resolve, reject) => {
      let tx, store;
      try {
        tx = db.transaction(storeName, 'readwrite');
        store = tx.objectStore(storeName);
        fn(store);
      } catch (err) {
        return reject(err);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    }));
  }

  // ---- 模版 API ----

  /** 新增或更新模版 */
  function putTemplate(tpl) {
    return writeTx(STORE_TEMPLATES, (store) => { store.put(tpl); });
  }

  /** 按 id 取模版（resolve 出实际记录，不是 Promise） */
  function getTemplate(id) {
    return request(STORE_TEMPLATES, 'readonly', (store) => store.get(id));
  }

  /** 列出全部模版（按 createdAt 降序） */
  function listTemplates() {
    return request(STORE_TEMPLATES, 'readonly', (store) => store.getAll()).then((arr) => {
      return (arr || []).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    });
  }

  /** 删除模版 */
  function deleteTemplate(id) {
    return writeTx(STORE_TEMPLATES, (store) => { store.delete(id); });
  }

  /** 清空模版（调试用） */
  function clearTemplates() {
    return writeTx(STORE_TEMPLATES, (store) => { store.clear(); });
  }

  // ---- 草稿 API ----

  function setDraft(key, value) {
    return writeTx(STORE_DRAFTS, (store) => {
      store.put({ key, value, updatedAt: Date.now() });
    });
  }

  /** 按 key 取草稿（resolve 出 value 字段，不存在则 null） */
  function getDraft(key) {
    return request(STORE_DRAFTS, 'readonly', (store) => store.get(key)).then((r) => r ? r.value : null);
  }

  function deleteDraft(key) {
    return writeTx(STORE_DRAFTS, (store) => { store.delete(key); });
  }

  return {
    open,
    putTemplate,
    getTemplate,
    listTemplates,
    deleteTemplate,
    clearTemplates,
    setDraft,
    getDraft,
    deleteDraft
  };
})();
