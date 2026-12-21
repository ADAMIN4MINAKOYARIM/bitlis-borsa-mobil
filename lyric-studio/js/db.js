// Cihazdaki veritabanı (IndexedDB). Parçalar ve beat dosyaları burada durur.
const DB = (() => {
  const NAME = "soz-studyosu";
  const VER = 1;
  let dbp = null;

  function open() {
    if (dbp) return dbp;
    dbp = new Promise((res, rej) => {
      const r = indexedDB.open(NAME, VER);
      r.onupgradeneeded = () => {
        const db = r.result;
        if (!db.objectStoreNames.contains("tracks")) db.createObjectStore("tracks", { keyPath: "id" });
        if (!db.objectStoreNames.contains("beats")) db.createObjectStore("beats", { keyPath: "id" });
      };
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
    return dbp;
  }

  async function tx(store, mode, fn) {
    const db = await open();
    return new Promise((res, rej) => {
      const t = db.transaction(store, mode);
      const s = t.objectStore(store);
      const out = fn(s);
      t.oncomplete = () => res(out && "result" in out ? out.result : undefined);
      t.onerror = () => rej(t.error);
    });
  }

  return {
    all: (store) => tx(store, "readonly", (s) => s.getAll()),
    get: (store, id) => tx(store, "readonly", (s) => s.get(id)),
    put: (store, obj) => tx(store, "readwrite", (s) => s.put(obj)),
    del: (store, id) => tx(store, "readwrite", (s) => s.delete(id)),
  };
})();

const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
