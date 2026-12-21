import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync,existsSync} from 'node:fs';
const read=path=>readFileSync(new URL('../'+path,import.meta.url));
const root='https://example.test/pincode/';
function boot(){
 const events={},removed=[],requests=[];
 const self={location:new URL('service-worker.js',root),registration:{scope:root},
  clients:{claim:async()=>{}},skipWaiting:async()=>{},addEventListener:(type,fn)=>events[type]=fn};
 const cache={addAll:list=>requests.push(...list),
  match:async key=>requests.some(r=>r.url===new URL(key.url||key,root).href)?'offline':undefined};
 const caches={open:async()=>cache,keys:async()=>['pincode-pwa-v4','zijlijn-v1.12.0','andere-app'],delete:async key=>removed.push(key)};
 vm.runInNewContext(read('service-worker.js').toString(),{self,URL,caches,Request,fetch:async()=>{throw Error('offline');}});
 let result;
 return {requests,removed,run:async type=>{events[type]({waitUntil:p=>result=p});await result;},
  get:async (path,mode='navigate')=>{
    let answer;
    events.fetch({request:{url:new URL(path,root).href,method:'GET',mode},respondWith:p=>answer=p});
    return answer;
  }};
}
test('alle appbestanden voor offline gebruik bestaan, ook de drie installatie-iconen',async()=>{
 const app=boot();await app.run('install');
 const urls=app.requests.map(r=>new URL(r.url||r,root).pathname.slice('/pincode/'.length)||'index.html');
 const missing=urls.filter(path=>!existsSync(new URL('../'+path,import.meta.url)));
 assert.deepEqual(missing,[]);
 for(const path of ['index.html','styles.css','game.js','app.js','refresh.js','storage.js','manifest.webmanifest','icons/apple-touch-icon.png'])assert.ok(urls.includes(path),path);
 const manifest=JSON.parse(read('manifest.webmanifest'));
 for(const icon of [...manifest.icons,{src:'icons/apple-touch-icon.png',sizes:'180x180'}]){
  assert.ok(urls.includes(icon.src.replace(/^.\//,'')));
  const size=Number(icon.sizes.split('x')[0]),png=read(icon.src);
  assert.equal(png.readUInt32BE(16),size);assert.equal(png.readUInt32BE(20),size);
 }
});
test('activeren van Pincode bewaart de caches van andere apps op hetzelfde domein',async()=>{
 const app=boot();await app.run('activate');assert.deepEqual(app.removed,['pincode-pwa-v4']);
});
test('offline start via beginscherm, gedeelde link en oude bladwijzer, andere apps blijven met rust',async()=>{
 const app=boot();await app.run('install');
 for(const url of ['./','index.html','./?source=home','app.html?v=5','game.js'])assert.equal(await app.get(url),'offline',url);
 assert.equal(await app.get('/Voetbal/'),undefined);
 assert.equal(await app.get('onbekend'),undefined);
 assert.equal(await app.get('https://elsewhere.test/'),undefined);
});
