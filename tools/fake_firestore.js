// A small in-memory stand-in for the Firestore Admin SDK (only what firebase/functions/server.js uses).
// Values are deep-copied on write and read, like a real database.
'use strict';
module.exports = function fakeFirestore() {
  const docs = new Map(); // path -> data
  const stats = { reads: 0, writes: 0, deletes: 0, commits: 0 };
  let autoId = 0;
  const copy = (o) => JSON.parse(JSON.stringify(o));
  const snap = (path) => { stats.reads++; const d = docs.get(path); return { id: path.split('/').pop(), exists: !!d, data: () => (d ? copy(d) : undefined) }; };
  const docRef = (path) => ({ path, get: async () => snap(path), collection: (name) => colRef(path + '/' + name) });
  const colRef = (path) => {
    const q = { order: null, dir: 'asc', lim: 0 };
    const api = {
      path,
      doc: (id) => docRef(path + '/' + (id === undefined ? 'auto' + String(++autoId).padStart(9, '0') : id)),
      orderBy(f, dir) { const c = colRef(path); Object.assign(c._q, q, { order: f, dir: dir || 'asc' }); return c; },
      limit(n) { const c = colRef(path); Object.assign(c._q, q, { lim: n }); return c; },
      _q: q,
      async get() {
        const depth = path.split('/').length + 1;
        let list = [...docs.keys()].filter((k) => k.startsWith(path + '/') && k.split('/').length === depth).map(snap);
        if (api._q.order) { const f = api._q.order, s = api._q.dir === 'desc' ? -1 : 1; list.sort((a, b) => (a.data()[f] - b.data()[f]) * s); }
        if (api._q.lim) list = list.slice(0, api._q.lim);
        return { docs: list, size: list.length };
      },
    };
    return api;
  };
  const fs = {
    stats, docs,
    doc: (path) => docRef(path),
    collection: (name) => colRef(name),
    batch() {
      const ops = [];
      return {
        set(ref, data) { if (ops.length >= 500) throw new Error('batch too big'); ops.push(['set', ref.path, copy(data)]); },
        delete(ref) { ops.push(['del', ref.path]); },
        async commit() { stats.commits++; ops.forEach((o) => { if (o[0] === 'set') { stats.writes++; docs.set(o[1], o[2]); } else { stats.deletes++; docs.delete(o[1]); } }); },
      };
    },
  };
  return fs;
};
