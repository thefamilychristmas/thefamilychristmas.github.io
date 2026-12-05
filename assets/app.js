'use strict';
(() => {
  const $ = id => document.getElementById(id);
  const panel = $('wishlist-panel');
  const picker = $('family-picker');
  let data;
  let selected = null;
  let lastTrigger = null;
  const views = ['tree', 'gathering', 'menu'];
  const mobile = matchMedia('(max-width:760px)');

  function fitTree() {
    if ($('tree-view').hidden) return;
    const outside = ['.site-header', '.tree-toolbar', '.mobile-hint', '.tree-quote', '.site-footer']
      .reduce((total, selector) => total + document.querySelector(selector).getBoundingClientRect().height, 0);
    document.documentElement.style.setProperty('--tree-height', `${Math.max(80, window.innerHeight - outside - 2)}px`);
  }

  function safeURL(value) {
    try { const url = new URL(value); return ['https:', 'http:'].includes(url.protocol) ? url.href : null; }
    catch { return null; }
  }
  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }
  function thumbnail(item) {
    if (item.image && /^assets\/[a-z0-9/_-]+\.(?:webp|png|jpg)$/i.test(item.image)) {
      const img = element('img', 'gift-thumb product-photo'); img.src = item.image; img.alt = item.title; img.loading = 'lazy';
      img.addEventListener('error', () => img.replaceWith(thumbnail({...item, image:null})), {once:true});
      return img;
    }
    const thumb = element('span', 'gift-thumb'); thumb.setAttribute('aria-hidden', 'true');
    // Fixed decorative icons; all family content is inserted with textContent.
    thumb.innerHTML = item.kind === 'giftcard'
      ? '<svg viewBox="0 0 40 40" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="3" y="8" width="34" height="24" rx="3"/><path d="M3 16h34M10 25h9M27 22v7M24 25.5h6"/></svg>'
      : '<svg viewBox="0 0 40 40" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M7 19h26v16H7zM4 12h32v7H4zM20 12v23"/><path d="M20 12c-11 0-13-8-7-8 5 0 7 8 7 8Zm0 0c11 0 13-8 7-8-5 0-7 8-7 8Z"/></svg>';
    return thumb;
  }
  function selectPerson(id, trigger = null, moveFocus = false) {
    const person = data.people.find(p => p.id === id);
    if (!person) return;
    selected = id; lastTrigger = trigger || document.querySelector(`[data-person="${id}"]`) || picker;
    picker.value = id;
    document.querySelectorAll('.ornament').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.person === id)));
    $('wishlist-title').textContent = `${person.name}’s wishlist`;
    $('shopping-note').hidden = !person.items.some(item => item.links?.length);
    const list = $('gift-items'); list.replaceChildren();
    if (!person.items.length) list.append(element('li', 'empty-list', `${person.name}’s Christmas wishes are still on the way. Check back soon (or tell them to hurry up).`));
    person.items.forEach(item => {
      const row = element('li', 'gift-item'); const copy = element('div', 'gift-copy');
      const heading = element('h3');
      const primaryLink = (item.links || []).map(link => safeURL(link.url)).find(Boolean);
      if (primaryLink) {
        const nameLink = element('a', 'gift-name-link', item.title);
        nameLink.href = primaryLink; nameLink.target = '_blank'; nameLink.rel = 'noopener noreferrer';
        nameLink.setAttribute('aria-label', `${item.title} (opens in a new tab)`);
        heading.append(nameLink);
      } else heading.textContent = item.title;
      copy.append(heading);
      if (item.search) copy.append(element('p', 'gift-search-note', 'Browse options; an exact item link hasn’t been provided.'));
      if (item.kind === 'cash') copy.append(element('p', 'cash-note', 'No shopping link needed.'));
      if (item.notes) copy.append(element('p', 'gift-search-note', item.notes));
      row.append(thumbnail(item), copy); list.append(row);
    });
    panel.hidden = false;
    if (!panel.open) panel.showModal();
    panel.scrollTop = 0;
    $('screen-reader-status').textContent = `${person.name}’s wishlist opened. ${person.items.length} gift ideas.`;
    if (moveFocus) {
      // Keep keyboard focus inside the wishlist when it opens.
      $('close-wishlist').focus({ preventScroll: true });
    }
  }
  function closeWishlist() {
    panel.close(); panel.hidden = true; picker.value = ''; selected = null;
    document.querySelectorAll('.ornament').forEach(b => b.setAttribute('aria-pressed', 'false'));
    lastTrigger?.focus({ preventScroll: true });
  }
  function route() {
    const requested = location.hash.slice(1).split('/')[0];
    const view = views.includes(requested) ? requested : 'tree';
    views.forEach(name => { $(`${name}-view`).hidden = name !== view; });
    document.querySelectorAll('[data-view]').forEach(link => {
      if (link.dataset.view === view) link.setAttribute('aria-current', 'page'); else link.removeAttribute('aria-current');
    });
    document.title = `Family Christmas · ${{tree:'Family',gathering:'Where',menu:'Menu'}[view]}`;
    if (view !== 'tree' && panel.open) closeWishlist();
    fitTree();
  }
  function render() {
    $('site-year').textContent = data.year;
    data.people.forEach(person => {
      const option = element('option', '', person.name); option.value = person.id; picker.append(option);
      if (!person.ornament) return;
      const button = element('button', `ornament${person.name.length > 6 ? ' long-name' : ''}`, person.name);
      button.type = 'button'; button.dataset.person = person.id;
      button.setAttribute('aria-label', `Open ${person.name}’s wishlist`); button.setAttribute('aria-controls', 'wishlist-panel'); button.setAttribute('aria-pressed', 'false');
      button.style.setProperty('--x', `${person.ornament.x / 1536 * 100}%`);
      button.style.setProperty('--y', `${person.ornament.y / 1024 * 100}%`);
      button.style.setProperty('--size', `${person.ornament.size / 1536 * 100}%`);
      button.addEventListener('click', () => selectPerson(person.id, button, true)); $('ornaments').append(button);
    });
    const event = data.event;
    $('event-date').textContent = event.date || 'To be confirmed'; $('event-time').textContent = event.time || 'To be confirmed'; $('event-location').textContent = event.location || 'To be confirmed';
    $('footer-date').textContent = event.date || 'Date to be confirmed'; $('footer-time').textContent = event.time || 'Time to be confirmed'; $('footer-place').textContent = event.location || 'Location to be confirmed';
    $('gathering-note').textContent = event.intro || 'This year’s plans are still coming together.';
    if (event.address) { $('event-address').textContent = event.address; $('event-address').hidden = false; }
    if (event.mapUrl && safeURL(event.mapUrl)) { $('directions-link').href = safeURL(event.mapUrl); $('directions-link').hidden = false; }
    if (event.notes) { $('event-extra').textContent = event.notes; $('event-extra').hidden = false; }
    $('menu-note').textContent = data.menuNote;
    document.querySelector('.menu-table').hidden = !data.menu.length;
    data.menu.forEach(item => {
      const row = element('tr');
      const dish = element('th', 'menu-dish', item.food); dish.scope = 'row';
      const bringing = element('td', 'menu-bringing');
      bringing.append(element('span', item.person ? 'menu-person' : 'menu-needed', item.person || 'Still needed'));
      row.append(dish, bringing); $('menu-items').append(row);
    });
    window.FamilyMenuSignups?.init(data.menu, data.menuSignup);
    picker.addEventListener('change', () => { if (picker.value) selectPerson(picker.value, picker, true); else closeWishlist(); });
    $('close-wishlist').addEventListener('click', closeWishlist);
    panel.addEventListener('cancel', event => { event.preventDefault(); closeWishlist(); });
    document.addEventListener('keydown', event => { if (event.key === 'Escape' && !panel.hidden && !$('tree-view').hidden) closeWishlist(); });
    window.addEventListener('hashchange', route);
    route();
    window.addEventListener('resize', fitTree);
    const observer = new ResizeObserver(fitTree);
    ['.site-header', '.tree-toolbar', '.tree-quote', '.mobile-hint', '.site-footer'].forEach(selector => observer.observe(document.querySelector(selector)));
    mobile.addEventListener('change', () => {
      if (panel.open) closeWishlist();
      fitTree();
    });
  }
  fetch('data/site.json', { cache: 'no-cache' }).then(response => {
    if (!response.ok) throw new Error('Could not load site data'); return response.json();
  }).then(value => {
    if (!Array.isArray(value.people) || !value.people.length || !Array.isArray(value.menu) || !value.event) throw new Error('Invalid family data');
    data = value; render();
  }).catch(error => { $('load-error').hidden = false; console.error('Family Christmas:', error.message); });
})();
