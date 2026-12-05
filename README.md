# Family Christmas

A GitHub Pages website with a realistic interactive Christmas tree, 24 family wishlists, gathering details, and a dinner sign-up sheet. The website needs no build step. Shared menu sign-ups use the hosted save service described in `backend/README.md`, and require the family code before saving changes.

## Update the content

Edit **`data/site.json`** on GitHub, then commit to the branch configured for Pages (currently `main`). The site reads that file each time it loads.

- `year`: the displayed Christmas year.
- `event`: `date`, `time`, `location`, `address`, `mapUrl`, `intro`, and `notes`. Empty values display “To be confirmed.” Use a human-readable date and include the timezone in `time` when helpful.
- `menu`: each entry has a `food` and `person`. An empty person displays “Still needed” and a sign-up button when the save service is available. Existing names are preserved. `menuSignup.apiUrl` selects the shared save service; never put the family code in this public file.
- `people`: each person has an `id`, `name`, `reviewed`, `ornament`, and `items`. Set `reviewed` to `true` once their wishlist is current.
- Every item has a `title`, `kind`, and `links` array. Each link has a complete HTTPS `url`. The item name links to the first valid URL and opens in a new tab; there is no separate shopping button. Use one item per product link. `kind` can be `gift`, `giftcard`, `wishlist`, or `cash`.
- Items with no supplied exact URL initially use a clearly labeled search link and `search: true`. Replace that link with the product URL and remove `search` when one is available. Cash has no shopping button. An empty `items` array shows a coming-soon message.
- Optional `image` points to a local `assets/` image; without it, the item has a gift or gift-card symbol. Do not put private information or secrets in this public repository.

The 24 names are editable HTML buttons over blank photographic ornaments, not text embedded in the image. Coordinates are relative to the 1536×1024 background. Keep the existing `ornament` coordinates when editing names. To add a new family member, assign another non-overlapping ornament position or update the background; the name picker also supports people without an ornament.

The entire tree is centered and scales to the available screen width and height, with the Christmas quote beneath it, above the footer. Wishlists start closed and open in a native modal with scrolling for longer lists. Closing returns focus to the selected ornament or name picker. The full-size name picker is also available when the fitted ornaments are small.

## Preview and checks

With Node.js installed:

```
npm run dev
npm run check
```

Open http://127.0.0.1:4173. `scripts/browser-test.mjs` provides optional Playwright tests using installed Microsoft Edge. Set `PLAYWRIGHT_MODULE` to the installed Playwright package if it isn't on the normal module path. The site itself has no npm dependencies.

## Publishing / rollback

The website lives at the repository root. Keep GitHub Settings → Pages pointed at `main` / root, or retain the existing Pages configuration if GitHub already builds it. `.nojekyll` serves the static files directly. Wait for the Pages deployment to finish after committing.

Old `/menu.html` and `/local.html` links redirect to the new views. Git history retains the previous website; revert the replacement commit to restore it. Do not force-push or delete repository history.

The prior site contained 2023 plans. The current family lists, event details, and menu are maintained in `data/site.json`. The old attendance flags and gift budget are not used.

## Artwork

`assets/christmas-room.webp` is the optimized production background generated from the approved concept with the built-in Imagegen tool. See `ARTWORK.md` for its prompt. All interactive names, links, navigation, menu content, and panels are rendered by the site.
