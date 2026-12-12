// Conturi de jucător (Supabase Auth) și sincronizarea progresului.
// Funcționează „local first": jocul merge la fel fără cont, iar după intrarea în cont
// progresul (XP, insigne, recorduri, serii) se unește cu cel din cloud și se salvează.
(function () {
  'use strict';
  if (window.HM_CONT) return;
  var URL_ = 'https://apoaelqidmsfadypvfmf.supabase.co';
  var KEY_ = 'sb_publishable_7ce0hrSOgMHJMEiVdYomtg_KZ1kofQq';
  var LIB = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.116.0/dist/umd/supabase.js';
  var TOKEN_KEY = 'sb-apoaelqidmsfadypvfmf-auth-token';
  var SYNC = /^(hm-xp|hm-badges|hm-streak|hm-geoexp-best|hm-geo-days|hm-drum|hm-best-.+)$/;

  var st = { sb: null, user: null, profile: null, loading: null, applying: false, timer: 0, subs: [], recovery: false, syncing: false, last: 0, error: '' };

  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { st.applying = true; localStorage.setItem(k, v); } catch (e) {} finally { st.applying = false; } }
  function json(k, def) { try { var v = JSON.parse(lsGet(k)); return v === null || v === undefined ? def : v; } catch (e) { return def; } }
  function num(k) { var v = parseInt(lsGet(k), 10); return isNaN(v) || v < 0 ? 0 : v; }
  // Progresul local aparține unui singur cont (hm-owner). Pe un calculator folosit de mai mulți elevi,
  // progresul unui cont nu trebuie să ajungă în contul altuia.
  var WIPE_EXTRA = ['hm-owner', 'hm-role', 'hm-admin', 'hm-name'];
  function wipeLocal(keepProgress) {
    try {
      var del = [];
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        if (!keepProgress && SYNC.test(k)) del.push(k);
      }
      WIPE_EXTRA.forEach(function (k) { if (!keepProgress || k === 'hm-owner' || k === 'hm-role' || k === 'hm-admin') del.push(k); });
      st.applying = true;
      del.forEach(function (k) { localStorage.removeItem(k); });
    } catch (e) {} finally { st.applying = false; }
  }
  function emit() { st.subs.forEach(function (f) { try { f(api.state()); } catch (e) {} }); }

  // ---- snapshot local, unire, aplicare ----
  function collect() {
    var bests = {};
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        if (/^hm-best-/.test(k)) { var v = parseInt(localStorage.getItem(k), 10); if (!isNaN(v)) bests[k.slice(8)] = v; }
      }
    } catch (e) {}
    return { xp: num('hm-xp'), badges: json('hm-badges', []), bests: bests, streak: json('hm-streak', {}),
      extras: { geoBest: num('hm-geoexp-best'), geoDays: json('hm-geo-days', null), drum: json('hm-drum', null) } };
  }
  function later(a, b) {
    if (!a || !a.last) return b || a || {};
    if (!b || !b.last) return a;
    if (a.last !== b.last) return a.last > b.last ? a : b;
    return (a.n || 0) >= (b.n || 0) ? a : b;
  }
  function merge(a, b) {
    var badges = (Array.isArray(a.badges) ? a.badges : []).slice();
    (Array.isArray(b.badges) ? b.badges : []).forEach(function (x) { if (badges.indexOf(x) === -1) badges.push(x); });
    var bests = {}, k;
    for (k in (a.bests || {})) bests[k] = a.bests[k];
    for (k in (b.bests || {})) bests[k] = Math.max(bests[k] || 0, b.bests[k] || 0);
    var ea = a.extras || {}, eb = b.extras || {}, drum = null;
    if (ea.drum || eb.drum) {
      var da = ea.drum || {}, db = eb.drum || {}, best = {};
      var ba = da.best || {}, bb = db.best || {};
      for (k in ba) best[k] = ba[k];
      for (k in bb) best[k] = best[k] ? Math.min(best[k], bb[k]) : bb[k];
      drum = { played: Math.max(da.played || 0, db.played || 0), perfect: Math.max(da.perfect || 0, db.perfect || 0), best: best };
    }
    return { xp: Math.max(a.xp || 0, b.xp || 0), badges: badges, bests: bests, streak: later(a.streak, b.streak),
      extras: { geoBest: Math.max(ea.geoBest || 0, eb.geoBest || 0), geoDays: later(ea.geoDays, eb.geoDays) || null, drum: drum } };
  }
  function apply(m) {
    lsSet('hm-xp', String(m.xp));
    lsSet('hm-badges', JSON.stringify(m.badges));
    for (var k in m.bests) lsSet('hm-best-' + k, String(m.bests[k]));
    if (m.streak && m.streak.last) lsSet('hm-streak', JSON.stringify(m.streak));
    if (m.extras.geoBest) lsSet('hm-geoexp-best', String(m.extras.geoBest));
    if (m.extras.geoDays && m.extras.geoDays.last) lsSet('hm-geo-days', JSON.stringify(m.extras.geoDays));
    if (m.extras.drum) lsSet('hm-drum', JSON.stringify(m.extras.drum));
  }

  // ---- încărcarea bibliotecii și a sesiunii ----
  function handler(ev, session) {
    st.user = session ? session.user : null;
    try { var rl = st.user && st.user.user_metadata && st.user.user_metadata.role; if (rl) lsSet('hm-role', rl); } catch (e) {}
    if (ev === 'PASSWORD_RECOVERY') st.recovery = true;
    if (!session) { st.profile = null; }
    // Progresul local se șterge doar la ieșirea cerută de utilizator. La o deconectare involuntară
    // (sesiune expirată, „deconectare peste tot” de pe alt dispozitiv) poate exista progres nesalvat;
    // îl păstrăm, iar hm-owner împiedică amestecarea lui cu alt cont.
    if (ev === 'SIGNED_OUT') { if (st.userOut) wipeLocal(st.keepLocal); st.keepLocal = false; st.userOut = false; }
    emit();
    if (session && (ev === 'INITIAL_SESSION' || ev === 'SIGNED_IN')) setTimeout(sync, 0);
  }
  function load() {
    if (st.sb) return Promise.resolve(st.sb);
    if (st.loading) return st.loading;
    st.loading = new Promise(function (res, rej) {
      function ready() {
        try {
          st.sb = window.supabase.createClient(URL_, KEY_, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
          st.sb.auth.onAuthStateChange(handler);
          res(st.sb);
        } catch (e) { st.loading = null; rej(e); }
      }
      if (window.supabase) { ready(); return; }
      var s = document.createElement('script'); s.src = LIB; s.async = true;
      s.onload = ready; s.onerror = function () { st.loading = null; rej(new Error('lib')); };
      document.head.appendChild(s);
    });
    return st.loading;
  }

  // ---- sincronizare ----
  var PROFILE_COLS = 'id,username,public,xp,badges,bests,streak,extras,created_at,is_admin';
  function role() { var r = st.user && st.user.user_metadata && st.user.user_metadata.role; return r === 'profesor' ? 'profesor' : 'elev'; }
  function pull() {
    return st.sb.from('profiles').select(PROFILE_COLS).eq('id', st.user.id).maybeSingle().then(function (r) {
      if (r.error) throw r.error;
      if (r.data) return r.data;
      return new Promise(function (ok) { setTimeout(ok, 900); }).then(function () {
        return st.sb.from('profiles').select(PROFILE_COLS).eq('id', st.user.id).maybeSingle().then(function (r2) { if (r2.error) throw r2.error; return r2.data; });
      });
    });
  }
  function push(m) {
    return st.sb.from('profiles').update({ xp: m.xp, badges: m.badges, bests: m.bests, streak: m.streak, extras: m.extras })
      .eq('id', st.user.id).then(function (r) { if (r.error) throw r.error; st.last = Date.now(); st.error = ''; });
  }
  function sync() {
    if (!st.sb || !st.user || st.syncing) return Promise.resolve();
    st.syncing = true; emit();
    return pull().then(function (p) {
      if (!p) throw new Error('profil lipsă');
      p.account_type = role();   // sursa unică: user_metadata.role (trigger-ul din baza de date sincronizează profilul)
      st.profile = p;
      try { if (p && p.is_admin) lsSet('hm-admin', '1'); else localStorage.removeItem('hm-admin'); } catch (e) {}
      var owner = lsGet('hm-owner');
      if (owner && owner !== st.user.id) wipeLocal(false);   // progres rămas de la alt cont: nu se amestecă
      var m = merge(collect(), { xp: p.xp, badges: p.badges, bests: p.bests, streak: p.streak, extras: p.extras });
      apply(m);
      if (p.username) lsSet('hm-name', p.username);
      lsSet('hm-owner', st.user.id);
      return push(m);
    }).catch(function (e) { st.error = (e && e.message) || 'eroare'; }).then(function () { st.syncing = false; emit(); });
  }
  function schedule() {
    if (!st.user || !st.sb) return;
    clearTimeout(st.timer);
    st.timer = setTimeout(function () {
      if (!st.user) return;
      var m = collect(); push(m).catch(function (e) { st.error = (e && e.message) || 'eroare'; }).then(emit);
    }, 2500);
  }
  try {
    var orig = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k) {
      orig.apply(this, arguments);
      if (!st.applying && SYNC.test(String(k))) schedule();
    };
  } catch (e) {}
  window.addEventListener('pagehide', function () { if (st.user && st.sb && st.timer) { clearTimeout(st.timer); try { push(collect()); } catch (e) {} } });

  // ---- mesaje de eroare în română ----
  function ro(e) {
    var m = String((e && e.message) || e || '');
    if (/invalid login/i.test(m)) return 'Email sau parolă greșite.';
    if (/already registered|already been registered/i.test(m)) return 'Există deja un cont cu acest email. Încearcă să intri.';
    if (/not confirmed/i.test(m)) return 'Confirmă mai întâi emailul: ți-am trimis un link.';
    if (/at least|weak|short/i.test(m)) return 'Parola e prea scurtă sau prea simplă. Folosește cel puțin 8 caractere.';
    if (/rate limit|too many|seconds/i.test(m)) return 'Prea multe încercări. Așteaptă puțin și încearcă din nou.';
    if (/invalid.*email|valid email/i.test(m)) return 'Adresa de email nu pare corectă.';
    if (/network|fetch|lib/i.test(m)) return 'Nu m-am putut conecta. Verifică internetul și încearcă din nou.';
    return 'Ceva nu a mers. Încearcă din nou peste puțin timp.';
  }
  function here() { return location.origin + location.pathname; }

  var api = {
    load: load,
    state: function () { if (st.profile) st.profile.account_type = role(); return { user: st.user, profile: st.profile, syncing: st.syncing, error: st.error, recovery: st.recovery, last: st.last }; },
    merge: merge,   // funcție pură, expusă pentru teste
    onChange: function (f) { st.subs.push(f); },
    sync: sync,
    ro: ro,
    usernameFree: function (u) { return load().then(function (sb) { return sb.rpc('username_free', { u: u }); }).then(function (r) { if (r.error) throw r.error; return !!r.data; }); },
    signUp: function (email, pw, username, role) {
      return load().then(function (sb) { return sb.auth.signUp({ email: email, password: pw, options: { data: { username: username, role: role === 'profesor' ? 'profesor' : 'elev' }, emailRedirectTo: here() } }); })
        .then(function (r) {
          if (r.error) throw r.error;
          var user = r.data && r.data.user;
          var alreadyExists = !!(user && Array.isArray(user.identities) && user.identities.length === 0);
          return { needsConfirm: !r.data.session, alreadyExists: alreadyExists };
        });
    },
    signIn: function (email, pw) {
      return load().then(function (sb) { return sb.auth.signInWithPassword({ email: email, password: pw }); })
        .then(function (r) { if (r.error) throw r.error; });
    },
    signOut: function () {
      // întâi salvăm în cloud ultimul progres, apoi ieșim (handler-ul curăță progresul local)
      return load().then(function (sb) {
        var flush = (st.user && !st.syncing) ? push(collect()).catch(function () {}) : Promise.resolve();
        return flush.then(function () { st.userOut = true; return sb.auth.signOut(); });
      }).then(function () { st.user = null; st.profile = null; emit(); });
    },
    deleteAccount: function () {
      return load().then(function (sb) { return sb.rpc('delete_my_account'); })
        .then(function (r) { if (r.error) throw r.error; return load(); })
        .then(function (sb) { st.keepLocal = true; st.userOut = true; return sb.auth.signOut({ scope: 'local' }); })
        .then(function () { st.user = null; st.profile = null; emit(); });
    },
    reset: function (email) {
      return load().then(function (sb) { return sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + '/cont.html' }); })
        .then(function (r) { if (r.error) throw r.error; });
    },
    setPassword: function (pw) {
      return load().then(function (sb) { return sb.auth.updateUser({ password: pw }); })
        .then(function (r) { if (r.error) throw r.error; st.recovery = false; emit(); });
    },
    setPublic: function (v) {
      return load().then(function (sb) { return sb.from('profiles').update({ public: !!v }).eq('id', st.user.id); })
        .then(function (r) { if (r.error) throw r.error; if (st.profile) st.profile.public = !!v; emit(); });
    },
    fetchPublic: function (name) {
      return fetch(URL_ + '/rest/v1/profiles?select=username,is_admin,xp,badges,bests,streak,extras,created_at&username=eq.' + encodeURIComponent(name) + '&limit=1',
        { headers: { apikey: KEY_, Authorization: 'Bearer ' + KEY_ } }).then(function (r) { return r.json(); }).then(function (a) { return Array.isArray(a) && a[0] ? a[0] : null; });
    }
  };
  window.HM_CONT = api;

  // Încarcă biblioteca doar dacă există deja o sesiune salvată sau revii dintr-un link de email.
  if (lsGet(TOKEN_KEY) || /access_token|type=recovery|type=signup/.test(location.hash)) load().catch(function () {});
})();
