import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {createMenuSignupApi, menuDishId} from '../server/menu-signups-core.mjs';
import {createFileSignupStore} from '../server/menu-signups-local.mjs';
const origin = 'https://family.example';
const site = {year: 2026, menu: [{food: 'Brisket', person: 'Flora'}, {food: 'Baked Beans', person: ''}, {food: 'Apple Pie', person: ''}]};
const code = 'test-family-code';
const beans = menuDishId(2026, 'Baked Beans');
const pie = menuDishId(2026, 'Apple Pie');
function post(api, body, customOrigin = origin) {
  return api(new Request(`${origin}/api/menu-signups`, {method: 'POST', headers: {'Content-Type': 'application/json', Origin: customOrigin}, body: JSON.stringify(body)}));
}
await test('shared menu sign-ups require a code, persist, and cannot overwrite another claim', async t => {
  const prefix = path.join(tmpdir(), 'family-christmas-signups-');
  const directory = await mkdtemp(prefix);
  const filename = path.join(directory, 'claims.json');
  const options = {getSite: async () => site, store: createFileSignupStore(filename), familyCode: code, allowedOrigin: origin};
  let api = createMenuSignupApi(options);
  try {
    await t.test('initial assignments are preserved without exposing the code', async () => {
      const response = await api(new Request(`${origin}/api/menu-signups`));
      const text = await response.text(); const value = JSON.parse(text);
      assert.equal(value.items[0].person, 'Flora'); assert.equal(value.available, true); assert(!text.includes(code));
    });
    await t.test('wrong code and invalid names never save a claim', async () => {
      assert.equal((await post(api, {action: 'claim', dishId: beans, person: 'Test One', code: 'wrong'})).status, 403);
      assert.equal((await post(api, {action: 'claim', dishId: beans, person: '<script>', code})).status, 400);
      assert.equal((await post(api, {action: 'claim', dishId: beans, person: '   ', code})).status, 400);
      assert.deepEqual(await options.store.list(), {});
    });
    await t.test('assigned dishes cannot be changed', async () => {
      assert.equal((await post(api, {action: 'claim', dishId: menuDishId(2026, 'Brisket'), person: 'Test One', code})).status, 409);
    });
    let receipt;
    await t.test('simultaneous claims produce one winner and one conflict', async () => {
      const responses = await Promise.all(['Test One', 'Test Two'].map(person => post(api, {action: 'claim', dishId: beans, person, code})));
      assert.deepEqual(responses.map(r => r.status).sort(), [201, 409]);
      const winner = await responses.find(r => r.status === 201).json(); receipt = winner.receipt;
      assert.equal(winner.items.find(item => item.dishId === beans).person, 'Test One');
    });
    await t.test('a new server instance reads the saved name', async () => {
      api = createMenuSignupApi({...options, store: createFileSignupStore(filename)});
      const value = await (await api(new Request(`${origin}/api/menu-signups`))).json();
      assert.equal(value.items.find(item => item.dishId === beans).person, 'Test One');
    });
    await t.test('only the matching receipt and code can cancel', async () => {
      assert.equal((await post(api, {action: 'cancel', dishId: beans, receipt: 'wrong', code})).status, 403);
      assert.equal((await post(api, {action: 'cancel', dishId: beans, receipt, code: 'wrong'})).status, 403);
      assert.equal((await post(api, {action: 'cancel', dishId: beans, receipt, code})).status, 200);
      assert.deepEqual(await options.store.list(), {});
    });
    await t.test('cross-origin writes and oversized submissions are rejected', async () => {
      assert.equal((await post(api, {action: 'claim', dishId: pie, person: 'Test', code}, 'https://other.example')).status, 403);
      assert.equal((await post(api, {action: 'claim', dishId: pie, person: 'x'.repeat(5000), code})).status, 400);
    });
    await t.test('a missing family code disables all submissions', async () => {
      const unconfigured = createMenuSignupApi({...options, familyCode: ''});
      const value = await (await unconfigured(new Request(`${origin}/api/menu-signups`))).json();
      assert.equal(value.available, false);
      assert.equal((await post(unconfigured, {action: 'claim', dishId: pie, person: 'Test', code})).status, 503);
    });
  } finally {
    assert(path.resolve(directory).startsWith(path.resolve(prefix)));
    await rm(directory, {recursive: true, force: true});
  }
});
