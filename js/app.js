// =========================================================================
// Travel_expend — 多行程旅遊共享記帳系統 (js/app.js)
// =========================================================================

const STORE_KEY = 'te_multi_trip_store_v2';
const GH_CFG_KEY = 'te_github_config_v2';
const LEGACY_CACHE_KEY = 'ww_travel_expend_cache';

const DEFAULT_GH_OWNER = 'Yaohsien1016';
const DEFAULT_GH_REPO = 'Travel_expend';
const DEFAULT_GH_BRANCH = 'main';

const CATEGORIES = [
  { id: '餐飲美食', icon: '🍽️', color: '#F43F5E' },
  { id: '交通接駁', icon: '🚕', color: '#0EA5E9' },
  { id: '住宿飯店', icon: '🏨', color: '#8B5CF6' },
  { id: '門票體驗', icon: '🏝️', color: '#10B981' },
  { id: '購物伴手禮', icon: '🛍️', color: '#F59E0B' },
  { id: '其他雜支', icon: '🧾', color: '#64748B' }
];

const CURRENCY_META = {
  TWD: { flag: '🇹🇼', name: '台幣' },
  THB: { flag: '🇹🇭', name: '泰銖' },
  JPY: { flag: '🇯🇵', name: '日圓' },
  USD: { flag: '🇺🇸', name: '美元' },
  EUR: { flag: '🇪🇺', name: '歐元' },
  KRW: { flag: '🇰🇷', name: '韓元' },
  PHP: { flag: '🇵🇭', name: '披索' },
  HKD: { flag: '🇭🇰', name: '港幣' },
  SGD: { flag: '🇸🇬', name: '新幣' },
  CNY: { flag: '🇨🇳', name: '人民幣' },
  GBP: { flag: '🇬🇧', name: '英鎊' },
  AUD: { flag: '🇦🇺', name: '澳幣' },
  VND: { flag: '🇻🇳', name: '越南盾' },
  MYR: { flag: '🇲🇾', name: '馬幣' }
};

const DEFAULT_RATES = {
  TWD: 1,
  THB: 0.95,
  JPY: 0.215,
  USD: 32.5,
  EUR: 35.2,
  KRW: 0.0235,
  PHP: 0.56,
  HKD: 4.18,
  SGD: 24.2,
  CNY: 4.48,
  GBP: 41.2,
  AUD: 21.1,
  VND: 0.00128,
  MYR: 7.3
};

function createDefaultSeedStore() {
  const now = new Date().toISOString();
  return {
    version: 2,
    activeTripId: 'trip_samui_2026',
    editorName: '阿賢',
    tripsIndexUpdatedAt: now,
    deletedTripIds: [],
    trips: {
      trip_samui_2026: {
        id: 'trip_samui_2026',
        tripTitle: '蘇美島 8天7夜自由行',
        destination: '泰國 蘇美島',
        startDate: '2026-12-04',
        endDate: '2026-12-11',
        defaultCurrency: 'THB',
        budgetTwd: 80000,
        members: ['阿賢', 'Aling'],
        rates: { ...DEFAULT_RATES },
        ratesUpdatedAt: '2026-12-06T04:36:15.984Z',
        updatedAt: '2026-12-06T04:36:15.984Z',
        deletedIds: [],
        expenses: [
          {
            id: 'tx_1796467031253_h6c0',
            date: '2026-12-05',
            title: '計程車',
            category: '交通接駁',
            currency: 'THB',
            amount: 250,
            rateUsed: 0.95,
            customRate: null,
            payer: '阿賢',
            split: 'SHARED',
            splitMembers: [],
            note: '',
            createdBy: '阿賢',
            updatedAt: '2026-12-06T04:36:15.984Z'
          },
          {
            id: 'tx_1796463952467_71b6',
            date: '2026-12-04',
            title: '早餐',
            category: '餐飲美食',
            currency: 'TWD',
            amount: 650,
            rateUsed: 1,
            customRate: null,
            payer: '阿賢',
            split: 'SHARED',
            splitMembers: [],
            note: '',
            createdBy: '阿賢',
            updatedAt: '2026-12-06T04:36:15.984Z'
          },
          {
            id: 'tx_1796467149356_uesl',
            date: '2026-12-04',
            title: '礦泉水',
            category: '交通接駁',
            currency: 'THB',
            amount: 70,
            rateUsed: 0.95,
            customRate: null,
            payer: '阿賢',
            split: 'SHARED',
            splitMembers: [],
            note: '',
            createdBy: '阿賢',
            updatedAt: '2026-12-06T04:36:15.984Z'
          }
        ]
      }
    }
  };
}

let store = createDefaultSeedStore();
let ghConfig = {
  owner: DEFAULT_GH_OWNER,
  repo: DEFAULT_GH_REPO,
  branch: DEFAULT_GH_BRANCH,
  token: '',
  autoSync: true,
  syncExcel: true
};

let currentMainView = 'trip';
let currentMobileTab = 'add';
let currentChartMode = 'category';
let selectedCategory = '餐飲美食';
let categoryChartInstance = null;
let barChartInstance = null;
let dashboardChartInstance = null;
let debounceSyncTimer = null;
let pollTimer = null;
let isSyncing = false;

// =========================================================================
// 1. 初始化與資料遷移
// =========================================================================
window.addEventListener('DOMContentLoaded', () => {
  loadLocalData();
  if (!localStorage.getItem(GH_CFG_KEY)) detectGitHubPagesOrigin();
  parseUrlShareHash();

  document.getElementById('inDate').value = new Date().toISOString().split('T')[0];

  if (isGitHubWriteReady() || localStorage.getItem('te_hide_banner') === '1') {
    document.getElementById('githubBanner').classList.add('hidden');
  }

  renderCategoryButtons();
  renderAll();
  initMobileLayout();

  if (isGitHubWriteReady()) {
    syncWithGitHub(true);
  }

  pollTimer = setInterval(() => {
    if (isGitHubWriteReady() && ghConfig.autoSync) {
      syncWithGitHub(true);
    }
  }, 30000);

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && isGitHubWriteReady() && ghConfig.autoSync) {
      syncWithGitHub(true);
    }
  });
});

function loadLocalData() {
  const savedGh = localStorage.getItem(GH_CFG_KEY);
  if (savedGh) {
    try {
      const parsedGh = JSON.parse(savedGh);
      ghConfig = {
        ...ghConfig,
        ...parsedGh,
        owner: parsedGh.owner || DEFAULT_GH_OWNER,
        repo: parsedGh.repo || DEFAULT_GH_REPO,
        branch: parsedGh.branch || DEFAULT_GH_BRANCH
      };
    } catch (e) {}
  }

  const savedStore = localStorage.getItem(STORE_KEY);
  if (savedStore) {
    try {
      const parsed = JSON.parse(savedStore);
      if (parsed && parsed.trips && Object.keys(parsed.trips).length > 0) {
        store = parsed;
        normalizeStore();
        return;
      }
    } catch (e) {}
  }

  const legacyRaw = localStorage.getItem(LEGACY_CACHE_KEY);
  if (legacyRaw) {
    try {
      const legacy = JSON.parse(legacyRaw);
      if (legacy && Array.isArray(legacy.expenses)) {
        const migratedId = 'trip_samui_2026';
        store = {
          version: 2,
          activeTripId: migratedId,
          editorName: (legacy.members && legacy.members[0]) || '旅伴',
          tripsIndexUpdatedAt: legacy.updatedAt || new Date().toISOString(),
          deletedTripIds: [],
          trips: {
            [migratedId]: normalizeTrip({
              id: migratedId,
              tripTitle: legacy.tripTitle || '蘇美島 8天7夜自由行',
              destination: '旅遊行程',
              startDate: legacy.expenses.length ? legacy.expenses[legacy.expenses.length - 1].date : new Date().toISOString().split('T')[0],
              endDate: legacy.expenses.length ? legacy.expenses[0].date : new Date().toISOString().split('T')[0],
              defaultCurrency: 'THB',
              budgetTwd: legacy.budgetTwd || 80000,
              members: legacy.members || ['阿賢', 'Aling'],
              rates: { ...DEFAULT_RATES, ...(legacy.rates || {}) },
              updatedAt: legacy.updatedAt || new Date().toISOString(),
              deletedIds: [],
              expenses: legacy.expenses
            })
          }
        };
        saveLocalStore(false);
        return;
      }
    } catch (e) {}
  }

  normalizeStore();
  saveLocalStore(false);
}

function detectGitHubPagesOrigin() {
  const host = window.location.hostname || '';
  if (host.endsWith('.github.io')) {
    const ownerFromHost = host.split('.')[0];
    const segs = (window.location.pathname || '').split('/').filter(Boolean);
    const repoFromPath = segs.length ? segs[0] : '';
    if (ownerFromHost) ghConfig.owner = ownerFromHost;
    if (repoFromPath) ghConfig.repo = repoFromPath;
  }
}

function parseUrlShareHash() {
  const hash = window.location.hash || '';
  if (!hash.includes('gh=')) return;
  try {
    const params = new URLSearchParams(hash.slice(1));
    const ghParam = params.get('gh');
    if (ghParam) {
      const [repoPart, branchPart] = ghParam.split('@');
      const [owner, repo] = repoPart.split('/');
      if (owner) ghConfig.owner = owner;
      if (repo) ghConfig.repo = repo;
      if (branchPart) ghConfig.branch = branchPart;
      localStorage.setItem(GH_CFG_KEY, JSON.stringify(ghConfig));
      history.replaceState(null, '', window.location.pathname + window.location.search);
      showToast(`已帶入共享倉庫 ${ghConfig.owner}/${ghConfig.repo}，請填入 Token 完成連線`);
      setTimeout(() => openModal('githubModal'), 300);
    }
  } catch (e) {}
}

