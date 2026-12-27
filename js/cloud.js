const cloud = (() => {
  const el = id => document.getElementById(id);
  const cfg = window.firebaseConfig;
  const books = new Map();
  const shared = id => books.has(id);
  const canManage = id => !shared(id) || (!!user && books.get(id).owner === user.uid);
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

  const eligible = id => Object.hasOwn(store.trips, id) &&
    (!shared(id) || books.get(id).owner === user?.uid);
  const selectedIds = () => Array.from(el('inviteTrips').querySelectorAll('input:checked'), box => box.value);

  function updateSelection() {
    const count = selectedIds().length;
    el('inviteCount').textContent = '已選 ' + count + ' 個旅程 · 每次可選 1 至 5 個';
    el('invite').disabled = busy || !count || count > 5;
    el('inviteUrl').hidden = true;
    el('inviteUrl').value = '';
  }

  function renderChoices(selected = [store.activeTripId]) {
    const list = el('inviteTrips');
    list.replaceChildren();
    for (const trip of Object.values(store.trips)) {
      if (!eligible(trip.id)) continue;
      const row = document.createElement('label');
      row.className = 'flex items-center gap-3 px-3 py-3 cursor-pointer';
      const box = document.createElement('input');
      box.type = 'checkbox';
      box.className = 'w-4 h-4 accent-teal-700 shrink-0';
      box.value = trip.id;
      box.checked = selected.includes(trip.id);
      box.onchange = () => {
        if (selectedIds().length > 5) {
          box.checked = false;
          showToast('每次最多選 5 個旅程，更多旅程請另建連結。');
        }
        el('cloudInfo').textContent = '請確認旅程與日期後建立連結。';
        updateSelection();
      };
      const name = document.createElement('span');
      name.textContent = [shared(trip.id) ? '共編' : '本機', trip.tripTitle, trip.startDate].filter(Boolean).join(' · ');
      row.append(box, name);
      list.append(row);
    }
    updateSelection();
  }

  let accessVersion = 0;
  function showAccess() {
    const version = ++accessVersion;
    const id = store.activeTripId;
    const section = el('accessPanel');
    section.hidden = !user || !shared(id) || !canManage(id);
    if (section.hidden) return;
    el('accessTitle').textContent = '存取管理 · ' + store.trips[id].tripTitle;
    const list = el('accessList');
    list.replaceChildren();
    list.textContent = '正在讀取權限…';
    const current = () => version === accessVersion && id === store.activeTripId && canManage(id);
    function action(label, title, run) {
      const row = document.createElement('div');
      row.className = 'flex items-center justify-between gap-2 border-t pt-2';
      const name = document.createElement('span');
      name.className = 'break-all';
      name.textContent = label;
      const button = document.createElement('button');
      button.className = 'shrink-0 border rounded-lg px-3 py-2 font-bold text-teal-800';
      button.textContent = title;
      button.onclick = async () => {
        if (!current() || !confirm(title + ' · ' + label + '？')) return;
        button.disabled = true;
        try {
          await run();
          if (current()) {
            el('inviteUrl').hidden = true;
            el('cloudInfo').textContent = '已' + title + '。';
            showAccess();
          }
        } catch {
          if (current()) showAccess();
          alert('權限更新失敗，請確認網路及邀請是否已使用。');
        }
      };
      row.append(name, button);
      list.append(row);
    }
    async function loadAccess() {
      const query = f.query(f.collection(db, 'invites'), f.where('issuer','==',user.uid));
      const result = await f.getDocsFromServer(query);
      if (!current()) return;
      const recipients = new Map(), unused = [];
      for (const doc of result.docs) {
        const d = doc.data();
        if (!(d.tripIds || [d.tripId]).includes(id)) continue;
        if (!d.usedBy) {
          if (d.expires.toMillis() > Date.now()) unused.push(doc);
        } else if (d.usedBy !== user.uid) recipients.set(d.usedBy, doc);
      }
      const grants = await Promise.all([...recipients.keys()].map(uid =>
        f.getDocFromServer(f.doc(db,'users',uid,'books',id))));
      if (!current()) return;
      list.replaceChildren();
      for (const grant of grants) {
        if (!grant.exists()) continue;
        const uid = grant.ref.parent.parent.id;
        const entry = result.docs.find(d => d.id === grant.data().code) || recipients.get(uid);
        const off = grant.data().disabled === true;
        const label = entry.data().label + ' · ' + uid.slice(-6) + (off ? '（已停用）' : '（可編輯）');
        action(label, off ? '恢復存取' : '停用存取', () => f.updateDoc(grant.ref,{disabled:!off}));
        const rename = document.createElement('button');
        rename.className = 'text-xs text-teal-700 underline';
        rename.textContent = '修改此邀請的旅伴稱呼';
        rename.onclick = async () => {
          const label = prompt('此稱呼套用至同一份邀請的所有旅程（最多 40 字）', entry.data().label)?.trim();
          if (!label || !current()) return;
          if (label.length > 40) return alert('請輸入 40 字以內的稱呼。');
          try { await f.updateDoc(entry.ref,{label}); if (current()) showAccess(); }
          catch { alert('修改失敗，請重新開啟共編視窗。'); }
        };
        list.append(rename);
      }
      for (const doc of unused) {
        const d = doc.data();
        action(d.label + ' · 待加入（共 ' + (d.tripIds?.length || 1) + ' 趟）','作廢整份連結',()=>f.deleteDoc(doc.ref));
      }
      if (!list.children.length) list.textContent = '尚無受邀旅伴或待加入的連結。';
    }
    loadAccess().catch(() => { if (current()) list.textContent = '無法讀取權限，請重新開啟共編視窗。'; });
  }

  function panel(message, selected) {
    const entry = books.get(store.activeTripId);
    el('account').textContent = user ? user.email || '訪客 · ' + user.uid.slice(-6) : '尚未登入';
    el('guestLogin').hidden = !!user || !pending || !auth;
    el('guestLogin').disabled = busy;
    el('login').hidden = !!user;
    el('login').disabled = !auth || busy;
    el('logout').hidden = !user;
    el('invite').hidden = el('invitePicker').hidden = !user || !!user.isAnonymous;
    el('invitePicker').disabled = busy;
    if (user && !user.isAnonymous) renderChoices(selected);
    showAccess();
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
          if (snap.data().owner !== user.uid) book.members = snap.data().book.members;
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
      const firstLoad = !entry.owner;
      entry.owner = snap.data().owner;
      store.trips[id] = entry.dirty || normalizeTrip({...snap.data().book, id});
      const focus = id === sessionStorage.getItem(activeKey()) && store.activeTripId !== id;
      if (focus) selectTrip(id);
      else if (id === store.activeTripId || currentMainView === 'dashboard') refresh();
      else renderHeaderTripSelect();
      if (firstLoad && !busy && !el('cloudModal').classList.contains('hidden') && el('inviteUrl').hidden) {
        renderChoices(selectedIds());
        if (focus) panel();
      }
      if (entry.dirty) flush(id);
    }, () => {
      if (user !== account) return;
      forget(id);
      showToast('行程讀取失敗，請確認共編權限後重新整理。');
    }));
  }

  function forget(id) {
    if (!books.has(id)) return;
    books.get(id).unsubscribe?.();
    books.delete(id);
    delete store.trips[id];
    sessionStorage.removeItem(pendingKey(id));
    const active = store.activeTripId === id;
    normalizeStore();
    if (active) {
      sessionStorage.removeItem(activeKey());
      resetExpenseForm();
      document.querySelectorAll('[id$="Modal"]').forEach(modal=>modal.classList.add('hidden'));
      showToast('此旅程已停止共編。');
    }
    renderAll();
  }

  async function join(code) {
    const ref = inviteRef(code);
    const uid = user.uid;
    return f.runTransaction(db, async tx => {
      const snap = await tx.get(ref);
      if (!snap.exists()) throw Error();
      const {tripId, tripIds = [tripId], usedBy} = snap.data();
      if (!Array.isArray(tripIds) || !tripIds.length || tripIds.length > 5 || (usedBy && usedBy !== uid)) throw Error();
      const refs = tripIds.map(memberRef);
      const memberships = await Promise.all(refs.map(r => tx.get(r)));
      if (memberships.some(m => m.exists() && m.data().disabled)) throw Error();
      const missing = refs.filter((_, i) => !memberships[i].exists());
      if (!missing.length && usedBy === uid) return tripIds[0];
      if (!missing.length) throw Error();
      if (usedBy) throw Error();
      tx.update(ref, {usedBy: uid});
      for (const ref of missing) tx.set(ref, {code});
      return tripIds[0];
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
      const first = result.docs.find(doc => !doc.data().disabled);
      if (!error && first && sessionStorage.getItem(activeKey()) === null) {
        sessionStorage.setItem(activeKey(), first.id);
      }
      result.docChanges().forEach(change => {
        const id = change.doc.id;
        if (change.type !== 'removed' && !change.doc.data().disabled) return watch(id, account);
        forget(id);
      });
    }, () => { openModal('cloudModal'); panel('無法讀取共編清單，請檢查 Firestore 規則。'); }));
    busy = false;
    panel(error);
    if (!error) closeModal('cloudModal');
  }

  async function invite() {
    if (busy || !user || user.isAnonymous) return;
    const label = el('inviteName').value.trim();
    if (!label || label.length > 40) { el('inviteName').focus(); return alert('請填寫受邀旅伴稱呼。'); }
    const selected = selectedIds();
    if (!selected.length || selected.length > 5 || !selected.every(eligible)) return panel('請重新選擇可分享的旅程。', []);
    const names = selected.map(id => (shared(id) ? '共編' : '本機轉共編') + ' · ' + store.trips[id].tripTitle);
    if (!confirm('邀請「' + label + '」編輯以下 ' + selected.length + ' 個旅程的消費與備註？分帳名單僅你能修改。\n\n' + names.join('\n'))) return;
    busy = true;
    panel('建立邀請中…', selected);
    try {
      const copies = new Map();
      const tripIds = selected.map(key => {
        if (shared(key)) return key;
        const id = 'shared_' + crypto.randomUUID();
        copies.set(id, normalizeTrip({...store.trips[key], id}));
        return id;
      });
      const id = tripIds[Math.max(0, selected.indexOf(store.activeTripId))];
      const code = Array.from(crypto.getRandomValues(new Uint8Array(24)), x => x.toString(16).padStart(2,'0')).join('');
      const batch = f.writeBatch(db);
      for (const [id, book] of copies) {
        batch.set(bookRef(id), {owner: user.uid, book});
        batch.set(memberRef(id), {code: null});
      }
      batch.set(inviteRef(code), {tripIds, issuer:user.uid, label, usedBy:null, expires:f.Timestamp.fromMillis(Date.now() + 7*86400000 - 60000)});
      await batch.commit();
      for (const [id, book] of copies) {
        if (!books.has(id)) watch(id, user);
        books.get(id).owner = user.uid;
        store.trips[id] ??= book;
      }
      sessionStorage.setItem(activeKey(), id);
      if (store.trips[id] && store.activeTripId !== id) selectTrip(id);
      const url = location.origin + location.pathname + '#invite=' + code;
      let copied = false;
      try { await navigator.clipboard.writeText(url); copied = true; } catch {}
      busy = false;
      panel((copied ? '已複製連結。' : '請點選下方連結並複製。') + '包含 ' + tripIds.length + ' 個旅程，請私下傳給一位旅伴。', tripIds);
      el('inviteUrl').value = url;
      el('inviteUrl').hidden = false;
      el('inviteName').value = '';
    } catch {
      busy = false;
      panel('無法建立邀請，請確認網路、權限與裝置時間。', selected);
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
      await auth.authStateReady();
      if (!auth.currentUser?.isAnonymous) await api.setPersistence(auth, api.browserSessionPersistence);
      hint = pending ? '可使用 Google 或訪客身分加入。訪客僅限此瀏覽器，登出、清除網站資料或換裝置後需重新邀請。' : '登入後可選擇要分享的行程。';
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

  async function guest() {
    if (!pending || busy || user || !auth) return;
    busy = true;
    panel('正在使用訪客身分加入…');
    try {
      await api.setPersistence(auth, api.browserLocalPersistence);
      await api.signInAnonymously(auth);
    } catch {
      busy = false;
      await api.setPersistence(auth, api.browserSessionPersistence);
      panel('訪客登入失敗，請確認瀏覽器允許網站儲存資料並重試。');
    }
  }
  async function login() {
    try { await api.signInWithPopup(auth, new api.GoogleAuthProvider()); }
    catch (err) { panel('登入未完成，請允許彈出視窗後重試。' + (err.code || '')); }
  }
  async function logout() {
    if (user?.isAnonymous && !confirm('登出後訪客無法使用原連結重新加入，需重新邀請。確定登出？')) return;
    if (busy || [...books.values()].some(b => b.dirty)) return alert('請先完成同步再登出。');
    el('inviteUrl').value = '';
    await api.signOut(auth);
    location.reload();
  }
  return {init, panel, status, login, guest, logout, invite, shared, canManage, save};
})();
