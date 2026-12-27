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
      update:(path,patch)=>changes.push([path,{...data.get(path),...patch}]),
      commit:()=>changes.forEach(([key,value])=>data.set(key,value))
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
    source.replace('return {init, panel,', 'return {setup(uid,fire){user={uid};f=fire}, join, books, flush, init, panel,') +
    '\nrenderAll=resetExpenseForm=showToast=()=>{}; return {cloud,store,mergeTrips};');
  const {cloud,store,mergeTrips} = make({addEventListener(){}},{getElementById:()=>({})},cache,cache,
    {randomUUID:()=> 'abc',getRandomValues:x=>x},{origin:'https://test',pathname:'/'},{},()=>true);
  cloud.setup('host',api);
  await cloud.invite();
  const code = '0'.repeat(48);
  const id = 'shared_abc';
  assert(data.has('trips/'+id),'create');
  assert(!JSON.parse(storage.get('te_multi_trip_store_v2')).trips[id],'local isolation');
  cloud.setup('guest',api);
  assert(await cloud.join(code) === id,'join');
  assert(data.has('users/guest/books/'+id),'membership');
  assert(await cloud.join(code) === id,'idempotence');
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
}

const source = ['cloud.js', 'app.js'].map(name => fs.readFileSync(path.join(__dirname, 'js', name), 'utf8')).join('\n');
verify(source).then(() => console.log('Cloud simulation passed')).catch(error => {
  console.error(error);
  process.exitCode = 1;
});
