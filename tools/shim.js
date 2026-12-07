/* Green Com hosted bridge: gives the app the same db / user / downloads / sample interfaces it had,
   backed by this server's API. Polls for changes every 15 seconds and right after every save. */
(function () {
  "use strict";
  var B = window.GC_BOOT || {}, BASE = (B.base || "/").replace(/\/?$/, "/");
  function api(path, opts) {
    opts = opts || {};
    var headers = { "Content-Type": "application/json", "X-CSRF": B.csrf };
    return fetch(BASE + path, { method: opts.method || "GET", credentials: "same-origin", headers: headers, body: opts.body, signal: opts.signal })
      .then(function (r) {
        if (r.status === 401) { location.href = BASE + "login.php?expired=1"; throw { code: "session_expired", message: "Signed out" }; }
        return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) throw { code: j.code || "unavailable", message: j.error || r.statusText }; return j; });
      });
  }
  /* ---------- data ---------- */
  var cache = {}, subs = [], since = 0, primed = false, syncing = null, again = false;
  var META = { fromCache: false, hasPendingWrites: false };
  function collSnap(c) { var m = cache[c] || {}; var docs = Object.keys(m).map(function (id) { return { id: id, exists: true, data: function () { return m[id]; }, metadata: META }; }); return { docs: docs, size: docs.length, empty: !docs.length, metadata: META, docChanges: function () { return []; } }; }
  function docSnap(c, id) { var d = (cache[c] || {})[id]; return { id: id, exists: !!d, data: function () { return d; }, metadata: META }; }
  function deliver(s) { try { s.next(s.id == null ? collSnap(s.coll) : docSnap(s.coll, s.id)); } catch (e) { console.error(e); } }
  function notify(colls) { subs.forEach(function (s) { if (colls === true || colls[s.coll]) deliver(s); }); }
  function sync() {
    if (syncing) { again = true; return syncing; }
    syncing = api("api/sync.php?since=" + since).then(function (j) {
      var changed = {};
      (j.changes || []).forEach(function (ch) {
        var m = cache[ch.c] = cache[ch.c] || {};
        if (ch.del) { if (ch.id in m) { delete m[ch.id]; changed[ch.c] = 1; } return; }
        var next = Array.isArray(ch.data) ? {} : ch.data;
        if (!(ch.id in m) || JSON.stringify(m[ch.id]) !== JSON.stringify(next)) { m[ch.id] = next; changed[ch.c] = 1; }
      });
      since = j.now;
      if (!primed) { primed = true; notify(true); } else if (Object.keys(changed).length) notify(changed);
    }).catch(function (e) { if (!primed) { primed = true; notify(true); } if (e && e.code !== "session_expired") console.warn("sync", e); })
      .then(function () { syncing = null; if (again) { again = false; sync(); } });
    return syncing;
  }
  function split(path) { var p = path.split("/"); return { coll: p[0], id: p[1] }; }
  function merge(a, b) { var o = Object.assign({}, a || {}); Object.keys(b).forEach(function (k) { var v = b[k]; o[k] = (v && typeof v === "object" && !Array.isArray(v) && o[k] && typeof o[k] === "object" && !Array.isArray(o[k])) ? merge(o[k], v) : v; }); return o; }
  function write(op, coll, id, data) {
    return api("api/write.php", { method: "POST", body: JSON.stringify({ op: op, path: coll + "/" + id, data: data }) }).then(function (j) {
      var m = cache[coll] = cache[coll] || {};
      if (op === "delete") delete m[id]; else if (op === "update") m[id] = merge(m[id], data); else m[id] = (j && j.data) || data;
      var c = {}; c[coll] = 1; notify(c);
      setTimeout(sync, 250);
    }).catch(function (e) { throw { code: e.code === "session_expired" ? e.code : "invalid_argument", message: e.message || "Not saved" }; });
  }
  function docRef(coll, id) {
    return {
      id: id, path: coll + "/" + id,
      get: function () { return (primed ? Promise.resolve() : sync()).then(function () { return docSnap(coll, id); }); },
      set: function (d) { return write("set", coll, id, d); },
      update: function (d) { return write("update", coll, id, d); },
      delete: function () { return write("delete", coll, id, null); },
      onSnapshot: function (next, err) { var s = { coll: coll, id: id, next: next, err: err }; subs.push(s); if (primed) setTimeout(function () { deliver(s); }, 0); return function () { subs = subs.filter(function (x) { return x !== s; }); }; },
      collection: function () { throw new TypeError("Nested collections are not used here"); }
    };
  }
  function collRef(coll) {
    return {
      path: coll,
      doc: function (id) { return docRef(coll, id || ("x" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7))); },
      add: function (d) { var r = this.doc(); return r.set(d).then(function () { return r; }); },
      get: function () { return (primed ? Promise.resolve() : sync()).then(function () { return collSnap(coll); }); },
      onSnapshot: function (next, err) { var s = { coll: coll, id: null, next: next, err: err }; subs.push(s); if (primed) setTimeout(function () { deliver(s); }, 0); return function () { subs = subs.filter(function (x) { return x !== s; }); }; },
      where: function () { return this; }, orderBy: function () { return this; }, limit: function () { return this; }
    };
  }
  var db = { collection: function (p) { return collRef(split(p).coll); }, doc: function (p) { var s = split(p); return docRef(s.coll, s.id); } };
  sync();
  setInterval(function () { if (!document.hidden) sync(); }, 15000);
  document.addEventListener("visibilitychange", function () { if (!document.hidden) sync(); });

  /* ---------- user ---------- */
  var me = { id: B.id, name: B.name, email: B.email, avatarUrl: "", color: "#1e6041", isOwner: !!B.sysadmin, canEdit: !!B.money };
  var user = { me: function () { return Promise.resolve(me); }, id: function () { return Promise.resolve(B.id); }, isOwner: function () { return Promise.resolve(!!B.sysadmin); }, canEdit: function () { return Promise.resolve(!!B.money); }, can: function () { return Promise.resolve(null); }, profiles: function () { return Promise.resolve({}); }, search: function () { return Promise.resolve([]); }, name: function () { return Promise.resolve(B.name); } };

  /* ---------- downloads ---------- */
  var downloads = { save: function (o) { var blob = o.data instanceof Blob ? o.data : new Blob([o.data]); var a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = o.filename; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1500); return Promise.resolve({ status: "saved" }); } };

  /* ---------- Claude (server-side, optional) ---------- */
  function ask(input, opts) {
    opts = opts || {};
    if (opts.signal && opts.signal.aborted) return Promise.reject({ code: "cancelled" });
    var ctl = new AbortController();
    if (opts.signal) opts.signal.addEventListener("abort", function () { ctl.abort(); });
    return api("api/ai.php", { method: "POST", signal: ctl.signal, body: JSON.stringify({ input: input, tier: opts.modelTier || "default" }) })
      .then(function (j) { if (opts.onText) opts.onText({ text: j.text, delta: j.text }); return j; })
      .catch(function (e) { if (e && e.name === "AbortError") throw { code: "cancelled" }; throw e; });
  }
  function parseJson(text) {
    try { return JSON.parse(text); } catch (e) {}
    var f = text.match(/```(?:json)?\s*([\s\S]*?)```/); if (f) { try { return JSON.parse(f[1]); } catch (e) {} }
    var a = text.search(/[\[{]/), z = Math.max(text.lastIndexOf("}"), text.lastIndexOf("]"));
    if (a >= 0 && z > a) { try { return JSON.parse(text.slice(a, z + 1)); } catch (e) {} }
    throw { code: "invalid_json", text: text };
  }
  var sample = null;
  if (B.ai) {
    sample = function (input, opts) { return ask(input, opts).then(function (j) { return { text: j.text, truncated: !!j.truncated, modelTierApplied: "default" }; }); };
    sample.json = function (input, opts) { return ask(input, opts).then(function (j) { return parseJson(j.text); }); };
    sample.limits = function () { return Promise.resolve({ maxPromptBytes: 262144 }); };
  }
  var caps = { db: db, user: user, downloads: downloads, sample: sample };
  window.claude = { use: function (n) { return Promise.resolve(caps[n] || null); } };
  window.GC = { api: api, sync: sync };
})();
