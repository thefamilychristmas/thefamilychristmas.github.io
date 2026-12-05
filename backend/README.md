# Shared menu signup service

GitHub Pages serves the website, but cannot run the write API. The local preview implements the complete sign-up flow with persistent file storage; the Worker implements the same API with a shared D1 database for live visitors.

## Local review

The preview reads the family code from the `FAMILY_MENU_CODE` environment variable, or from the ignored `.local/signup-settings.json` file with a `familyCode` string. The code is never sent in a GET response or included in public site configuration. Keep this file private; never commit it.

Sign-ups persist in `.local/menu-signups.json`, separate from `data/site.json`. The preview blocks access to dot directories and server files. Different browser sessions use the same saved assignments. Browser storage retains only a receipt that allows its own sign-up to be cancelled. The family code must be re-entered to cancel.

Run `npm run dev`, or set `PORT` to choose a different preview port. Run `npm run test:signups` for code validation, concurrent claims, cancellation, persistence, and origin checks.

## Hosted service — family access enabled

The Worker and D1 database are deployed using Sites. `service.json` records the service identity and URL. The website remains a GitHub Pages project. The user approved public reachability: dish assignments can be read without signing in, while changes require the family code. The website points to the service's HTTPS API. The family code is stored in the hosted environment as a secret, and is absent from the service source and GitHub configuration.

Prepare the build from the GitHub source with `node scripts/prepare-signup-service.mjs`. Its sibling checkout is `../signup-service`. The API uses the reviewed menu snapshot until the corresponding GitHub site has been published; thereafter it reads the GitHub menu. Local claims are not copied into the hosted database.

## Activation and alternative hosting

1. Provision a Cloudflare Worker and D1 database, or host the equivalent API using an approved service.
2. Copy `wrangler.example.jsonc` to your private deployment configuration and replace the database ID. Set `SITE_ORIGIN` to the actual website origin. Keep the website menu at `/data/site.json`; the service reads it to preserve the owner's assignments and reject unknown dishes.
3. Apply `migrations/0001_menu_claims.sql` to D1 before deploying `worker.mjs`.
4. Set `FAMILY_MENU_CODE` as a server secret using the hosting provider's secret control. Do not put its value in Wrangler vars, `site.json`, the browser JavaScript, or source control.
5. Deploy the service, then set `menuSignup.apiUrl` in `data/site.json` to its HTTPS `/api/menu-signups` URL. Confirm a claim appears in a second browser session before publishing the website changes.

If no service/code is configured or a save fails, the UI reports that sign-ups are unavailable and never reports an unsaved name as saved. Fixed names in `data/site.json` take precedence. A name claimed through the form cannot replace another name; a cancellation needs both the family code and the claiming browser's receipt. The owner can manage live claims through the database. The season is included in each dish key so next year's menu starts independently.

Local test claims are never copied to the live database. Back up live claims before changing or removing that database.
