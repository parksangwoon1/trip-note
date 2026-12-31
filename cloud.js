// 온라인 저장(Firebase)과 앱을 잇는 부분입니다.
window.tripCloud = (() => {
  const cfg = window.TRIP_CONFIG, F = window.FB;
  if (!cfg || !cfg.apiKey || !F) return null;
  const app = F.initializeApp(cfg);
  const auth = F.initializeAuth(app, {persistence: [F.indexedDBLocalPersistence, F.browserLocalPersistence], popupRedirectResolver: F.browserPopupRedirectResolver});
  const fs = F.initializeFirestore(app, {});
  const info = {}, making = {};
  let user = null, confirmed, setConfirmed;
  const reset = () => { confirmed = new Promise(r => setConfirmed = r); }; reset();
  const err = e => ({code: {'permission-denied': 'invalid_argument', 'invalid-argument': 'invalid_argument', 'resource-exhausted': 'quota_exceeded'}[e && e.code] || 'unavailable', raw: e});
  const rnd = () => Array.from(crypto.getRandomValues(new Uint8Array(18)), b => b.toString(16).padStart(2, '0')).join('');
  const T = t => F.doc(fs, 'trips', t);
  const api = {
    get user() { return user; }, meta: null,
    onUser: cb => F.onAuthStateChanged(auth, u => { user = u; cb(u); }),
    login: () => F.signInWithPopup(auth, new F.GoogleAuthProvider()),
    logout: () => F.signOut(auth),
    // 여행 문서가 아직 없으면 만든다. 서버 목록을 확인한 뒤에만 만든다.
    async ensure(t) {
      await confirmed; if (info[t]) return;
      return making[t] ??= (async () => { const m = api.meta(t), key = rnd(); if (!m) throw {code: 'unavailable'}; await F.setDoc(T(t), {uids: [user.uid], key, m}); info[t] = {key, n: 1}; })().finally(() => delete making[t]);
    },
    inviteLink: t => info[t] ? `${location.origin}${location.pathname}#join=${t}.${info[t].key}` : null,
    people: t => info[t] ? info[t].n : 0,
    join: (t, key) => F.updateDoc(T(t), {uids: F.arrayUnion(user.uid), joinKey: key}).catch(e => { throw err(e); }),
    putPhoto: (t, p, d) => F.setDoc(F.doc(fs, 'trips', t, 'photos', p), {d}).catch(e => { throw err(e); }),
    getPhoto: async (t, p) => { const s = await F.getDoc(F.doc(fs, 'trips', t, 'photos', p)); const d = s.exists() ? s.data().d : null; return typeof d === 'string' && d.startsWith('data:image/jpeg;base64,') ? d : null; },
    db: {
      doc: path => ({set: async d => { const [, t, , i] = path.split('/');
        try { if (i) await F.setDoc(F.doc(fs, 'trips', t, 'items', i), d); else { await api.ensure(t); await F.updateDoc(T(t), {m: d}); } } catch (e) { throw e.raw ? e : err(e); } }}),
      collection: path => ({onSnapshot: (next, fail) => {
        const opt = {includeMetadataChanges: true}; let off = () => {}, dead = false;
        if (path === 'trips') return F.onSnapshot(F.query(F.collection(fs, 'trips'), F.where('uids', 'array-contains', user.uid)), opt, s => {
          const docs = []; s.docs.forEach(d => { const x = d.data(); info[d.id] = {key: x.key, n: x.uids.length}; if (x.m) docs.push({id: d.id, data: () => x.m, metadata: d.metadata}); });
          if (!s.metadata.fromCache) setConfirmed(); next({docs, metadata: s.metadata}); }, e => fail(err(e)));
        const t = path.split('/')[1];
        api.ensure(t).then(() => { if (!dead) off = F.onSnapshot(F.collection(fs, 'trips', t, 'items'), opt, next, e => fail(err(e))); }).catch(e => fail(e.raw ? e : err(e)));
        return () => { dead = true; off(); };
      }})
    }
  };
  return api;
})();
