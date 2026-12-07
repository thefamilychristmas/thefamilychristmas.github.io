// Credentials arrive only through hidden stdin, never shell arguments or files.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
if (!process.argv.includes('--public')) console.log('Ready for service test JSON on stdin (input is hidden).');
const config = process.argv.includes('--public') ? {
  url: JSON.parse(await readFile('backend/service.json','utf8')).serviceUrl,
  code: JSON.parse(await readFile('.local/signup-settings.json','utf8')).familyCode
} : await new Promise((resolve, reject) => {
  let input = ''; const terminal = process.stdin.isTTY;
  if (terminal) process.stdin.setRawMode(true);
  process.stdin.setEncoding('utf8');
  const read = chunk => {
    input += chunk;
    if (!/[\r\n]/.test(input)) return;
    process.stdin.off('data', read); if (terminal) process.stdin.setRawMode(false); process.stdin.pause();
    try { resolve(JSON.parse(input)); } catch { reject(new Error('Invalid test settings')); }
  };
  process.stdin.on('data', read); process.stdin.resume();
});
const headers = {Origin:'https://thefamilychristmas.github.io',...(config.token?{'OAI-Sites-Authorization': `Bearer ${config.token}`}:{})};
async function call(body) {
  const response = await fetch(config.url + '/api/menu-signups', {method:body?'POST':'GET',
    headers:{...headers,...(body?{'Content-Type':'application/json'}:{})},
    ...(body?{body:JSON.stringify(body)}:{}), signal:AbortSignal.timeout(20000)});
  let value; try { value=await response.json(); } catch { throw new Error(`Service returned HTTP ${response.status} instead of its API response`); }
  return {response,value};
}
let receipt, dishId;
try {
  const first=await call(); assert.equal(first.response.status,200); assert.equal(first.value.available,true);
  assert.equal(first.value.items.length,12);
  assert.equal(first.response.headers.get('Access-Control-Allow-Origin'),'https://thefamilychristmas.github.io');
  dishId=first.value.items.find(item=>!item.person)?.dishId; assert(dishId);
  const denied=await call({action:'claim',dishId,person:'Connection Test',code:'incorrect-test-code'});
  assert.equal(denied.response.status,403);
  const saved=await call({action:'claim',dishId,person:'Connection Test',code:config.code});
  assert.equal(saved.response.status,201); receipt=saved.value.receipt;
  const reread=await call(); assert.equal(reread.value.items.find(item=>item.dishId===dishId).person,'Connection Test');
  const conflict=await call({action:'claim',dishId,person:'Other Test',code:config.code});
  assert.equal(conflict.response.status,409);
  console.log('PASS: hosted database saves and reloads names, rejects incorrect codes, preserves claimed dishes, and permits the GitHub website origin.');
} finally {
  if (receipt) {
    const cancelled=await call({action:'cancel',dishId,receipt,code:config.code});
    assert.equal(cancelled.response.status,200);
    console.log('PASS: service test claim removed.');
  }
}
