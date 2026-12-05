import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
const directory = path.resolve('../signup-service');
const worker = (await import(pathToFileURL(path.join(directory, 'dist/server/index.js')))).default;
await test('packaged signup Worker uses the D1 schema and handles the real request contract', async () => {
  const database = new DatabaseSync(':memory:');
  database.exec(await readFile(path.join(directory, 'dist/.openai/drizzle/0001_menu_claims.sql'), 'utf8'));
  const DB = {prepare(sql) {
    let args = [];
    return {bind(...values) { args = values; return this; }, async all() { return {results: database.prepare(sql).all(...args)}; },
      async run() { const result = database.prepare(sql).run(...args); return {meta:{changes:result.changes}}; }};
  }};
  const env = {DB, SITE_ORIGIN:'https://thefamilychristmas.github.io', PREVIEW_ORIGIN:'http://127.0.0.1:4287', FAMILY_MENU_CODE:'worker-test-code'};
  const realFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response('Not published yet', {status:404});
  const url = 'https://signup.example/api/menu-signups';
  const post = body => worker.fetch(new Request(url, {method:'POST', headers:{Origin:env.SITE_ORIGIN,'Content-Type':'application/json'}, body:JSON.stringify(body)}), env);
  try {
    const first = await (await worker.fetch(new Request(url, {headers:{Origin:env.PREVIEW_ORIGIN}}),env)).json();
    assert.equal(first.items.length,12); assert.equal(first.items.filter(x=>x.person).length,4);
    const open = first.items.find(x=>x.food==='Baked Beans');
    const denied = await post({action:'claim',dishId:open.dishId,person:'Worker Test',code:'wrong'});
    assert.equal(denied.status,403);
    const saved = await post({action:'claim',dishId:open.dishId,person:'Worker Test',code:env.FAMILY_MENU_CODE});
    assert.equal(saved.status,201); const claim = await saved.json();
    assert.equal(claim.items.find(x=>x.dishId===open.dishId).person,'Worker Test');
    assert.equal((await post({action:'claim',dishId:open.dishId,person:'Other Test',code:env.FAMILY_MENU_CODE})).status,409);
    assert.equal((await post({action:'cancel',dishId:open.dishId,receipt:claim.receipt,code:env.FAMILY_MENU_CODE})).status,200);
    assert.equal(database.prepare('SELECT COUNT(*) AS count FROM menu_claims').get().count,0);
    const cors = await worker.fetch(new Request(url,{method:'OPTIONS',headers:{Origin:env.SITE_ORIGIN}}),env);
    assert.equal(cors.headers.get('Access-Control-Allow-Origin'),env.SITE_ORIGIN);
    const blocked = await worker.fetch(new Request(url,{headers:{Origin:'https://unrelated.example'}}),env);
    assert.equal(blocked.status,403);
  } finally { globalThis.fetch=realFetch; database.close(); }
});