function normalizeTrip(trip) {
  const members = Array.isArray(trip.members) && trip.members.length ? trip.members : ['阿賢'];
  const rates = { ...DEFAULT_RATES, ...(trip.rates || {}), TWD: 1 };
  const expenses = Array.isArray(trip.expenses) ? trip.expenses.map(tx => ({
    id: tx.id || ('tx_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6)),
    date: (tx.date || new Date().toISOString().split('T')[0]).slice(0, 10),
    title: String(tx.title || '未命名消費'),
    category: tx.category || '其他雜支',
    currency: String(tx.currency || 'TWD').toUpperCase(),
    amount: Number(tx.amount) || 0,
    rateUsed: tx.rateUsed ? Number(tx.rateUsed) : (rates[String(tx.currency || 'TWD').toUpperCase()] || 1),
    customRate: tx.customRate ? Number(tx.customRate) : null,
    payer: tx.payer || members[0],
    split: ['SHARED', 'PERSONAL', 'CUSTOM'].includes(tx.split) ? tx.split : 'SHARED',
    splitMembers: Array.isArray(tx.splitMembers) ? tx.splitMembers : [],
    note: tx.note ? String(tx.note) : '',
    createdBy: tx.createdBy || tx.payer || members[0],
    updatedAt: tx.updatedAt || trip.updatedAt || new Date().toISOString()
  })) : [];

  return {
    id: trip.id,
    tripTitle: trip.tripTitle || '未命名旅遊行程',
    destination: trip.destination || '',
    startDate: trip.startDate || '',
    endDate: trip.endDate || '',
    defaultCurrency: trip.defaultCurrency || 'TWD',
    budgetTwd: Number(trip.budgetTwd) || 0,
    members,
    rates,
    ratesUpdatedAt: trip.ratesUpdatedAt || '',
    updatedAt: trip.updatedAt || new Date().toISOString(),
    deletedIds: Array.isArray(trip.deletedIds) ? Array.from(new Set(trip.deletedIds)) : [],
    expenses
  };
}

function normalizeStore() {
  if (!store.trips) store.trips = {};
  Object.keys(store.trips).forEach(id => {
    store.trips[id] = normalizeTrip({ ...store.trips[id], id });
  });
  const ids = Object.keys(store.trips);
  if (!ids.length) {
    store = createDefaultSeedStore();
  } else if (!store.activeTripId || !store.trips[store.activeTripId]) {
    store.activeTripId = ids[0];
  }
  if (!Array.isArray(store.deletedTripIds)) store.deletedTripIds = [];
  if (!store.editorName) store.editorName = getActiveTrip().members[0] || '旅伴';
}

function getActiveTrip() {
  return store.trips[store.activeTripId] || Object.values(store.trips)[0];
}

function saveLocalStore(triggerSync = true) {
  localStorage.setItem(STORE_KEY, JSON.stringify(store));
  const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  if (!isGitHubWriteReady()) {
    updateSyncStatus('local', `已自動儲存於本機 (${nowTime})`);
  }
  if (triggerSync && isGitHubWriteReady() && ghConfig.autoSync) {
    scheduleGitHubSync();
  }
}

// =========================================================================
// 2. 工具函式
// =========================================================================
function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sanitizeFilename(name) {
  return String(name || 'trip')
    .replace(/[\\/:*?"<>|\s]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 60) || 'trip';
}

function utf8ToBase64(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin);
}

function base64ToUtf8(b64) {
  const bin = atob(String(b64 || '').replace(/\s/g, ''));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

function showToast(msg, type = 'info') {
  const container = document.getElementById('toastContainer');
  const el = document.createElement('div');
  const colorCls = type === 'error'
    ? 'bg-rose-600 text-white'
    : type === 'success'
    ? 'bg-emerald-600 text-white'
    : 'bg-slate-900 text-white';
  el.className = `toast-anim px-4 py-2.5 rounded-xl shadow-lg text-xs font-bold ${colorCls}`;
  el.textContent = msg;
  container.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transition = 'opacity 0.25s';
    setTimeout(() => el.remove(), 260);
  }, 2800);
}

function getTxRate(tx, trip) {
  if (tx.customRate && tx.customRate > 0) return tx.customRate;
  if (tx.rateUsed && tx.rateUsed > 0) return tx.rateUsed;
  return (trip.rates && trip.rates[tx.currency]) || 1;
}

function toTwd(tx, trip) {
  return Math.round((Number(tx.amount) || 0) * getTxRate(tx, trip));
}

function getCurrencyLabel(code) {
  const m = CURRENCY_META[code];
  return m ? `${m.flag} ${code}` : `💱 ${code}`;
}

function computeTripStats(trip) {
  let totalTwd = 0;
  const catTotals = {};
  CATEGORIES.forEach(c => { catTotals[c.id] = 0; });

  const paidByMember = {};
  const shareByMember = {};
  trip.members.forEach(m => {
    paidByMember[m] = 0;
    shareByMember[m] = 0;
  });

  const dateTotals = {};

  trip.expenses.forEach(tx => {
    const twd = toTwd(tx, trip);
    totalTwd += twd;
    catTotals[tx.category] = (catTotals[tx.category] || 0) + twd;
    dateTotals[tx.date] = (dateTotals[tx.date] || 0) + twd;

    if (paidByMember[tx.payer] === undefined) paidByMember[tx.payer] = 0;
    paidByMember[tx.payer] += twd;

    let participants = [];
    if (tx.split === 'PERSONAL') {
      participants = [tx.payer];
    } else if (tx.split === 'CUSTOM' && Array.isArray(tx.splitMembers) && tx.splitMembers.length) {
      participants = tx.splitMembers.filter(m => trip.members.includes(m));
      if (!participants.length) participants = [...trip.members];
    } else {
      participants = [...trip.members];
    }

    const perShare = twd / (participants.length || 1);
    participants.forEach(m => {
      if (shareByMember[m] === undefined) shareByMember[m] = 0;
      shareByMember[m] += perShare;
    });
  });

  const sharedOnlyTwd = trip.expenses
    .filter(tx => tx.split !== 'PERSONAL')
    .reduce((acc, tx) => acc + toTwd(tx, trip), 0);

  const uniqueDates = new Set(trip.expenses.map(tx => tx.date).filter(Boolean));
  let tripDays = uniqueDates.size || 1;
  if (trip.startDate && trip.endDate) {
    const diff = Math.round((new Date(trip.endDate) - new Date(trip.startDate)) / 86400000) + 1;
    if (diff > 0) tripDays = diff;
  }

  return {
    totalTwd,
    sharedOnlyTwd,
    catTotals,
    paidByMember,
    shareByMember,
    dateTotals,
    tripDays,
    dailyAvg: Math.round(totalTwd / tripDays)
  };
}

function computeMinimumTransfers(balances) {
  const debtors = balances.filter(b => b.net < -1).map(b => ({ name: b.name, amt: -b.net })).sort((a, b) => b.amt - a.amt);
  const creditors = balances.filter(b => b.net > 1).map(b => ({ name: b.name, amt: b.net })).sort((a, b) => b.amt - a.amt);
  const paths = [];

  let i = 0;
  let j = 0;
  while (i < debtors.length && j < creditors.length) {
    const transfer = Math.min(debtors[i].amt, creditors[j].amt);
    if (transfer > 0) {
      paths.push({ from: debtors[i].name, to: creditors[j].name, amount: Math.round(transfer) });
    }
    debtors[i].amt -= transfer;
    creditors[j].amt -= transfer;
    if (debtors[i].amt <= 1) i++;
    if (creditors[j].amt <= 1) j++;
  }
  return paths;
}

// =========================================================================
// 3. 視圖切換與全域渲染
// =========================================================================
function toggleMainView() {
  switchMainView(currentMainView === 'trip' ? 'dashboard' : 'trip');
}

function switchMainView(view) {
  currentMainView = view;
  const dashEl = document.getElementById('viewDashboard');
  const tripEl = document.getElementById('viewTrip');
  const toggleText = document.getElementById('btnViewToggleText');

  if (view === 'dashboard') {
    dashEl.classList.remove('hidden');
    tripEl.classList.add('hidden');
    toggleText.textContent = '回到目前行程';
    renderDashboardView();
  } else {
    dashEl.classList.add('hidden');
    tripEl.classList.remove('hidden');
    toggleText.textContent = '所有行程總覽';
    renderAll();
  }
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function selectTrip(tripId) {
  if (!store.trips[tripId]) return;
  store.activeTripId = tripId;
  resetExpenseForm();
  saveLocalStore(false);
  if (currentMainView === 'dashboard') {
    switchMainView('trip');
  } else {
    renderAll();
  }
  showToast(`已切換至「${store.trips[tripId].tripTitle}」`);
}

function renderAll() {
  const trip = getActiveTrip();
  renderHeaderTripSelect();
  document.getElementById('headerEditorName').textContent = store.editorName || '未設定';
  document.getElementById('inlineEditorName').textContent = store.editorName || '未設定';

  document.getElementById('tripDestBadge').textContent = `📍 ${trip.destination || '未設定目的地'}`;
  const dateRange = trip.startDate && trip.endDate
    ? `${trip.startDate} ~ ${trip.endDate}`
    : (trip.startDate || '日期未設定');
  document.getElementById('tripDateBadge').textContent = `📅 ${dateRange}`;

  populateCurrencySelects(trip);
  populateMemberAndFilterSelects(trip);

  const stats = computeTripStats(trip);
  const memberCount = trip.members.length || 1;

  document.getElementById('kpiTotalTwd').textContent = `NT$ ${stats.totalTwd.toLocaleString()}`;
  document.getElementById('kpiTxCount').textContent = `共 ${trip.expenses.length} 筆消費`;

  const remain = trip.budgetTwd - stats.totalTwd;
  const pct = trip.budgetTwd > 0 ? Math.round((stats.totalTwd / trip.budgetTwd) * 100) : 0;
  const barPct = Math.min(100, Math.max(0, pct));
  const remainEl = document.getElementById('kpiBudgetRemain');
  remainEl.textContent = remain >= 0 ? `剩 NT$ ${remain.toLocaleString()}` : `超支 NT$ ${Math.abs(remain).toLocaleString()}`;
  remainEl.className = `text-xl sm:text-2xl font-black ${remain < 0 ? 'text-rose-600' : 'text-slate-900'}`;
  document.getElementById('kpiBudgetPct').textContent = `${pct}%`;
  const bar = document.getElementById('kpiBudgetBar');
  bar.style.width = `${barPct}%`;
  bar.className = `h-full rounded-full transition-all duration-300 ${pct > 100 ? 'bg-rose-600' : pct > 80 ? 'bg-amber-500' : 'bg-teal-500'}`;

  const perPerson = Math.round(stats.sharedOnlyTwd / memberCount);
  document.getElementById('kpiPerPerson').textContent = `NT$ ${perPerson.toLocaleString()}`;
  document.getElementById('kpiDailyAvg').textContent = `同行 ${memberCount} 人 • 日均 NT$ ${stats.dailyAvg.toLocaleString()}`;

  let topCat = '—';
  let topAmt = 0;
  Object.entries(stats.catTotals).forEach(([k, v]) => {
    if (v > topAmt) { topAmt = v; topCat = k; }
  });
  document.getElementById('kpiTopCat').textContent = topCat;
  document.getElementById('kpiTopCatAmt').textContent = `NT$ ${topAmt.toLocaleString()}`;

  onCurrencyOrAmountChange();
  renderCustomSplitCheckboxes(trip);
  renderMemberSettlement(trip, stats);
  renderCharts(trip, stats);
  renderExpenseList();

  if (currentMainView === 'dashboard') {
    renderDashboardView();
  }
}

function renderHeaderTripSelect() {
  const sel = document.getElementById('headerTripSelect');
  const tripsArr = Object.values(store.trips).sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
  sel.innerHTML = tripsArr.map(t =>
    `<option value="${escapeHtml(t.id)}">${escapeHtml(t.tripTitle)}</option>`
  ).join('');
  sel.value = store.activeTripId;
}

function populateCurrencySelects(trip) {
  const inCur = document.getElementById('inCurrency');
  const filterCur = document.getElementById('filterCurrency');
  const prevIn = inCur.value || trip.defaultCurrency || 'THB';
  const prevFilter = filterCur.value || 'ALL';

  const codes = Object.keys(trip.rates || DEFAULT_RATES);
  if (!codes.includes('TWD')) codes.unshift('TWD');

  inCur.innerHTML = codes.map(c => `<option value="${escapeHtml(c)}">${escapeHtml(getCurrencyLabel(c))}</option>`).join('');
  inCur.value = codes.includes(prevIn) ? prevIn : (codes.includes(trip.defaultCurrency) ? trip.defaultCurrency : 'TWD');

  filterCur.innerHTML = `<option value="ALL">全部幣別</option>` + codes.map(c => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join('');
  filterCur.value = (prevFilter === 'ALL' || codes.includes(prevFilter)) ? prevFilter : 'ALL';
}

function populateMemberAndFilterSelects(trip) {
  const inPayer = document.getElementById('inPayer');
  const filterPayer = document.getElementById('filterPayer');
  const filterCat = document.getElementById('filterCategory');

  const prevPayer = inPayer.value;
  const prevFilterPayer = filterPayer.value || 'ALL';
  const prevFilterCat = filterCat.value || 'ALL';

  inPayer.innerHTML = trip.members.map(m => `<option value="${escapeHtml(m)}">${escapeHtml(m)}</option>`).join('');
  if (trip.members.includes(prevPayer)) {
    inPayer.value = prevPayer;
  } else if (trip.members.includes(store.editorName)) {
    inPayer.value = store.editorName;
  }

  filterPayer.innerHTML = `<option value="ALL">全部付款人</option>` + trip.members.map(m => `<option value="${escapeHtml(m)}">${escapeHtml(m)}</option>`).join('');
  filterPayer.value = prevFilterPayer;

  filterCat.innerHTML = `<option value="ALL">全部分類</option>` + CATEGORIES.map(c => `<option value="${c.id}">${c.icon} ${c.id}</option>`).join('');
  filterCat.value = prevFilterCat;
}

// =========================================================================
// 4. 多行程總覽儀表板
// =========================================================================
function renderDashboardView() {
  const tripsArr = Object.values(store.trips);
  let grandTotal = 0;
  let grandBudget = 0;
  let grandTxCount = 0;
  let topTrip = null;
  let topTripAmt = -1;

  const tripSummaries = tripsArr.map(t => {
    const s = computeTripStats(t);
    grandTotal += s.totalTwd;
    grandBudget += t.budgetTwd;
    grandTxCount += t.expenses.length;
    if (s.totalTwd > topTripAmt) {
      topTripAmt = s.totalTwd;
      topTrip = t;
    }
    return { trip: t, stats: s };
  }).sort((a, b) => (b.trip.startDate || '').localeCompare(a.trip.startDate || ''));

  document.getElementById('dashTripCount').textContent = `${tripsArr.length} 個行程`;
  document.getElementById('dashTotalTwd').textContent = `NT$ ${grandTotal.toLocaleString()}`;
  document.getElementById('dashTotalTx').textContent = `共 ${grandTxCount} 筆消費明細`;
  document.getElementById('dashTotalBudget').textContent = `NT$ ${grandBudget.toLocaleString()}`;
  const usagePct = grandBudget > 0 ? Math.round((grandTotal / grandBudget) * 100) : 0;
  document.getElementById('dashBudgetUsage').textContent = `總預算使用率 ${usagePct}%`;
  document.getElementById('dashTopTrip').textContent = topTrip ? topTrip.tripTitle : '—';
  document.getElementById('dashTopTripAmt').textContent = topTrip ? `NT$ ${topTripAmt.toLocaleString()}` : 'NT$ 0';

  if (typeof Chart !== 'undefined') {
    const ctx = document.getElementById('dashboardTripsChart').getContext('2d');
    if (dashboardChartInstance) dashboardChartInstance.destroy();
    dashboardChartInstance = new Chart(ctx, {
      type: 'bar',
      data: {
        labels: tripSummaries.map(x => x.trip.tripTitle),
        datasets: [
          {
            label: '實際花費 (TWD)',
            data: tripSummaries.map(x => x.stats.totalTwd),
            backgroundColor: '#F43F5E',
            borderRadius: 6
          },
          {
            label: '設定預算 (TWD)',
            data: tripSummaries.map(x => x.trip.budgetTwd),
            backgroundColor: '#CBD5E1',
            borderRadius: 6
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { position: 'top' } },
        scales: { y: { beginAtZero: true } }
      }
    });
  }

  const cardsEl = document.getElementById('dashboardTripCards');
  cardsEl.innerHTML = tripSummaries.map(({ trip, stats }) => {
    const isActive = trip.id === store.activeTripId;
    const pct = trip.budgetTwd > 0 ? Math.min(100, Math.round((stats.totalTwd / trip.budgetTwd) * 100)) : 0;
    const over = stats.totalTwd > trip.budgetTwd && trip.budgetTwd > 0;
    const dateStr = trip.startDate && trip.endDate ? `${trip.startDate} ~ ${trip.endDate}` : (trip.startDate || '未設定日期');
    return `
      <div class="bg-white rounded-2xl border ${isActive ? 'border-teal-500 ring-2 ring-teal-500/20' : 'border-slate-200'} p-5 shadow-sm flex flex-col justify-between gap-4">
        <div>
          <div class="flex items-start justify-between gap-2">
            <div class="min-w-0">
              <div class="flex items-center gap-1.5">
                <h4 class="font-black text-base text-slate-900 truncate">${escapeHtml(trip.tripTitle)}</h4>
                ${isActive ? '<span class="px-2 py-0.5 bg-teal-100 text-teal-700 text-[10px] font-bold rounded-full shrink-0">目前檢視</span>' : ''}
              </div>
              <div class="text-xs text-slate-500 mt-1">📍 ${escapeHtml(trip.destination || '未設定地點')} • 📅 ${escapeHtml(dateStr)}</div>
            </div>
            <button onclick="deleteTrip('${escapeHtml(trip.id)}')" title="刪除行程" class="text-slate-300 hover:text-rose-500 text-sm p-1">🗑️</button>
          </div>

          <div class="grid grid-cols-2 gap-2 mt-4 bg-slate-50 p-3 rounded-xl">
            <div>
              <div class="text-[11px] text-slate-500">總花費</div>
              <div class="font-black text-base text-slate-900">NT$ ${stats.totalTwd.toLocaleString()}</div>
            </div>
            <div>
              <div class="text-[11px] text-slate-500">筆數 / 旅伴</div>
              <div class="font-bold text-sm text-slate-700">${trip.expenses.length} 筆 • ${trip.members.length} 人</div>
            </div>
          </div>

          <div class="mt-3">
            <div class="flex justify-between text-[11px] font-bold mb-1">
              <span class="text-slate-500">預算進度 (NT$ ${trip.budgetTwd.toLocaleString()})</span>
              <span class="${over ? 'text-rose-600' : 'text-teal-700'}">${pct}%</span>
            </div>
            <div class="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
              <div class="h-full rounded-full ${over ? 'bg-rose-500' : 'bg-teal-500'}" style="width:${pct}%"></div>
            </div>
          </div>
        </div>

        <div class="flex gap-2 pt-1">
          <button onclick="selectTrip('${escapeHtml(trip.id)}')" class="flex-1 py-2 bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold rounded-xl transition">
            進入記帳
          </button>
          <button onclick="exportTripExcel('${escapeHtml(trip.id)}')" class="px-3 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-bold rounded-xl border border-emerald-200 transition">
            📊 Excel
          </button>
          <button onclick="duplicateTrip('${escapeHtml(trip.id)}')" title="複製行程範本" class="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition">
            複製
          </button>
        </div>
      </div>
    `;
  }).join('');
}

function openTripModal() {
  const today = new Date().toISOString().split('T')[0];
  document.getElementById('newTripTitle').value = '';
  document.getElementById('newTripDest').value = '';
  document.getElementById('newTripStart').value = today;
  document.getElementById('newTripEnd').value = today;
  const curSel = document.getElementById('newTripCurrency');
  curSel.innerHTML = Object.keys(DEFAULT_RATES).map(c => `<option value="${c}">${getCurrencyLabel(c)}</option>`).join('');
  curSel.value = 'JPY';
  document.getElementById('newTripMembers').value = getActiveTrip().members.join(', ');
  openModal('tripModal');
}

function createNewTrip() {
  const title = document.getElementById('newTripTitle').value.trim();
  if (!title) {
    alert('請輸入行程名稱！');
    return;
  }
  const dest = document.getElementById('newTripDest').value.trim();
  const startDate = document.getElementById('newTripStart').value;
  const endDate = document.getElementById('newTripEnd').value;
  const budgetTwd = parseFloat(document.getElementById('newTripBudget').value) || 0;
  const defaultCurrency = document.getElementById('newTripCurrency').value || 'TWD';
  const membersRaw = document.getElementById('newTripMembers').value;
  const members = Array.from(new Set(membersRaw.split(/[,，、\s]+/).map(s => s.trim()).filter(Boolean)));

  const id = 'trip_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
  const now = new Date().toISOString();
  store.trips[id] = normalizeTrip({
    id,
    tripTitle: title,
    destination: dest,
    startDate,
    endDate,
    defaultCurrency,
    budgetTwd,
    members: members.length ? members : ['阿賢'],
    rates: { ...getActiveTrip().rates },
    ratesUpdatedAt: getActiveTrip().ratesUpdatedAt || '',
    updatedAt: now,
    deletedIds: [],
    expenses: []
  });
  store.activeTripId = id;
  store.tripsIndexUpdatedAt = now;

  closeModal('tripModal');
  saveLocalStore(true);
  switchMainView('trip');
  showToast(`已建立行程「${title}」`, 'success');
}

function duplicateTrip(tripId) {
  const src = store.trips[tripId];
  if (!src) return;
  const id = 'trip_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
  const now = new Date().toISOString();
  store.trips[id] = normalizeTrip({
    ...src,
    id,
    tripTitle: `${src.tripTitle} (副本)`,
    updatedAt: now,
    deletedIds: [],
    expenses: []
  });
  store.tripsIndexUpdatedAt = now;
  saveLocalStore(true);
  renderDashboardView();
  showToast('已複製行程設定（含旅伴與匯率）', 'success');
}

function deleteTrip(tripId) {
  const ids = Object.keys(store.trips);
  if (ids.length <= 1) {
    alert('至少需保留一個行程！');
    return;
  }
  const target = store.trips[tripId];
  if (!target || !confirm(`確定要刪除行程「${target.tripTitle}」及其所有消費明細嗎？`)) return;

  delete store.trips[tripId];
  if (!store.deletedTripIds.includes(tripId)) {
    store.deletedTripIds.push(tripId);
  }
  store.tripsIndexUpdatedAt = new Date().toISOString();
  if (store.activeTripId === tripId) {
    store.activeTripId = Object.keys(store.trips)[0];
  }
  saveLocalStore(true);
  renderAll();
  showToast(`已刪除行程「${target.tripTitle}」`);
}

// =========================================================================
// 5. 記帳表單與編輯功能
// =========================================================================
function renderCategoryButtons() {
  const grid = document.getElementById('categoryGrid');
  grid.innerHTML = CATEGORIES.map(cat => {
    const active = cat.id === selectedCategory;
    return `
      <button type="button" onclick="selectCategory('${cat.id}')"
        class="py-2 px-2 rounded-xl border text-xs font-bold flex items-center justify-center gap-1 transition ${
          active
            ? 'bg-teal-600 text-white border-teal-600 shadow-sm'
            : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
        }">
        <span>${cat.icon}</span>
        <span>${cat.id}</span>
      </button>
    `;
  }).join('');
}

function selectCategory(catId) {
  selectedCategory = catId;
  renderCategoryButtons();
}

function onCurrencyOrAmountChange() {
  const cur = document.getElementById('inCurrency').value || 'TWD';
  document.getElementById('customRateCurLabel').textContent = cur;
  updateLiveTwdPreview();
}

function toggleCustomTxRate() {
  const box = document.getElementById('customTxRateBox');
  box.classList.toggle('hidden');
  if (!box.classList.contains('hidden')) {
    const trip = getActiveTrip();
    const cur = document.getElementById('inCurrency').value;
    const inp = document.getElementById('inCustomRate');
    if (!inp.value) inp.value = trip.rates[cur] || 1;
  }
  updateLiveTwdPreview();
}

function clearCustomTxRate() {
  document.getElementById('inCustomRate').value = '';
  document.getElementById('customTxRateBox').classList.add('hidden');
  updateLiveTwdPreview();
}

function updateLiveTwdPreview() {
  const trip = getActiveTrip();
  const amt = parseFloat(document.getElementById('inAmount').value) || 0;
  const cur = document.getElementById('inCurrency').value || 'TWD';
  const customInp = parseFloat(document.getElementById('inCustomRate').value);
  const isCustomVisible = !document.getElementById('customTxRateBox').classList.contains('hidden');
  const rate = (isCustomVisible && !isNaN(customInp) && customInp > 0) ? customInp : (trip.rates[cur] || 1);
  const twd = Math.round(amt * rate);
  document.getElementById('liveTwdPreview').textContent =
    `約合台幣：NT$ ${twd.toLocaleString()} (1 ${cur} = ${rate} TWD${isCustomVisible && customInp > 0 ? ' • 自訂' : ''})`;
}

function onSplitModeChange() {
  const mode = document.getElementById('inSplit').value;
  document.getElementById('customSplitBox').classList.toggle('hidden', mode !== 'CUSTOM');
}

function renderCustomSplitCheckboxes(trip, checkedList = null) {
  const wrap = document.getElementById('customSplitMembers');
  const selected = checkedList || trip.members;
  wrap.innerHTML = trip.members.map(m => {
    const isChecked = selected.includes(m);
    return `
      <label class="inline-flex items-center gap-1.5 px-2.5 py-1 bg-white border border-slate-200 rounded-lg text-xs font-bold cursor-pointer">
        <input type="checkbox" class="custom-split-chk rounded text-teal-600" value="${escapeHtml(m)}" ${isChecked ? 'checked' : ''}>
        <span>${escapeHtml(m)}</span>
      </label>
    `;
  }).join('');
}

function handleSaveExpense(e) {
  e.preventDefault();
  const trip = getActiveTrip();
  const editingId = document.getElementById('editingTxId').value;
  const title = document.getElementById('inTitle').value.trim();
  const date = document.getElementById('inDate').value;
  const currency = document.getElementById('inCurrency').value;
  const amount = parseFloat(document.getElementById('inAmount').value);
  const payer = document.getElementById('inPayer').value;
  const split = document.getElementById('inSplit').value;
  const note = document.getElementById('inNote').value.trim();

  if (!title || isNaN(amount) || amount <= 0) return;

  const isCustomRateOpen = !document.getElementById('customTxRateBox').classList.contains('hidden');
  const customRateVal = parseFloat(document.getElementById('inCustomRate').value);
  const customRate = (isCustomRateOpen && !isNaN(customRateVal) && customRateVal > 0) ? customRateVal : null;
  const rateUsed = customRate || trip.rates[currency] || 1;

  let splitMembers = [];
  if (split === 'CUSTOM') {
    splitMembers = Array.from(document.querySelectorAll('.custom-split-chk:checked')).map(el => el.value);
    if (!splitMembers.length) {
      alert('請至少勾選一位分攤成員！');
      return;
    }
  }

  const now = new Date().toISOString();
  if (editingId) {
    const idx = trip.expenses.findIndex(tx => tx.id === editingId);
    if (idx !== -1) {
      trip.expenses[idx] = {
        ...trip.expenses[idx],
        date,
        title,
        category: selectedCategory,
        currency,
        amount,
        rateUsed,
        customRate,
        payer,
        split,
        splitMembers,
        note,
        updatedAt: now
      };
      showToast(`已更新「${title}」`, 'success');
    }
  } else {
    const newTx = {
      id: 'tx_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
      date,
      title,
      category: selectedCategory,
      currency,
      amount,
      rateUsed,
      customRate,
      payer,
      split,
      splitMembers,
      note,
      createdBy: store.editorName || payer,
      updatedAt: now
    };
    trip.expenses.unshift(newTx);
    showToast(`已記一筆「${title}」`, 'success');
  }

  trip.expenses.sort((a, b) => b.date.localeCompare(a.date));
  trip.updatedAt = now;
  store.tripsIndexUpdatedAt = now;

  resetExpenseForm();
  saveLocalStore(true);
  renderAll();
}

function editExpense(txId) {
  const trip = getActiveTrip();
  const tx = trip.expenses.find(t => t.id === txId);
  if (!tx) return;

  document.getElementById('editingTxId').value = tx.id;
  document.getElementById('formTitleLabel').textContent = '編輯旅遊花費';
  document.getElementById('btnSubmitExpense').textContent = '💾 儲存修改並自動同步';
  document.getElementById('btnCancelEdit').classList.remove('hidden');

  document.getElementById('inTitle').value = tx.title;
  document.getElementById('inDate').value = tx.date;
  document.getElementById('inCurrency').value = tx.currency;
  document.getElementById('inAmount').value = tx.amount;
  document.getElementById('inPayer').value = tx.payer;
  document.getElementById('inSplit').value = tx.split;
  document.getElementById('inNote').value = tx.note || '';

  selectedCategory = tx.category;
  renderCategoryButtons();

  if (tx.customRate && tx.customRate > 0) {
    document.getElementById('customTxRateBox').classList.remove('hidden');
    document.getElementById('inCustomRate').value = tx.customRate;
  } else {
    document.getElementById('customTxRateBox').classList.add('hidden');
    document.getElementById('inCustomRate').value = '';
  }

  onSplitModeChange();
  if (tx.split === 'CUSTOM') {
    renderCustomSplitCheckboxes(trip, tx.splitMembers);
  }

  onCurrencyOrAmountChange();
  if (window.innerWidth < 1024) switchMobileTab('add');
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function resetExpenseForm() {
  document.getElementById('editingTxId').value = '';
  document.getElementById('formTitleLabel').textContent = '新增旅遊花費';
  document.getElementById('btnSubmitExpense').textContent = '＋ 儲存消費並自動同步';
  document.getElementById('btnCancelEdit').classList.add('hidden');
  document.getElementById('inTitle').value = '';
  document.getElementById('inAmount').value = '';
  document.getElementById('inNote').value = '';
  document.getElementById('inSplit').value = 'SHARED';
  document.getElementById('customSplitBox').classList.add('hidden');
  clearCustomTxRate();
}

function deleteExpense(txId) {
  const trip = getActiveTrip();
  const tx = trip.expenses.find(t => t.id === txId);
  if (!tx || !confirm(`確定要刪除「${tx.title}」嗎？`)) return;

  trip.expenses = trip.expenses.filter(t => t.id !== txId);
  if (!trip.deletedIds.includes(txId)) trip.deletedIds.push(txId);
  const now = new Date().toISOString();
  trip.updatedAt = now;
  store.tripsIndexUpdatedAt = now;

  if (document.getElementById('editingTxId').value === txId) {
    resetExpenseForm();
  }
  saveLocalStore(true);
  renderAll();
  showToast('已刪除該筆消費');
}

// =========================================================================
// 6. 分帳結算、視覺化統計與明細篩選
// =========================================================================
function renderMemberSettlement(trip, stats) {
  const listEl = document.getElementById('memberSummaryList');
  const balances = [];

  listEl.innerHTML = trip.members.map(m => {
    const paid = Math.round(stats.paidByMember[m] || 0);
    const shouldPay = Math.round(stats.shareByMember[m] || 0);
    const net = paid - shouldPay;
    balances.push({ name: m, net });

    const badge = net > 0
      ? `<span class="text-emerald-600 font-bold">應收回 NT$ ${net.toLocaleString()}</span>`
      : net < 0
      ? `<span class="text-rose-600 font-bold">應支付 NT$ ${Math.abs(net).toLocaleString()}</span>`
      : `<span class="text-slate-400 font-medium">已結清</span>`;

    return `
      <div class="flex items-center justify-between text-xs py-1.5 border-b border-slate-100 last:border-0">
        <div>
          <span class="font-bold text-slate-800">${escapeHtml(m)}</span>
          <span class="text-slate-400 ml-1">墊付 NT$ ${paid.toLocaleString()} / 應付 NT$ ${shouldPay.toLocaleString()}</span>
        </div>
        <div>${badge}</div>
      </div>
    `;
  }).join('');

  const transfers = computeMinimumTransfers(balances);
  const pathEl = document.getElementById('settlementPaths');
  pathEl.innerHTML = transfers.length
    ? transfers.map(t => `<div class="font-bold text-slate-800">• ${escapeHtml(t.from)} ➔ 轉給 ${escapeHtml(t.to)}：NT$ ${t.amount.toLocaleString()}</div>`).join('')
    : '<div class="text-slate-400">目前所有成員帳目已平衡，無需轉帳。</div>';
}

function copySettlementText() {
  const trip = getActiveTrip();
  const pathsText = Array.from(document.querySelectorAll('#settlementPaths div')).map(el => el.textContent).join('\n');
  const total = document.getElementById('kpiTotalTwd').textContent;
  const msg = `🌴【${trip.tripTitle}】分帳結算\n團隊總花費：${total}\n\n轉帳建議：\n${pathsText}`;
  navigator.clipboard.writeText(msg).then(() => showToast('已複製結算明細，可貼到 LINE 群組！', 'success'));
}

function switchChartMode(mode) {
  currentChartMode = mode;
  ['Category', 'Daily', 'Member'].forEach(k => {
    const btn = document.getElementById('chartTab' + k);
    const active = k.toLowerCase() === mode;
    btn.className = active
      ? 'px-3 py-1 rounded-lg bg-white text-slate-900 shadow-sm'
      : 'px-3 py-1 rounded-lg text-slate-600 hover:text-slate-900';
  });
  const trip = getActiveTrip();
  renderCharts(trip, computeTripStats(trip));
}

function renderCharts(trip, stats) {
  const catWrap = document.getElementById('chartCategoryWrap');
  const barWrap = document.getElementById('chartBarWrap');

  if (currentChartMode === 'category') {
    catWrap.classList.remove('hidden');
    barWrap.classList.add('hidden');

    if (typeof Chart !== 'undefined') {
      const ctx = document.getElementById('categoryChart').getContext('2d');
      const labels = CATEGORIES.map(c => c.id);
      const data = CATEGORIES.map(c => stats.catTotals[c.id] || 0);
      const colors = CATEGORIES.map(c => c.color);

      if (categoryChartInstance) categoryChartInstance.destroy();
      categoryChartInstance = new Chart(ctx, {
        type: 'doughnut',
        data: { labels, datasets: [{ data, backgroundColor: colors, borderWidth: 2, borderColor: '#ffffff' }] },
        options: { responsive: true, maintainAspectRatio: false, cutout: '65%', plugins: { legend: { display: false } } }
      });
    }

    document.getElementById('categoryLegendList').innerHTML = CATEGORIES.map(c => {
      const amt = stats.catTotals[c.id] || 0;
      const pct = stats.totalTwd > 0 ? Math.round((amt / stats.totalTwd) * 100) : 0;
      return `
        <div class="flex items-center justify-between">
          <div class="flex items-center gap-2">
            <span class="w-2.5 h-2.5 rounded-full shrink-0" style="background:${c.color}"></span>
            <span class="font-medium text-slate-700">${c.icon} ${c.id}</span>
          </div>
          <div class="font-bold text-slate-900">NT$ ${amt.toLocaleString()} <span class="text-slate-400 font-normal">(${pct}%)</span></div>
        </div>
      `;
    }).join('');
  } else {
    catWrap.classList.add('hidden');
    barWrap.classList.remove('hidden');
    if (typeof Chart === 'undefined') return;

    const ctx = document.getElementById('barChart').getContext('2d');
    if (barChartInstance) barChartInstance.destroy();

    if (currentChartMode === 'daily') {
      const dates = Object.keys(stats.dateTotals).sort();
      barChartInstance = new Chart(ctx, {
        type: 'bar',
        data: {
          labels: dates.length ? dates : ['尚無資料'],
          datasets: [{
            label: '當日總花費 (TWD)',
            data: dates.length ? dates.map(d => stats.dateTotals[d]) : [0],
            backgroundColor: '#0D9488',
            borderRadius: 6
          }]
        },
        options: { responsive: true, maintainAspectRatio: false, scales: { y: { beginAtZero: true } } }
      });
    } else {
      barChartInstance = new Chart(ctx, {
        type: 'bar',
        data: {
          labels: trip.members,
          datasets: [
            {
              label: '已墊付金額 (TWD)',
              data: trip.members.map(m => Math.round(stats.paidByMember[m] || 0)),
              backgroundColor: '#0EA5E9',
              borderRadius: 6
            },
            {
              label: '應分攤金額 (TWD)',
              data: trip.members.map(m => Math.round(stats.shareByMember[m] || 0)),
              backgroundColor: '#F59E0B',
              borderRadius: 6
            }
          ]
        },
        options: { responsive: true, maintainAspectRatio: false, scales: { y: { beginAtZero: true } } }
      });
    }
  }
}

function resetFilters() {
  document.getElementById('filterKeyword').value = '';
  document.getElementById('filterCategory').value = 'ALL';
  document.getElementById('filterPayer').value = 'ALL';
  document.getElementById('filterCurrency').value = 'ALL';
  document.getElementById('filterSplit').value = 'ALL';
  document.getElementById('filterStartDate').value = '';
  document.getElementById('filterEndDate').value = '';
  document.getElementById('filterSort').value = 'DATE_DESC';
  renderExpenseList();
}

function renderExpenseList() {
  const trip = getActiveTrip();
  const kw = document.getElementById('filterKeyword').value.trim().toLowerCase();
  const fCat = document.getElementById('filterCategory').value;
  const fPayer = document.getElementById('filterPayer').value;
  const fCur = document.getElementById('filterCurrency').value;
  const fSplit = document.getElementById('filterSplit').value;
  const fStart = document.getElementById('filterStartDate').value;
  const fEnd = document.getElementById('filterEndDate').value;
  const sortMode = document.getElementById('filterSort').value;

  const filtered = trip.expenses.filter(tx => {
    if (fCat !== 'ALL' && tx.category !== fCat) return false;
    if (fPayer !== 'ALL' && tx.payer !== fPayer) return false;
    if (fCur !== 'ALL' && tx.currency !== fCur) return false;
    if (fSplit !== 'ALL' && tx.split !== fSplit) return false;
    if (fStart && tx.date < fStart) return false;
    if (fEnd && tx.date > fEnd) return false;
    if (kw) {
      const hay = `${tx.title} ${tx.note || ''} ${tx.category} ${tx.payer}`.toLowerCase();
      if (!hay.includes(kw)) return false;
    }
    return true;
  });

  filtered.sort((a, b) => {
    if (sortMode === 'DATE_ASC') return a.date.localeCompare(b.date);
    if (sortMode === 'AMT_DESC') return toTwd(b, trip) - toTwd(a, trip);
    if (sortMode === 'AMT_ASC') return toTwd(a, trip) - toTwd(b, trip);
    return b.date.localeCompare(a.date);
  });

  const filteredTwd = filtered.reduce((sum, tx) => sum + toTwd(tx, trip), 0);
  document.getElementById('filteredSummaryBadge').textContent =
    `顯示 ${filtered.length} / ${trip.expenses.length} 筆 • 小計 NT$ ${filteredTwd.toLocaleString()}`;

  const container = document.getElementById('expenseListContainer');
  if (!filtered.length) {
    container.innerHTML = `<div class="text-center py-10 text-sm text-slate-400">尚無符合篩選條件的消費紀錄</div>`;
    return;
  }

  container.innerHTML = filtered.map(tx => {
    const catObj = CATEGORIES.find(c => c.id === tx.category) || CATEGORIES[5];
    const twd = toTwd(tx, trip);
    let splitBadge = `<span class="px-1.5 py-0.5 bg-teal-50 text-teal-700 rounded text-[10px] font-bold">全員均分</span>`;
    if (tx.split === 'PERSONAL') {
      splitBadge = `<span class="px-1.5 py-0.5 bg-amber-100 text-amber-800 rounded text-[10px] font-bold">個人自付</span>`;
    } else if (tx.split === 'CUSTOM') {
      const cnt = (tx.splitMembers || []).length;
      splitBadge = `<span class="px-1.5 py-0.5 bg-indigo-100 text-indigo-700 rounded text-[10px] font-bold">指定 ${cnt} 人</span>`;
    }

    return `
      <div class="flex items-center justify-between p-3 rounded-xl border border-slate-100 bg-slate-50/70 hover:bg-slate-50 transition gap-2">
        <div class="flex items-center gap-3 min-w-0">
          <div class="w-10 h-10 rounded-xl flex items-center justify-center text-lg shrink-0 bg-white border border-slate-200/70">
            ${catObj.icon}
          </div>
          <div class="min-w-0">
            <div class="font-bold text-sm text-slate-900 truncate">${escapeHtml(tx.title)}</div>
            <div class="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 mt-0.5">
              <span>${escapeHtml(tx.date)}</span>
              <span>•</span>
              <span class="font-bold text-slate-700">${escapeHtml(tx.payer)} 墊付</span>
              ${splitBadge}
              ${tx.note ? `<span class="text-slate-400 truncate max-w-[140px]">📝 ${escapeHtml(tx.note)}</span>` : ''}
            </div>
          </div>
        </div>
        <div class="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <div class="text-right mr-1">
            <div class="font-black text-sm text-slate-900">NT$ ${twd.toLocaleString()}</div>
            ${tx.currency !== 'TWD' ? `<div class="text-[11px] text-slate-400">${escapeHtml(tx.currency)} ${tx.amount.toLocaleString()}</div>` : ''}
          </div>
          <button onclick="editExpense('${escapeHtml(tx.id)}')" title="編輯" class="p-1.5 rounded-lg text-slate-400 hover:text-teal-600 hover:bg-white transition">✏️</button>
          <button onclick="deleteExpense('${escapeHtml(tx.id)}')" title="刪除" class="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-white transition">🗑️</button>
        </div>
      </div>
    `;
  }).join('');
}

// =========================================================================
// 7. 匯率設定、試算器與即時匯率抓取
// =========================================================================
function renderRateInputsGrid(trip) {
  const grid = document.getElementById('rateInputsGrid');
  grid.innerHTML = Object.entries(trip.rates)
    .filter(([k]) => k !== 'TWD')
    .map(([cur, val]) => `
      <div class="flex items-center justify-between bg-slate-50 px-2.5 py-2 rounded-xl border border-slate-200">
        <span class="font-bold text-xs text-slate-700">${escapeHtml(getCurrencyLabel(cur))}</span>
        <input type="number" step="any" data-cur="${escapeHtml(cur)}" value="${val}" oninput="updateQuickConverter()"
          class="rate-input w-20 text-right bg-white border border-slate-200 rounded-lg px-1.5 py-0.5 text-xs font-bold">
      </div>
    `).join('');

  const convSel = document.getElementById('convCurrency');
  if (convSel) {
    const prev = convSel.value || trip.defaultCurrency || 'THB';
    const codes = Object.keys(trip.rates).filter(c => c !== 'TWD');
    convSel.innerHTML = codes.map(c => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join('');
    convSel.value = codes.includes(prev) ? prev : (codes[0] || 'USD');
    updateQuickConverter();
  }
}

function updateQuickConverter() {
  const amt = parseFloat(document.getElementById('convAmount').value) || 0;
  const cur = document.getElementById('convCurrency').value;
  const inp = document.querySelector(`.rate-input[data-cur="${cur}"]`);
  const trip = getActiveTrip();
  const rate = inp ? (parseFloat(inp.value) || 1) : (trip.rates[cur] || 1);
  document.getElementById('convResult').textContent = `NT$ ${Math.round(amt * rate).toLocaleString()}`;
}

async function fetchLiveRates() {
  const btn = document.getElementById('btnFetchLiveRates');
  btn.disabled = true;
  btn.textContent = '⏳ 抓取中...';
  try {
    let twdBasedRates = null;
    try {
      const res = await fetch('https://open.er-api.com/v6/latest/TWD');
      if (res.ok) {
        const data = await res.json();
        if (data && data.rates) twdBasedRates = data.rates;
      }
    } catch (e) {}

    if (!twdBasedRates) {
      const res2 = await fetch('https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/twd.json');
      if (res2.ok) {
        const data2 = await res2.json();
        if (data2 && data2.twd) {
          twdBasedRates = {};
          Object.entries(data2.twd).forEach(([k, v]) => {
            twdBasedRates[k.toUpperCase()] = v;
          });
        }
      }
    }

    if (!twdBasedRates) throw new Error('無法取得網路匯率');

    const inputs = document.querySelectorAll('.rate-input');
    let updatedCount = 0;
    inputs.forEach(inp => {
      const cur = inp.dataset.cur;
      const perTwd = twdBasedRates[cur];
      if (perTwd && perTwd > 0) {
        const valInTwd = 1 / perTwd;
        inp.value = valInTwd < 0.05 ? Number(valInTwd.toFixed(5)) : Number(valInTwd.toFixed(4));
        updatedCount++;
      }
    });

    updateQuickConverter();
    document.getElementById('ratesUpdatedLabel').textContent = `已抓入即時匯率 (${new Date().toLocaleString()})，請點擊下方儲存套用`;
    showToast(`已更新 ${updatedCount} 種幣別即時匯率！`, 'success');
  } catch (err) {
    alert('抓取即時匯率失敗，請檢查網路連線或手動輸入自訂匯率。');
  } finally {
    btn.disabled = false;
    btn.textContent = '🌐 抓取即時匯率';
  }
}

function addCustomCurrency() {
  const code = document.getElementById('newCurCode').value.trim().toUpperCase();
  const rate = parseFloat(document.getElementById('newCurRate').value);
  if (!code || code.length < 2 || isNaN(rate) || rate <= 0) {
    alert('請輸入正確的幣別代碼與大於 0 的對台幣匯率！');
    return;
  }
  const trip = getActiveTrip();
  trip.rates[code] = rate;
  document.getElementById('newCurCode').value = '';
  document.getElementById('newCurRate').value = '';
  renderRateInputsGrid(trip);
  showToast(`已加入幣別 ${code}`);
}

function saveTripSettings() {
  const trip = getActiveTrip();
  const title = document.getElementById('cfgTripTitle').value.trim();
  const dest = document.getElementById('cfgTripDest').value.trim();
  const startDate = document.getElementById('cfgStartDate').value;
  const endDate = document.getElementById('cfgEndDate').value;
  const budget = parseFloat(document.getElementById('cfgBudget').value);

  if (title) trip.tripTitle = title;
  trip.destination = dest;
  trip.startDate = startDate;
  trip.endDate = endDate;
  if (!isNaN(budget) && budget >= 0) trip.budgetTwd = budget;

  document.querySelectorAll('.rate-input').forEach(inp => {
    const cur = inp.dataset.cur;
    const val = parseFloat(inp.value);
    if (!isNaN(val) && val > 0) trip.rates[cur] = val;
  });

  if (document.getElementById('chkRecalcUnlocked').checked) {
    trip.expenses.forEach(tx => {
      if (!tx.customRate && trip.rates[tx.currency]) {
        tx.rateUsed = trip.rates[tx.currency];
      }
    });
  }

  const now = new Date().toISOString();
  trip.ratesUpdatedAt = now;
  trip.updatedAt = now;
  store.tripsIndexUpdatedAt = now;

  saveLocalStore(true);
  renderAll();
  closeModal('rateModal');
  showToast('已儲存行程與匯率設定', 'success');
}

function saveMembers() {
  const trip = getActiveTrip();
  const raw = document.getElementById('cfgMembersInput').value;
  const list = Array.from(new Set(raw.split(/[,，、\s]+/).map(s => s.trim()).filter(Boolean)));
  if (!list.length) {
    alert('請至少輸入一位旅伴名稱！');
    return;
  }
  trip.members = list;
  const now = new Date().toISOString();
  trip.updatedAt = now;
  store.tripsIndexUpdatedAt = now;

  saveLocalStore(true);
  renderAll();
  closeModal('memberModal');
  showToast('已更新旅伴名單', 'success');
}

function openIdentityModal() {
  const trip = getActiveTrip();
  document.getElementById('identityQuickList').innerHTML = trip.members.map(m => `
    <button type="button" onclick="saveIdentity('${escapeHtml(m)}')"
      class="px-3 py-1.5 rounded-xl border text-xs font-bold transition ${
        store.editorName === m
          ? 'bg-teal-600 text-white border-teal-600'
          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
      }">
      ${escapeHtml(m)}
    </button>
  `).join('');
  document.getElementById('customIdentityInput').value = store.editorName || '';
  openModal('identityModal');
}

function saveIdentity(name) {
  const clean = String(name || '').trim();
  if (!clean) return;
  store.editorName = clean;
  const trip = getActiveTrip();
  if (!trip.members.includes(clean)) {
    trip.members.push(clean);
    trip.updatedAt = new Date().toISOString();
  }
  saveLocalStore(true);
  renderAll();
  closeModal('identityModal');
  showToast(`已切換編輯身分為「${clean}」`, 'success');
}

// =========================================================================
// 8. Excel 報表產生與匯出（一個旅程一個 Excel 檔案）
// =========================================================================
function buildTripWorkbook(trip) {
  if (typeof XLSX === 'undefined') {
    throw new Error('Excel 產生器尚未載入完成');
  }
  const wb = XLSX.utils.book_new();
  const stats = computeTripStats(trip);

  const txRows = trip.expenses.map(tx => {
    const rate = getTxRate(tx, trip);
    const twd = toTwd(tx, trip);
    let splitLabel = '全員均分';
    let splitDetail = trip.members.join(', ');
    if (tx.split === 'PERSONAL') {
      splitLabel = '個人自付';
      splitDetail = tx.payer;
    } else if (tx.split === 'CUSTOM') {
      splitLabel = '指定成員';
      splitDetail = (tx.splitMembers || []).join(', ');
    }
    return {
      '日期': tx.date,
      '消費項目': tx.title,
      '分類': tx.category,
      '幣別': tx.currency,
      '原幣金額': tx.amount,
      '換算匯率': rate,
      '折合台幣(TWD)': twd,
      '墊付人': tx.payer,
      '分攤方式': splitLabel,
      '分攤成員': splitDetail,
      '備註': tx.note || '',
      '紀錄ID': tx.id
    };
  });

  txRows.push({
    '日期': '合計',
    '消費項目': `共 ${trip.expenses.length} 筆`,
    '分類': '',
    '幣別': 'TWD',
    '原幣金額': '',
    '換算匯率': '',
    '折合台幣(TWD)': stats.totalTwd,
    '墊付人': '',
    '分攤方式': '',
    '分攤成員': '',
    '備註': '',
    '紀錄ID': ''
  });

  const ws1 = XLSX.utils.json_to_sheet(txRows);
  ws1['!cols'] = [
    { wch: 12 }, { wch: 24 }, { wch: 12 }, { wch: 8 },
    { wch: 12 }, { wch: 10 }, { wch: 15 }, { wch: 12 },
    { wch: 12 }, { wch: 20 }, { wch: 22 }, { wch: 22 }
  ];
  XLSX.utils.book_append_sheet(wb, ws1, '旅遊消費明細');

  const summaryRows = [
    { '項目': '行程名稱', '數值': trip.tripTitle, '備註': trip.destination || '' },
    { '項目': '行程日期', '數值': `${trip.startDate || '-'} ~ ${trip.endDate || '-'}`, '備註': `共 ${stats.tripDays} 天` },
    { '項目': '團隊總花費 (TWD)', '數值': stats.totalTwd, '備註': `總預算 NT$ ${trip.budgetTwd.toLocaleString()}` },
    { '項目': '剩餘預算 (TWD)', '數值': trip.budgetTwd - stats.totalTwd, '備註': `日均花費 NT$ ${stats.dailyAvg.toLocaleString()}` },
    { '項目': '', '數值': '', '備註': '' },
    { '項目': '【旅伴分帳結算】', '數值': '已墊付金額(TWD)', '備註': '應分攤 / 結算差額' }
  ];

  const balances = [];
  trip.members.forEach(m => {
    const paid = Math.round(stats.paidByMember[m] || 0);
    const should = Math.round(stats.shareByMember[m] || 0);
    const net = paid - should;
    balances.push({ name: m, net });
    summaryRows.push({
      '項目': m,
      '數值': paid,
      '備註': `應付 NT$ ${should.toLocaleString()} | ${net >= 0 ? `應收回 NT$ ${net.toLocaleString()}` : `應支付 NT$ ${Math.abs(net).toLocaleString()}`}`
    });
  });

  const transfers = computeMinimumTransfers(balances);
  summaryRows.push({ '項目': '', '數值': '', '備註': '' });
  summaryRows.push({ '項目': '【轉帳結算建議】', '數值': '金額(TWD)', '備註': '說明' });
  if (transfers.length) {
    transfers.forEach(t => {
      summaryRows.push({ '項目': `${t.from} ➔ ${t.to}`, '數值': t.amount, '備註': '建議轉帳結清' });
    });
  } else {
    summaryRows.push({ '項目': '全體已結清', '數值': 0, '備註': '無須轉帳' });
  }

  summaryRows.push({ '項目': '', '數值': '', '備註': '' });
  summaryRows.push({ '項目': '【各分類花費統計】', '數值': '折合台幣(TWD)', '備註': '佔比' });
  CATEGORIES.forEach(c => {
    const amt = stats.catTotals[c.id] || 0;
    const pct = stats.totalTwd > 0 ? Math.round((amt / stats.totalTwd) * 100) + '%' : '0%';
    summaryRows.push({ '項目': c.id, '數值': amt, '備註': pct });
  });

  const ws2 = XLSX.utils.json_to_sheet(summaryRows);
  ws2['!cols'] = [{ wch: 24 }, { wch: 18 }, { wch: 36 }];
  XLSX.utils.book_append_sheet(wb, ws2, '分帳結算與統計');

  const rateRows = Object.entries(trip.rates).map(([cur, rate]) => ({
    '幣別': cur,
    '對台幣(TWD)匯率': rate,
    '更新時間': trip.ratesUpdatedAt || trip.updatedAt || ''
  }));
  const ws3 = XLSX.utils.json_to_sheet(rateRows);
  ws3['!cols'] = [{ wch: 12 }, { wch: 18 }, { wch: 26 }];
  XLSX.utils.book_append_sheet(wb, ws3, '匯率設定');

  return wb;
}

function exportTripExcel(tripId) {
  const trip = store.trips[tripId];
  if (!trip) return;
  try {
    const wb = buildTripWorkbook(trip);
    const filename = `${sanitizeFilename(trip.tripTitle)}_旅遊記帳報表.xlsx`;
    XLSX.writeFile(wb, filename);
    showToast(`已匯出「${filename}」`, 'success');
  } catch (err) {
    alert('Excel 匯出失敗：' + err.message);
  }
}

function exportAllTripsExcel() {
  const trips = Object.values(store.trips);
  if (!trips.length) return;
  if (!confirm(`即將為 ${trips.length} 個旅程各自產生並下載 1 個獨立的 Excel (.xlsx) 檔案，確定繼續嗎？`)) return;
  trips.forEach((trip, idx) => {
    setTimeout(() => exportTripExcel(trip.id), idx * 350);
  });
}

function exportTripJson(tripId) {
  const trip = store.trips[tripId];
  if (!trip) return;
  const blob = new Blob([JSON.stringify(trip, null, 2)], { type: 'application/json;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${sanitizeFilename(trip.tripTitle)}_${trip.id}.json`;
  a.click();
}

function importLocalFile(event) {
  const file = event.target.files[0];
  if (!file) return;
  const reader = new FileReader();

  reader.onload = (e) => {
    try {
      if (file.name.toLowerCase().endsWith('.json')) {
        const parsed = JSON.parse(e.target.result);
        if (!parsed || !Array.isArray(parsed.expenses)) {
          alert('JSON 格式不正確，須包含 expenses 陣列！');
          return;
        }
        const id = parsed.id || ('trip_imp_' + Date.now());
        const trip = normalizeTrip({ ...parsed, id });
        store.trips[id] = trip;
        store.activeTripId = id;
        store.tripsIndexUpdatedAt = new Date().toISOString();
        saveLocalStore(true);
        renderAll();
        closeModal('githubModal');
        showToast(`已匯入行程「${trip.tripTitle}」(${trip.expenses.length} 筆)`, 'success');
      } else {
        const data = new Uint8Array(e.target.result);
        const wb = XLSX.read(data, { type: 'array' });
        const sheet = wb.Sheets[wb.SheetNames[0]];
        const rows = XLSX.utils.sheet_to_json(sheet);
        const trip = getActiveTrip();
        const existingIds = new Set(trip.expenses.map(tx => tx.id));
        let added = 0;

        rows.forEach((r, idx) => {
          const title = r['消費項目'] || r['title'];
          const amt = parseFloat(r['原幣金額'] || r['金額'] || r['amount']);
          if (title && !isNaN(amt) && amt > 0 && r['日期'] !== '合計') {
            const id = String(r['紀錄ID'] || ('tx_xlsx_' + Date.now() + '_' + idx));
            if (!existingIds.has(id)) {
              const splitRaw = String(r['分攤方式'] || r['split'] || '');
              trip.expenses.unshift({
                id,
                date: String(r['日期'] || new Date().toISOString().split('T')[0]).slice(0, 10),
                title: String(title).trim(),
                category: String(r['分類'] || '其他雜支').trim(),
                currency: String(r['幣別'] || 'TWD').trim().toUpperCase(),
                amount: amt,
                rateUsed: parseFloat(r['換算匯率'] || r['匯率']) || (trip.rates[String(r['幣別'] || 'TWD').toUpperCase()] || 1),
                customRate: null,
                payer: String(r['墊付人'] || trip.members[0]).trim(),
                split: splitRaw.includes('自付') ? 'PERSONAL' : splitRaw.includes('指定') ? 'CUSTOM' : 'SHARED',
                splitMembers: String(r['分攤成員'] || '').split(/[,，]\s*/).filter(Boolean),
                note: String(r['備註'] || ''),
                createdBy: store.editorName,
                updatedAt: new Date().toISOString()
              });
              added++;
            }
          }
        });

        trip.updatedAt = new Date().toISOString();
        saveLocalStore(true);
        renderAll();
        closeModal('githubModal');
        showToast(`成功匯入 ${added} 筆消費到目前行程！`, 'success');
      }
    } catch (err) {
      alert('匯入失敗：' + err.message);
    }
  };

  if (file.name.toLowerCase().endsWith('.json')) {
    reader.readAsText(file, 'utf-8');
  } else {
    reader.readAsArrayBuffer(file);
  }
  event.target.value = '';
}

// =========================================================================
// 9. GitHub 雲端同步引擎
// =========================================================================
function isGitHubReadReady() {
  return Boolean(ghConfig.owner && ghConfig.repo);
}

function isGitHubWriteReady() {
  return Boolean(ghConfig.owner && ghConfig.repo && ghConfig.token);
}

function scheduleGitHubSync() {
  clearTimeout(debounceSyncTimer);
  debounceSyncTimer = setTimeout(() => syncWithGitHub(true), 1400);
}

function updateSyncStatus(state, text) {
  const dot = document.getElementById('syncDot');
  const label = document.getElementById('syncStatusText');
  const btn = document.getElementById('headerSyncBtn');
  const btnLabel = document.getElementById('githubBtnLabel');

  label.textContent = text;
  if (state === 'connected') {
    dot.className = 'w-2 h-2 rounded-full bg-emerald-500';
    btn.className = 'px-2.5 sm:px-3.5 py-1.5 text-xs sm:text-sm font-bold bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg shadow-sm transition flex items-center gap-1.5';
    btnLabel.textContent = '已同步 GitHub';
  } else if (state === 'syncing') {
    dot.className = 'w-2 h-2 rounded-full bg-sky-500 animate-ping';
    btnLabel.textContent = '同步中...';
  } else if (state === 'error') {
    dot.className = 'w-2 h-2 rounded-full bg-rose-500';
    btn.className = 'px-2.5 sm:px-3.5 py-1.5 text-xs sm:text-sm font-bold bg-rose-600 hover:bg-rose-700 text-white rounded-lg shadow-sm transition flex items-center gap-1.5';
    btnLabel.textContent = '同步失敗';
  } else {
    dot.className = 'w-2 h-2 rounded-full bg-amber-500';
    btn.className = 'px-2.5 sm:px-3.5 py-1.5 text-xs sm:text-sm font-bold bg-slate-900 hover:bg-slate-800 text-white rounded-lg shadow-sm transition flex items-center gap-1.5';
    btnLabel.textContent = 'GitHub 同步';
  }
}

function encodeGitHubPath(path) {
  return path.split('/').map(encodeURIComponent).join('/');
}

async function ghGetFile(path) {
  const url = `https://api.github.com/repos/${encodeURIComponent(ghConfig.owner)}/${encodeURIComponent(ghConfig.repo)}/contents/${encodeGitHubPath(path)}?ref=${encodeURIComponent(ghConfig.branch || 'main')}&t=${Date.now()}`;
  const headers = { Accept: 'application/vnd.github+json' };
  if (ghConfig.token) headers.Authorization = `Bearer ${ghConfig.token}`;

  const res = await fetch(url, { headers });
  if (res.status === 404) return null;
  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    throw new Error(`GitHub 讀取失敗 (${res.status}): ${errBody.message || path}`);
  }
  const data = await res.json();
  return {
    sha: data.sha,
    contentText: data.content ? base64ToUtf8(data.content) : ''
  };
}

function assertPrivateTripRepository(repoInfo) {
  if (repoInfo?.private !== true || repoInfo?.visibility !== 'private') {
    throw new Error('為保護帳目，僅能同步到私人 GitHub 儲存庫。可繼續在本機記帳並匯出 Excel。');
  }
}

async function ghPutFile(path, base64Content, message, sha = null) {
  const {owner, repo, branch, token} = ghConfig;
  const repoUrl = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`;
  const repoRes = await fetch(repoUrl, { cache: 'no-store', headers: {
    Accept: 'application/vnd.github+json', Authorization: `Bearer ${token}`
  } });
  if (!repoRes.ok) throw new Error('無法確認儲存庫為私人，已停止上傳。');
  assertPrivateTripRepository(await repoRes.json());
  const url = `${repoUrl}/contents/${encodeGitHubPath(path)}`;
  const body = {
    message,
    content: base64Content,
    branch: branch || 'main'
  };
  if (sha) body.sha = sha;

  const res = await fetch(url, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(body)
  });

  if (res.status === 409) {
    const conflictErr = new Error('SHA_CONFLICT');
    conflictErr.code = 409;
    throw conflictErr;
  }
  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    throw new Error(`GitHub 寫入失敗 (${res.status}): ${errBody.message || path}`);
  }
  return await res.json();
}

function mergeTrips(localTrip, remoteTrip) {
  if (!localTrip) return normalizeTrip(remoteTrip);
  if (!remoteTrip) return normalizeTrip(localTrip);

  const mergedDeleted = new Set([
    ...(localTrip.deletedIds || []),
    ...(remoteTrip.deletedIds || [])
  ]);

  const txMap = new Map();
  const ingest = (list) => {
    (list || []).forEach(tx => {
      if (!tx || !tx.id || mergedDeleted.has(tx.id)) return;
      const prev = txMap.get(tx.id);
      if (!prev) {
        txMap.set(tx.id, tx);
      } else {
        const tNew = new Date(tx.updatedAt || 0).getTime();
        const tOld = new Date(prev.updatedAt || 0).getTime();
        if (tNew >= tOld) txMap.set(tx.id, tx);
      }
    });
  };
  ingest(remoteTrip.expenses);
  ingest(localTrip.expenses);

  const localTime = new Date(localTrip.updatedAt || 0).getTime();
  const remoteTime = new Date(remoteTrip.updatedAt || 0).getTime();
  const newerMeta = localTime >= remoteTime ? localTrip : remoteTrip;

  const mergedExpenses = Array.from(txMap.values()).sort((a, b) => b.date.localeCompare(a.date));

  return normalizeTrip({
    ...newerMeta,
    id: localTrip.id,
    deletedIds: Array.from(mergedDeleted),
    expenses: mergedExpenses,
    updatedAt: new Date(Math.max(localTime, remoteTime)).toISOString()
  });
}

async function syncTripWithGitHub(tripId, readOnly = false) {
  const path = `trips/${tripId}.json`;
  for (let attempt = 0; attempt < 2; attempt++) {
    const remote = await ghGetFile(path);
    let remoteTrip = null;
    if (remote && remote.contentText) {
      try { remoteTrip = JSON.parse(remote.contentText); } catch (e) {}
    }

    const localTrip = store.trips[tripId];
    const merged = mergeTrips(localTrip, remoteTrip);
    store.trips[tripId] = merged;

    if (readOnly) return false;

    const remoteStr = remoteTrip ? JSON.stringify(normalizeTrip(remoteTrip)) : '';
    const mergedStr = JSON.stringify(merged);

    if (!remote || remoteStr !== mergedStr) {
      try {
        await ghPutFile(
          path,
          utf8ToBase64(JSON.stringify(merged, null, 2)),
          `sync: update ${merged.tripTitle} (${merged.expenses.length} expenses)`,
          remote ? remote.sha : null
        );

        if (ghConfig.syncExcel && typeof XLSX !== 'undefined') {
          const excelPath = `excel/${sanitizeFilename(merged.tripTitle)}_${merged.id}.xlsx`;
          const existingExcel = await ghGetFile(excelPath).catch(() => null);
          const wb = buildTripWorkbook(merged);
          const xlsxBase64 = XLSX.write(wb, { type: 'base64', bookType: 'xlsx' });
          await ghPutFile(
            excelPath,
            xlsxBase64,
            `excel: export ${merged.tripTitle}`,
            existingExcel ? existingExcel.sha : null
          );
        }
        return true;
      } catch (err) {
        if (err.code === 409 && attempt === 0) continue;
        throw err;
      }
    }
    return false;
  }
  return false;
}

async function pullPublicFromGitHub() {
  ghConfig.owner = document.getElementById('ghOwner').value.trim() || DEFAULT_GH_OWNER;
  ghConfig.repo = document.getElementById('ghRepo').value.trim() || DEFAULT_GH_REPO;
  ghConfig.branch = document.getElementById('ghBranch').value.trim() || DEFAULT_GH_BRANCH;
  localStorage.setItem(GH_CFG_KEY, JSON.stringify(ghConfig));
  closeModal('githubModal');
  await runGitHubSync(false, true);
}

async function syncWithGitHub(isBackground = false) {
  if (!isGitHubWriteReady()) {
    if (!isBackground) openModal('githubModal');
    return;
  }
  await runGitHubSync(isBackground, false);
}

async function runGitHubSync(isBackground, readOnly) {
  if (!isGitHubReadReady()) return;
  if (isSyncing) return;
  isSyncing = true;
  updateSyncStatus('syncing', readOnly ? '正在從 GitHub 拉取資料...' : `正在同步 GitHub (${ghConfig.repo})...`);

  try {
    const repoHeaders = { Accept: 'application/vnd.github+json' };
    if (ghConfig.token) repoHeaders.Authorization = `Bearer ${ghConfig.token}`;

    const repoRes = await fetch(`https://api.github.com/repos/${encodeURIComponent(ghConfig.owner)}/${encodeURIComponent(ghConfig.repo)}`, {
      headers: repoHeaders
    });
    if (!repoRes.ok) {
      const err = await repoRes.json().catch(() => ({}));
      throw new Error(`無法存取倉庫 ${ghConfig.owner}/${ghConfig.repo} (${repoRes.status})：${err.message || '請確認倉庫名稱與 Token 權限'}`);
    }
    const repoInfo = await repoRes.json();
    if (!readOnly) assertPrivateTripRepository(repoInfo);
    if (!ghConfig.branch && repoInfo.default_branch) {
      ghConfig.branch = repoInfo.default_branch;
    }

    const indexPath = 'trips/index.json';
    const remoteIndexFile = await ghGetFile(indexPath);
    let remoteIndex = null;
    if (remoteIndexFile && remoteIndexFile.contentText) {
      try { remoteIndex = JSON.parse(remoteIndexFile.contentText); } catch (e) {}
    }

    const deletedTripIds = new Set([
      ...(store.deletedTripIds || []),
      ...((remoteIndex && remoteIndex.deletedTripIds) || [])
    ]);
    store.deletedTripIds = Array.from(deletedTripIds);

    store.deletedTripIds.forEach(delId => {
      if (store.trips[delId]) delete store.trips[delId];
    });

    const remoteTripIds = (remoteIndex && Array.isArray(remoteIndex.trips))
      ? remoteIndex.trips.map(t => t.id).filter(id => id && !deletedTripIds.has(id))
      : [];
    const allTripIds = Array.from(new Set([...Object.keys(store.trips), ...remoteTripIds]));

    let anyChanged = false;
    for (const tid of allTripIds) {
      const pushed = await syncTripWithGitHub(tid, readOnly);
      if (pushed) anyChanged = true;
    }

    normalizeStore();

    if (!readOnly) {
      const newIndexObj = {
        version: 2,
        updatedAt: new Date().toISOString(),
        deletedTripIds: store.deletedTripIds,
        trips: Object.values(store.trips).map(t => ({
          id: t.id,
          tripTitle: t.tripTitle,
          destination: t.destination,
          startDate: t.startDate,
          endDate: t.endDate,
          updatedAt: t.updatedAt
        }))
      };

      const remoteTripsCount = remoteIndex && remoteIndex.trips ? remoteIndex.trips.length : -1;
      if (!remoteIndexFile || anyChanged || remoteTripsCount !== newIndexObj.trips.length) {
        await ghPutFile(
          indexPath,
          utf8ToBase64(JSON.stringify(newIndexObj, null, 2)),
          `sync: update trips index (${newIndexObj.trips.length} trips)`,
          remoteIndexFile ? remoteIndexFile.sha : null
        );
      }
    }

    saveLocalStore(false);
    renderAll();

    const hhmm = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    updateSyncStatus('connected', readOnly ? `已唯讀拉取 GitHub (${hhmm})` : `已同步 GitHub (${hhmm})`);
    if (!readOnly) document.getElementById('githubBanner').classList.add('hidden');
    if (!isBackground) showToast(readOnly ? '已從 GitHub 拉取最新帳本！' : 'GitHub 雙向同步完成！', 'success');
  } catch (err) {
    console.error(err);
    updateSyncStatus('error', err.message || 'GitHub 同步失敗');
    if (!isBackground) alert('GitHub 同步失敗：\n' + err.message);
  } finally {
    isSyncing = false;
  }
}

function saveGitHubConfigAndSync() {
  const owner = document.getElementById('ghOwner').value.trim();
  const repo = document.getElementById('ghRepo').value.trim() || DEFAULT_GH_REPO;
  const branch = document.getElementById('ghBranch').value.trim() || DEFAULT_GH_BRANCH;
  const token = document.getElementById('ghToken').value.trim();

  if (!owner) {
    alert('請填寫 GitHub 使用者帳號 (Owner)！');
    document.getElementById('ghOwner').focus();
    return;
  }
  if (!token) {
    alert('請貼上 GitHub Personal Access Token (PAT)！\n若尚未建立，可點擊「前往建立 Token」產生（需開啟 Contents: Read and write 權限）。');
    document.getElementById('ghToken').focus();
    return;
  }

  ghConfig.owner = owner;
  ghConfig.repo = repo;
  ghConfig.branch = branch;
  ghConfig.token = token;
  ghConfig.autoSync = document.getElementById('ghAutoSync').checked;
  ghConfig.syncExcel = document.getElementById('ghSyncExcel').checked;

  const editorName = document.getElementById('ghEditorName').value.trim();
  if (editorName) store.editorName = editorName;

  localStorage.setItem(GH_CFG_KEY, JSON.stringify(ghConfig));
  saveLocalStore(false);
  closeModal('githubModal');
  renderAll();
  syncWithGitHub(false);
}

function toggleTokenVisibility() {
  const inp = document.getElementById('ghToken');
  inp.type = inp.type === 'password' ? 'text' : 'password';
}

function copyInviteLink() {
  const owner = document.getElementById('ghOwner').value.trim() || ghConfig.owner;
  const repo = document.getElementById('ghRepo').value.trim() || ghConfig.repo || DEFAULT_GH_REPO;
  const branch = document.getElementById('ghBranch').value.trim() || ghConfig.branch || DEFAULT_GH_BRANCH;
  if (!owner) {
    alert('請先填寫 GitHub 使用者帳號 (Owner)！');
    return;
  }
  const base = window.location.href.split('#')[0];
  const url = `${base}#gh=${encodeURIComponent(owner)}/${encodeURIComponent(repo)}@${encodeURIComponent(branch)}`;
  navigator.clipboard.writeText(url).then(() => {
    showToast('已複製旅伴共編連結（不含私密 Token）！', 'success');
  });
}

function dismissBanner() {
  localStorage.setItem('te_hide_banner', '1');
  document.getElementById('githubBanner').classList.add('hidden');
}

// =========================================================================
// 10. 彈窗與手機導覽列控制
// =========================================================================
function openModal(id) {
  const trip = getActiveTrip();
  if (id === 'rateModal') {
    document.getElementById('cfgTripTitle').value = trip.tripTitle;
    document.getElementById('cfgTripDest').value = trip.destination || '';
    document.getElementById('cfgStartDate').value = trip.startDate || '';
    document.getElementById('cfgEndDate').value = trip.endDate || '';
    document.getElementById('cfgBudget').value = trip.budgetTwd;
    document.getElementById('ratesUpdatedLabel').textContent = trip.ratesUpdatedAt
      ? `上次更新：${new Date(trip.ratesUpdatedAt).toLocaleString()}`
      : '尚未抓取網路即時匯率';
    renderRateInputsGrid(trip);
  } else if (id === 'memberModal') {
    document.getElementById('cfgMembersInput').value = trip.members.join(', ');
  } else if (id === 'githubModal') {
    document.getElementById('ghOwner').value = ghConfig.owner || DEFAULT_GH_OWNER;
    document.getElementById('ghRepo').value = ghConfig.repo || DEFAULT_GH_REPO;
    document.getElementById('ghBranch').value = ghConfig.branch || DEFAULT_GH_BRANCH;
    document.getElementById('ghToken').value = ghConfig.token || '';
    document.getElementById('ghEditorName').value = store.editorName || '';
    document.getElementById('ghAutoSync').checked = ghConfig.autoSync !== false;
    document.getElementById('ghSyncExcel').checked = ghConfig.syncExcel !== false;
  }
  document.getElementById(id).classList.remove('hidden');
}

function closeModal(id) {
  document.getElementById(id).classList.add('hidden');
}

function initMobileLayout() {
  if (window.innerWidth < 1024) {
    switchMobileTab('add');
  }
  window.addEventListener('resize', () => {
    if (window.innerWidth >= 1024) {
      ['tabAdd', 'tabOverview', 'tabList', 'tabSettle', 'kpiSection'].forEach(id => {
        document.getElementById(id).classList.remove('hidden');
      });
    } else {
      switchMobileTab(currentMobileTab);
    }
  });
}

function switchMobileTab(tab) {
  currentMobileTab = tab;
  if (currentMainView === 'dashboard') {
    switchMainView('trip');
  }
  if (window.innerWidth >= 1024) return;

  document.getElementById('kpiSection').classList.toggle('hidden', tab !== 'overview');
  document.getElementById('tabOverview').classList.toggle('hidden', tab !== 'overview');
  document.getElementById('tabAdd').classList.toggle('hidden', tab !== 'add');
  document.getElementById('tabList').classList.toggle('hidden', tab !== 'list');
  document.getElementById('tabSettle').classList.toggle('hidden', tab !== 'settle');

  const map = {
    overview: 'mNavOverview',
    add: 'mNavAdd',
    list: 'mNavList',
    settle: 'mNavSettle'
  };
  Object.entries(map).forEach(([k, navId]) => {
    const el = document.getElementById(navId);
    if (k === 'add') {
      el.className = `flex flex-col items-center justify-center gap-0.5 ${tab === 'add' ? 'text-rose-600' : 'text-slate-500'}`;
    } else {
      el.className = `flex flex-col items-center justify-center gap-0.5 ${tab === k ? 'text-teal-600' : 'text-slate-500'}`;
    }
  });
}
