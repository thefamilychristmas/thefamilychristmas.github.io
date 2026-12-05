// Shared by the local preview and the deployable signup service.
// Storage must provide an atomic claim so two visitors cannot overwrite each other.
const json = (value, status = 200, headers = {}) => new Response(JSON.stringify(value), {
  status, headers: {'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers}
});
const hash = async value => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))))
  .map(byte => byte.toString(16).padStart(2, '0')).join('');
function equalHashes(a, b) {
  let difference = a.length ^ b.length;
  for (let i = 0; i < a.length; i++) difference |= a.charCodeAt(i) ^ (b.charCodeAt(i) || 0);
  return difference === 0;
}
export function menuDishId(year, food) {
  return `${year}-${food.normalize('NFKD').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '')}`;
}
async function readBody(request) {
  const reader = request.body?.getReader();
  if (!reader) throw new Error('Missing request');
  const chunks = []; let length = 0;
  while (true) {
    const {value, done} = await reader.read();
    if (done) break;
    length += value.length;
    if (length > 4096) { await reader.cancel(); throw new Error('Request too large'); }
    chunks.push(value);
  }
  const bytes = new Uint8Array(length); let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
  return JSON.parse(new TextDecoder().decode(bytes));
}
export function createMenuSignupApi({getSite, store, familyCode, allowedOrigin}) {
  return async function handle(request) {
    const origin = request.headers.get('Origin');
    if (origin && origin !== allowedOrigin) return json({error: 'This website is not allowed.'}, 403);
    const headers = origin ? {'Access-Control-Allow-Origin': allowedOrigin, 'Vary': 'Origin'} : {};
    const reply = (value, status = 200) => json(value, status, headers);
    if (request.method === 'OPTIONS') return new Response(null, {status: 204, headers: {
      ...headers, 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type'
    }});
    if (!['GET', 'POST'].includes(request.method)) return reply({error: 'Method not allowed.'}, 405);
    try {
      const site = await getSite();
      const dishes = site.menu.map(item => ({...item, dishId: menuDishId(site.year, item.food)}));
      if (new Set(dishes.map(item => item.dishId)).size !== dishes.length) throw new Error('Duplicate dishes');
      const snapshot = async () => {
        const claims = await store.list();
        return {available: Boolean(familyCode), requiresCode: true, items: dishes.map(item => ({
          dishId: item.dishId, food: item.food,
          person: item.person || claims[item.dishId]?.person || '',
          source: item.person ? 'preset' : claims[item.dishId] ? 'signup' : 'open'
        }))};
      };
      if (request.method === 'GET') return reply(await snapshot());
      if (!familyCode) return reply({error: 'Sign-ups are not open yet. Please check back soon.'}, 503);
      if (!request.headers.get('Content-Type')?.startsWith('application/json')) return reply({error: 'Please send a valid sign-up.'}, 415);
      let body;
      try { body = await readBody(request); } catch { return reply({error: 'Please send a valid sign-up.'}, 400); }
      if (!body || typeof body !== 'object') return reply({error: 'Please send a valid sign-up.'}, 400);
      if (typeof body.code !== 'string' || body.code.length > 100 || !equalHashes(await hash(body.code), await hash(familyCode))) {
        return reply({error: 'That family code didn’t match. Please try again.'}, 403);
      }
      const dish = dishes.find(item => item.dishId === body.dishId);
      if (!dish) return reply({error: 'This dish is no longer on the menu. Please refresh.'}, 404);
      if (dish.person) return reply({error: `${dish.food} is already assigned to ${dish.person}.`}, 409);
      if (body.action === 'cancel') {
        if (typeof body.receipt !== 'string' || body.receipt.length > 100 || !await store.cancel(dish.dishId, await hash(body.receipt))) {
          return reply({error: 'Only the person who made this sign-up can cancel it from this browser.'}, 403);
        }
        return reply(await snapshot());
      }
      if (body.action !== 'claim') return reply({error: 'Please send a valid sign-up.'}, 400);
      const person = typeof body.person === 'string' ? body.person.trim().replace(/\s+/g, ' ') : '';
      if (!person || person.length > 60 || /[<>\p{Cc}\p{Cf}]/u.test(person)) return reply({error: 'Please enter a name of 1–60 characters.'}, 400);
      const receipt = crypto.randomUUID();
      if (!await store.claim(dish.dishId, person, await hash(receipt))) {
        return reply({error: 'Someone just signed up for this dish. Please choose another.'}, 409);
      }
      return reply({...await snapshot(), dishId: dish.dishId, receipt}, 201);
    } catch {
      return reply({error: 'We couldn’t save the sign-ups. Please try again shortly.'}, 500);
    }
  };
}
