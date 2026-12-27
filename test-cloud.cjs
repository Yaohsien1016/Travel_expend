const fs = require('node:fs');
const path = require('node:path');
async function verify(source) {
  const data = new Map();
  const assert = (value, name) => { if (!value) throw Error(name); };
  const snap = ref => ({ref, exists:()=>data.has(ref), data:()=>data.get(ref)});
  const writer = () => {
    const changes = [];
    return {
      get:snap, set:(path,value)=>changes.push([path,value]),
      delete:path=>changes.push([path,undefined]),
      update:(path,patch)=>changes.push([path,{...data.get(path),...patch}]),
      commit:()=>changes.forEach(([key,value])=>value===undefined?data.delete(key):data.set(key,value))
    };
  };
  const api = {
    doc:(_, ...parts)=>parts.join('/'), Timestamp:{fromMillis:x=>x},
    writeBatch:writer, onSnapshot:()=>()=>{},
    async runTransaction(_, fn) {
      const tx = writer();
      const result = await fn(tx);
      tx.commit();
      return result;
    }
  };
  const storage = new Map();
  const cache = {setItem:(k,v)=>storage.set(k,v), getItem:k=>storage.get(k)??null,removeItem:k=>storage.delete(k)};
  const make = new Function('window','document','localStorage','sessionStorage','crypto','location','navigator','confirm',
    source.replace('return {init, panel,', 'return {setup(uid,fire,isAnonymous=false){user={uid,isAnonymous};unlocked=true;f=fire}, join, books, flush, init, panel,') +
    '\nstore=createDefaultSeedStore();renderAll=resetExpenseForm=showToast=()=>{}; return {cloud,store,mergeTrips};');
  const elements = {};
  const element = () => ({children:[], append(...items){this.children.push(...items)},
    replaceChildren(){this.children=[]},
    querySelectorAll(){return this.children.map(row=>row.children[0]).filter(box=>box.checked)}});
  const doc = {getElementById:id=>elements[id]??=element(),createElement:element};
  let serial=0;
  const {cloud,store,mergeTrips} = make({addEventListener(){}},doc,cache,cache,
    {randomUUID:()=> 'abc'+(++serial),getRandomValues:x=>x},{origin:'https://test',pathname:'/'},{},()=>true);
  cloud.setup('host',api);
  const original=store.trips[store.activeTripId];
  for (const id of ['second','excluded','shared_foreign','shared_owned']) store.trips[id]={...original,id};
  cloud.books.set('shared_foreign',{owner:'another'});
  cloud.books.set('shared_owned',{owner:'host'});
  cloud.panel();
  doc.getElementById('inviteName').value='小明';
  const boxes=elements.inviteTrips.children.map(row=>row.children[0]);
  assert(!boxes.some(box=>box.value==='shared_foreign'),'no re-sharing');
  assert(boxes.filter(b=>b.checked).length===1,'default selection');
  for(const box of boxes) if(['second','shared_owned'].includes(box.value)) box.checked=true;
  await cloud.invite();
  const code = '0'.repeat(48);
  const id = 'shared_abc1';
  assert(serial===2 && data.get('invites/'+code).tripIds.length===3,'only selected copies');
  assert(data.has('trips/'+id),'create');
  assert(!JSON.parse(storage.get('te_multi_trip_store_v2:host')).trips[id],'local isolation');
  cloud.setup('guest',api);
  assert(!cloud.canManage(id),'recipient cannot manage roster');
  assert(data.get('invites/'+code).issuer==='host' && data.get('invites/'+code).label==='小明','invite metadata');
  data.set('users/guest/books/shared_owned',{code:'previous'});
  assert(await cloud.join(code) === id,'join');
  assert(data.has('users/guest/books/'+id),'membership');
  assert(data.has('users/guest/books/shared_abc2'),'second trip');
  assert(data.get('users/guest/books/shared_owned').code==='previous','existing access untouched');
  assert(!data.has('users/guest/books/excluded')&&!data.has('users/guest/books/shared_foreign'),'isolation');
  data.set('invites/legacy',{tripId:'old',usedBy:null});
  assert(await cloud.join('legacy')==='old','legacy');
  assert(await cloud.join(code) === id,'idempotence');
  data.get('users/guest/books/'+id).disabled=true;
  await cloud.join(code).then(()=>{throw Error('revoked link')},()=>{});
  data.get('users/guest/books/'+id).disabled=false;
  assert(await cloud.join(code)===id,'restore');
  cloud.setup('other',api);
  await cloud.join(code).then(()=>{throw Error('reuse')},()=>{});
  cloud.setup('host',api);
  const trip = store.trips[id];
  const entry = cloud.books.get(id);
  entry.dirty = trip;
  await cloud.flush(id);
  assert(!entry.dirty && !entry.error, 'write transaction');
  const merged = mergeTrips({...trip,expenses:[{id:'a',date:'2026-12-14'}],deletedIds:['c']},
    {...trip,expenses:[{id:'b',date:'2026-12-14'},{id:'c',date:'2026-12-14'}]});
  assert(merged.expenses.map(e=>e.id).sort().join() === 'a,b','merge');
  await cloud.createTrip({...original,tripTitle:'New'});
  const created = store.activeTripId;
  assert(cloud.shared(created) && data.get('trips/'+created).owner==='host','cloud by default');
  assert(data.get('users/host/books/'+created).code===null,'owner membership');
  assert(!data.get('trips/'+created).book.expenses.length,'no copied expenses');
  assert(!JSON.parse(storage.get('te_multi_trip_store_v2:host')).trips[created],'no local copy');
  const before = Object.keys(store.trips).length;
  cloud.setup('guest',api,true);
  await cloud.createTrip(original).then(()=>{throw Error('guest created trip')},()=>{});
  cloud.setup('host',{...api,runTransaction:async()=>{throw Error('offline')}});
  await cloud.createTrip(original).then(()=>{throw Error('unexpected success')},()=>{});
  assert(Object.keys(store.trips).length===before,'failure must not create local trip');
}

const source = ['cloud.js', 'app.js'].map(name => fs.readFileSync(path.join(__dirname, 'js', name), 'utf8')).join('\n');
verify(source).then(() => console.log('Cloud simulation passed')).catch(error => {
  console.error(error);
  process.exitCode = 1;
});
