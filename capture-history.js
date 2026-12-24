(() => {
  const DB_NAME = "zenvora-local-history";
  const DB_VERSION = 1;
  const STORE = "captures";

  function openDatabase() {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE)) {
          const store = db.createObjectStore(STORE, { keyPath: "id" });
          store.createIndex("createdAt", "createdAt");
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error("Local capture history is unavailable."));
    });
  }

  async function transaction(mode, operation) {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const store = tx.objectStore(STORE);
      let result;
      try { result = operation(store); } catch (error) { db.close(); reject(error); return; }
      tx.oncomplete = () => { db.close(); resolve(result); };
      tx.onerror = tx.onabort = () => { db.close(); reject(tx.error || new Error("Could not update local capture history.")); };
    });
  }

  async function save(record) {
    const value = { ...record, id: record.id || crypto.randomUUID(), createdAt: record.createdAt || Date.now(), updatedAt: Date.now() };
    await transaction("readwrite", store => store.put(value));
    return value.id;
  }

  async function get(id) {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      const request = db.transaction(STORE, "readonly").objectStore(STORE).get(id);
      request.onsuccess = () => { db.close(); resolve(request.result || null); };
      request.onerror = () => { db.close(); reject(request.error); };
    });
  }

  async function list() {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      const request = db.transaction(STORE, "readonly").objectStore(STORE).getAll();
      request.onsuccess = () => { db.close(); resolve(request.result.sort((a,b) => b.createdAt-a.createdAt)); };
      request.onerror = () => { db.close(); reject(request.error); };
    });
  }

  async function remove(id) { await transaction("readwrite", store => store.delete(id)); }
  async function clear() { await transaction("readwrite", store => store.clear()); }

  async function usage() {
    const records = await list();
    const bytes = records.reduce((sum, item) => sum + (item.image?.size || 0) + (item.thumbnail?.size || 0), 0);
    return { count: records.length, bytes };
  }

  globalThis.ZenvoraHistory = { save, get, list, remove, clear, usage };
})();
