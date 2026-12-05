import {createMenuSignupApi} from '../server/menu-signups-core.mjs';
import menuSnapshot from './menu-snapshot.json' with {type: 'json'};

// This service is separate from GitHub Pages. FAMILY_MENU_CODE is a server secret.
export default {async fetch(request, env) {
  const pathname = new URL(request.url).pathname;
  if (pathname === '/') return new Response('<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Family Christmas sign-up service</title><body style="font:18px/1.6 system-ui;max-width:600px;margin:12vh auto;padding:24px"><h1>Family Christmas</h1><p>This service saves menu sign-ups for our family website.</p><p><a href="https://thefamilychristmas.github.io/#menu">Visit the family Christmas menu</a></p></body></html>', {headers: {'Content-Type': 'text/html; charset=utf-8'}});
  if (pathname !== '/api/menu-signups') return new Response('Not found', {status: 404});
  if (!env.SITE_ORIGIN || !env.DB) return new Response('Service is not configured', {status: 503});
  const siteOrigin = new URL(env.SITE_ORIGIN).origin;
  const store = {
    async list() {
      const {results} = await env.DB.prepare('SELECT dish_id, person FROM menu_claims').all();
      return Object.fromEntries(results.map(row => [row.dish_id, {person: row.person}]));
    },
    async claim(dishId, person, receiptHash) {
      const result = await env.DB.prepare('INSERT OR IGNORE INTO menu_claims (dish_id, person, receipt_hash) VALUES (?, ?, ?)')
        .bind(dishId, person, receiptHash).run();
      return result.meta.changes === 1;
    },
    async cancel(dishId, receiptHash) {
      const result = await env.DB.prepare('DELETE FROM menu_claims WHERE dish_id = ? AND receipt_hash = ?')
        .bind(dishId, receiptHash).run();
      return result.meta.changes === 1;
    }
  };
  const origin = request.headers.get('Origin');
  const allowedOrigin = env.PREVIEW_ORIGIN && origin === env.PREVIEW_ORIGIN ? origin : siteOrigin;
  return createMenuSignupApi({store, familyCode: env.FAMILY_MENU_CODE || '', allowedOrigin,
    getSite: async () => {
      // Stage the API before the matching website changes are published to GitHub.
      // Once the new website is live, its menu remains the source of truth.
      try {
        const response = await fetch(new URL('/data/site.json', siteOrigin), {cache: 'no-store', signal: AbortSignal.timeout(5000)});
        if (response.ok) {
          const site = await response.json();
          if (site.year === menuSnapshot.year && Array.isArray(site.menu) && site.menuSignup?.apiUrl?.startsWith('https://')) return site;
        }
      } catch { /* Use the reviewed menu snapshot until GitHub serves the new site. */ }
      return menuSnapshot;
    }
  })(request);
}};
