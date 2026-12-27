const cloud = (() => {
  const el = id => document.getElementById(id);
  const cfg = window.firebaseConfig;
  const books = new Map();
  const shared = id => books.has(id);
  const stop = [];
  let auth, api, db, f, user, pending, busy = false;
  let hint = '正在連線…';
  const bookRef = id => f.doc(db, 'trips', id);
  const memberRef = id => f.doc(db, 'users', user.uid, 'books', id);
  const inviteRef = code => f.doc(db, 'invites', code);
  const pendingKey = id => 'te_pending_' + user.uid + '_' + id;
  const activeKey = () => 'te_active_' + user.uid;

  function status() {
    const entry = books.get(store.activeTripId);
    if (!entry) updateSyncStatus('local', '本機帳本 · 僅儲存於此裝置');
    else if (entry.error) updateSyncStatus('error', '同步失敗，點此重試');
    else if (entry.dirty) updateSyncStatus('syncing', '正在儲存共編行程…');
    else updateSyncStatus('connected', '共編行程 · 已同步');
  }

  function panel(message) {
    const entry = books.get(store.activeTripId);
    el('account').textContent = user ? user.email : '尚未登入';
    el('login').hidden = !!user;
    el('login').disabled = !auth || busy;
    el('logout').hidden = !user;
    el('invite').hidden = !user || (!!entry && entry.owner !== user.uid);
    el('invite').disabled = busy;
    el('invite').textContent = entry ? '建立新的單人邀請連結' : '建立共編副本並邀請旅伴';
    el('inviteUrl').hidden = true;
    el('cloudInfo').textContent = message || (!user ? hint :
      '「' + getActiveTrip().tripTitle + '」' + (!entry ?
        '目前只在本機。建立共編副本後，原本帳本保留為本機備份。' :
        entry.owner === user.uid ? '每個連結限一人使用，七天內有效。' : '你已加入共編，可直接新增或編輯消費。'));
    if (entry?.error && !entry.writing) flush(store.activeTripId);
  }

  function save(changed) {
    const id = store.activeTripId;
    const trips = Object.fromEntries(Object.entries(store.trips).filter(([key]) => !shared(key)));
    localStorage.setItem(STORE_KEY, JSON.stringify({
      ...store, trips, activeTripId: shared(id) ? Object.keys(trips)[0] : id
    }));
    if (user) sessionStorage.setItem(activeKey(), shared(id) ? id : '');
    if (changed && shared(id)) {
      const entry = books.get(id);
      entry.dirty = structuredClone(store.trips[id]);
      sessionStorage.setItem(pendingKey(id), JSON.stringify(entry.dirty));
      flush(id);
    }
    status();
  }

  function refresh() {
    const custom = el('inSplit').value === 'CUSTOM';
    const checked = custom ? Array.from(document.querySelectorAll('.custom-split-chk:checked'), box => box.value) : null;
    renderAll();
    if (custom) renderCustomSplitCheckboxes(getActiveTrip(), checked);
  }

  // Keep edits made while a transaction is running for the next write.
  async function flush(id) {
    const entry = books.get(id);
    if (!entry?.dirty || entry.writing) return;
    entry.writing = true;
    entry.error = false;
    try {
      while (entry.dirty && books.get(id) === entry) {
        const draft = entry.dirty;
        const merged = await f.runTransaction(db, async tx => {
          const snap = await tx.get(bookRef(id));
          const book = mergeTrips(draft, snap.data().book);
          tx.update(snap.ref, {book});
          return book;
        });
        if (books.get(id) !== entry) return;
        if (entry.dirty === draft) {
          entry.dirty = null;
          sessionStorage.removeItem(pendingKey(id));
          store.trips[id] = merged;
          if (id === store.activeTripId) refresh();
        }
      }
    } catch {
      entry.error = true;
    } finally {
      entry.writing = false;
      status();
    }
  }

  function watch(id, account) {
    if (books.has(id)) return;
    const entry = {dirty: JSON.parse(sessionStorage.getItem(pendingKey(id)) || 'null')};
    books.set(id, entry);
    stop.push(entry.unsubscribe = f.onSnapshot(bookRef(id), snap => {
      if (user !== account || snap.metadata.hasPendingWrites || !snap.exists()) return;
      entry.owner = snap.data().owner;
      store.trips[id] = entry.dirty || normalizeTrip({...snap.data().book, id});
      const focus = id === sessionStorage.getItem(activeKey()) && store.activeTripId !== id;
      if (focus) selectTrip(id);
      else if (id === store.activeTripId || currentMainView === 'dashboard') refresh();
      else renderHeaderTripSelect();
      if (entry.dirty) flush(id);
    }, () => {
      if (user !== account) return;
      delete store.trips[id];
      books.delete(id);
      normalizeStore();
      renderAll();
      showToast('行程讀取失敗，請確認共編權限後重新整理。');
    }));
  }

  async function join(code) {
    const ref = inviteRef(code);
    const uid = user.uid;
    return f.runTransaction(db, async tx => {
      const snap = await tx.get(ref);
      if (!snap.exists()) throw Error();
      const {tripId, usedBy} = snap.data();
      const membership = memberRef(tripId);
      if ((await tx.get(membership)).exists()) return tripId;
      if (usedBy) throw Error();
      tx.update(ref, {usedBy: uid});
      tx.set(membership, {code});
      return tripId;
    });
  }

  async function connect(account) {
    if (user === account) return;
    if (user) {
      stop.splice(0).forEach(unsubscribe => unsubscribe());
      for (const id of books.keys()) delete store.trips[id];
      books.clear();
      normalizeStore();
      resetExpenseForm();
      renderAll();
    }
    user = account;
    el('cloudBanner').classList.toggle('hidden', !!user || !!localStorage.getItem('te_hide_banner'));
    if (!user) return panel();
    busy = true;
    panel('載入共編行程…');
    let error;
    if (pending) {
      try {
        const id = await join(pending);
        sessionStorage.setItem(activeKey(), id);
        history.replaceState(null, '', location.pathname + location.search);
        pending = null;
      } catch {
        error = '無法加入，請確認網路或請行程建立者重新邀請。';
      }
    }
    if (user !== account) return;
    stop.push(f.onSnapshot(f.collection(db, 'users', user.uid, 'books'), result => {
      if (account !== user) return;
      if (!error && result.size && sessionStorage.getItem(activeKey()) === null) {
        sessionStorage.setItem(activeKey(), result.docs[0].id);
      }
      result.docChanges().forEach(change => {
        const id = change.doc.id;
        if (change.type !== 'removed') return watch(id, account);
        books.get(id)?.unsubscribe?.();
        books.delete(id);
        delete store.trips[id];
        normalizeStore();
        renderAll();
      });
    }, () => { openModal('cloudModal'); panel('無法讀取共編清單，請檢查 Firestore 規則。'); }));
    busy = false;
    panel(error);
    if (!error) closeModal('cloudModal');
  }

  async function invite() {
    if (busy || !user) return;
    const trip = getActiveTrip();
    const create = !shared(trip.id);
    if (create && !confirm('將「' + trip.tripTitle + '」的所有消費、備註與旅伴名單複製到雲端，並切換到共編副本？')) return;
    busy = true;
    panel('建立邀請中…');
    try {
      const id = create ? 'shared_' + crypto.randomUUID() : trip.id;
      const code = Array.from(crypto.getRandomValues(new Uint8Array(24)), x => x.toString(16).padStart(2,'0')).join('');
      const batch = f.writeBatch(db);
      if (create) {
        batch.set(bookRef(id), {owner: user.uid, book: normalizeTrip({...trip, id})});
        batch.set(memberRef(id), {code: null});
      }
      batch.set(inviteRef(code), {tripId:id, usedBy:null, expires:f.Timestamp.fromMillis(Date.now() + 7*86400000 - 60000)});
      await batch.commit();
      if (create && !store.trips[id]) {
        if (!books.has(id)) watch(id, user);
        books.get(id).owner = user.uid;
        store.trips[id] = normalizeTrip({...trip, id});
      }
      sessionStorage.setItem(activeKey(), id);
      if (store.trips[id] && store.activeTripId !== id) selectTrip(id);
      const url = location.origin + location.pathname + '#invite=' + code;
      let copied = false;
      try { await navigator.clipboard.writeText(url); copied = true; } catch {}
      busy = false;
      panel((copied ? '已複製連結。' : '請點選下方連結並複製。') + '限一人使用，七天內有效。請私下傳給旅伴。');
      el('inviteUrl').value = url;
      el('inviteUrl').hidden = false;
    } catch {
      busy = false;
      panel('無法建立邀請，請確認網路、權限與裝置時間。');
    }
  }

  async function init() {
    window.addEventListener('hashchange', () => {
      if (/^#invite=[a-f0-9]{48}$/.test(location.hash)) location.reload();
    });
    pending = /^#invite=([a-f0-9]{48})$/.exec(location.hash)?.[1];
    if (pending) openModal('cloudModal');
    if (!cfg?.apiKey || !cfg.projectId || !cfg.authDomain) {
      hint = '管理員尚未啟用 Google 登入，目前可使用本機記帳。';
      return panel();
    }
    try {
      const base = 'https://www.gstatic.com/firebasejs/11.10.0/firebase-';
      const [sdk, authApi, firestore] = await Promise.all(['app','auth','firestore'].map(m => import(base + m + '.js')));
      const app = sdk.initializeApp(cfg, 'travel-expend');
      api = authApi;
      f = firestore;
      db = f.getFirestore(app);
      auth = api.getAuth(app);
      await api.setPersistence(auth, api.browserSessionPersistence);
      hint = pending ? '你收到旅程邀請，使用 Google 登入後即可加入。' : '登入後可選擇要分享的行程。';
      api.onAuthStateChanged(auth, connect);
      window.addEventListener('beforeunload', event => {
        if ([...books.values()].some(b => b.dirty)) {
          event.preventDefault();
          event.returnValue = true;
        }
      });
      window.addEventListener('online', () => books.forEach((_, id) => flush(id)));
    } catch {
      hint = 'Google 登入載入失敗，請檢查網路及 Firebase 設定。';
      panel();
    }
  }

  async function login() {
    try { await api.signInWithPopup(auth, new api.GoogleAuthProvider()); }
    catch (err) { panel('登入未完成，請允許彈出視窗後重試。' + (err.code || '')); }
  }
  async function logout() {
    if (busy || [...books.values()].some(b => b.dirty)) return alert('請先完成同步再登出。');
    el('inviteUrl').value = '';
    await api.signOut(auth);
    location.reload();
  }
  return {init, panel, status, login, logout, invite, shared, save};
})();
