const assert = require('node:assert/strict');
const fs = require('node:fs');
const read = file => fs.readFileSync(require('node:path').join(__dirname,file),'utf8');
const page = read('index.html');
assert.match(page, /id="privateApp" hidden inert/);
assert.ok(page.indexOf('id="appTemplate"') < page.indexOf('id="headerTripSelect"'));
const source = read('js/cloud.js').replace('return {init, panel,',
  'return {connect,setup(dbApi){f=dbApi;auth={}},init,panel,') + '\n' + read('js/app.js');
const nodes = {};
const doc = {createElement:()=>({append(){}}),getElementById:id=>nodes[id]??={
  append(){},
  classList:{add(){},remove(){},toggle(){},contains(){return true}},
  content:{cloneNode:()=>({})},replaceChildren(...children){this.children=children},
  querySelectorAll(){return []}
}};
const reads = [];
const storage = {getItem(key){reads.push(key);return null},setItem(){},removeItem(){}};
const instance = new Function('window','document','localStorage','sessionStorage',source+
  '\nrenderCategoryButtons=renderAll=initMobileLayout=()=>{};return {cloud,current:()=>store};');
const {cloud,current} = instance({addEventListener(){}},doc,storage,storage);
const login = (uid,isAnonymous=false)=>cloud.connect({uid,isAnonymous,getIdToken:async()=>true});
async function test() {
  let docs = [];
  cloud.setup({collection(){},getDocsFromServer:async()=>({docs}),onSnapshot:()=>()=>{}});
  assert.equal(current(),null);
  await cloud.connect(null);
  assert.equal(nodes.privateApp.hidden,true);
  assert.equal(reads.length,0);
  await login('blocked',true);
  assert.equal(current(),null);
  assert.equal(nodes.privateApp.hidden,true);
  await cloud.connect(null);
  await cloud.connect({uid:'expired',getIdToken:async()=>{throw Error('expired')}});
  assert.equal(nodes.privateApp.hidden,true);
  assert.equal(reads.length,0);
  await cloud.connect(null);
  docs=[{data:()=>({disabled:false})}];
  await login('guest',true);
  assert.equal(nodes.profileName.textContent,'訪客 · guest');
  assert.equal(nodes.profileEmail.textContent,'');
  nodes.profileMenu.open=true;
  assert.equal(nodes.privateApp.hidden,false);
  assert.ok(current());
  await cloud.connect(null);
  assert.equal(current(),null);
  assert.equal(nodes.privateApp.children.length,0);
  assert.equal(nodes.profileMenu.open,false);
  assert.equal(nodes.privateApp.hidden,true);
  docs=[];
  await cloud.connect({uid:'owner',displayName:'王小明',email:'owner@example.org',getIdToken:async()=>true});
  assert.equal(nodes.profileName.textContent,'王小明');
  assert.equal(nodes.profileEmail.textContent,'owner@example.org');
  assert.equal(nodes.privateApp.hidden,false);
  assert.deepEqual(reads.filter(k=>k.startsWith('te_multi')),['te_multi_trip_store_v2:guest','te_multi_trip_store_v2:owner']);
}
test().then(()=>console.log('Login and privacy tests passed')).catch(e=>{console.error(e);process.exitCode=1});
