// 데이터 레이어: 저장 방식을 바꾸려면(Supabase 등) 이 파일만 고치면 됩니다.
const DB = (() => {
  const open = new Promise((ok, no) => {
    const r = indexedDB.open('dot-diary', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error);
  });
  const run = async (mode, fn) => {
    const db = await open;
    return new Promise((ok, no) => {
      const t = db.transaction('kv', mode), req = fn(t.objectStore('kv'));
      t.oncomplete = () => ok(req.result);
      t.onerror = t.onabort = () => no(t.error);
    });
  };
  return {
    get: k => run('readonly', s => s.get(k)),
    keys: () => run('readonly', s => s.getAllKeys()),
    set: (k, v) => run('readwrite', s => s.put(v, k)),
    del: k => run('readwrite', s => s.delete(k))
  };
})();
