'use strict';
(() => {
  const make = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };
  window.FamilyMenuSignups = {init(menu, config = {}) {
    if (!menu.length) return;
    const status = document.getElementById('menu-signup-status');
    const summary = document.getElementById('menu-signup-summary');
    const refreshButton = document.getElementById('refresh-menu-signups');
    const rows = [...document.querySelectorAll('#menu-items tr')];
    const receiptsKey = 'family-christmas-menu-receipts';
    let receipts = {};
    try {
      const saved = JSON.parse(localStorage.getItem(receiptsKey) || '{}');
      if (saved && typeof saved === 'object' && !Array.isArray(saved)) receipts = saved;
    } catch { /* Saving still works if browser storage is unavailable. */ }
    let endpoint;
    try {
      endpoint = new URL(config.apiUrl || '/api/menu-signups', location.href);
      if (endpoint.protocol !== 'https:' && endpoint.origin !== location.origin) throw new Error('Invalid signup URL');
    } catch { status.textContent = 'Sign-ups are not available yet. Please check back soon.'; return; }
    let items = [], available = false, loading = false, mutationVersion = 0, pendingSaves = 0;
    const showStatus = (message, error = false) => {
      status.textContent = message; status.classList.toggle('is-error', error);
    };
    const saveReceipts = () => { try { localStorage.setItem(receiptsKey, JSON.stringify(receipts)); } catch { /* The receipt is also retained in memory. */ } };
    async function request(body) {
      const response = await fetch(endpoint, {method: body ? 'POST' : 'GET', cache: 'no-store',
        credentials: 'omit', signal: AbortSignal.timeout(10000),
        ...(body ? {headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body)} : {})});
      let value;
      try { value = await response.json(); } catch { throw new Error('Sign-ups are not available right now. Please try again shortly.'); }
      if (!response.ok) { const error = new Error(value.error || 'We couldn’t save your sign-up. Please try again.'); error.status = response.status; throw error; }
      if (!Array.isArray(value.items)) throw new Error('Sign-ups are not available right now. Please try again shortly.');
      return value;
    }
    function accept(value) {
      items = value.items; available = value.available === true;
      for (let index = 0; index < menu.length; index++) {
        const item = items.find(entry => entry.food === menu[index].food);
        if (!item) continue;
        const cell = rows[index].querySelector('.menu-bringing');
        const key = JSON.stringify([item.person, item.source, available]);
        if (cell.dataset.signupState !== key) { cell.dataset.signupState = key; renderCell(cell, item); }
      }
      summary.textContent = `${items.filter(item => item.person).length} of ${items.length} dishes covered`;
      refreshButton.hidden = false;
    }
    function renderCell(cell, item) {
      cell.replaceChildren();
      if (item.person) {
        cell.append(make('span', 'menu-person', item.person));
        if (item.source === 'signup' && receipts[item.dishId] && available) {
          const cancel = make('button', 'menu-cancel-own', 'Cancel my sign-up'); cancel.type = 'button';
          cancel.addEventListener('click', () => openForm(cell, item, true)); cell.append(cancel);
        }
      } else {
        cell.append(make('span', 'menu-needed', 'Still needed'));
        if (available) {
          const button = make('button', 'menu-signup-button', 'Sign up'); button.type = 'button';
          button.setAttribute('aria-label', `Sign up to bring ${item.food}`);
          button.addEventListener('click', () => openForm(cell, item)); cell.append(button);
        }
      }
    }
    function openForm(cell, item, cancel = false) {
      cell.replaceChildren();
      const form = make('form', 'menu-signup-form');
      const id = item.dishId;
      let name;
      if (!cancel) {
        const label = make('label', '', 'Your name'); label.htmlFor = `name-${id}`;
        name = make('input'); name.id = `name-${id}`; name.name = 'person'; name.required = true;
        name.maxLength = 60; name.autocomplete = 'name'; name.placeholder = 'Your name';
        form.append(label, name);
      } else form.append(make('p', 'menu-cancel-prompt', `Cancel ${item.person}’s sign-up for ${item.food}?`));
      const codeLabel = make('label', '', 'Family code'); codeLabel.htmlFor = `code-${id}`;
      const code = make('input'); code.id = `code-${id}`; code.name = 'code'; code.type = 'password';
      code.required = true; code.maxLength = 100; code.autocomplete = 'off'; code.placeholder = 'Family code';
      const actions = make('div', 'menu-form-actions');
      const submit = make('button', 'menu-signup-button', cancel ? 'Confirm cancellation' : 'Save'); submit.type = 'submit';
      const back = make('button', 'menu-form-back', 'Back'); back.type = 'button';
      back.addEventListener('click', () => { renderCell(cell, items.find(entry => entry.dishId === id) || item); cell.querySelector('button')?.focus(); });
      actions.append(submit, back);
      const error = make('p', 'menu-form-error'); error.setAttribute('role', 'alert'); error.hidden = true;
      form.append(codeLabel, code, actions, error); cell.append(form); (name || code).focus();
      form.addEventListener('submit', async event => {
        event.preventDefault(); if (!form.reportValidity()) return;
        mutationVersion++; pendingSaves++;
        error.hidden = true; submit.disabled = true; back.disabled = true; submit.textContent = 'Saving…';
        try {
          const result = await request({action: cancel ? 'cancel' : 'claim', dishId: id,
            person: name?.value, code: code.value, ...(cancel ? {receipt: receipts[id]} : {})});
          // Retain only a cancellation receipt on this device, never the family code.
          if (cancel) delete receipts[id]; else receipts[id] = result.receipt;
          saveReceipts(); code.value = ''; accept(result);
          renderCell(cell, result.items.find(entry => entry.dishId === id));
          cell.querySelector('button')?.focus();
          showStatus(cancel ? `${item.food} is open again.` : `You’re signed up for ${item.food}. Thank you!`);
        } catch (problem) {
          if (problem.status === 409) {
            try { accept(await request()); } catch { /* Keep the clear conflict message below. */ }
            showStatus(problem.message, true);
          }
          if (form.isConnected) {
            error.textContent = problem.status ? problem.message : 'We couldn’t save your sign-up. Please check your connection and try again.';
            error.hidden = false;
          }
          code.value = ''; code.focus();
        } finally {
          pendingSaves--;
          submit.disabled = false; back.disabled = false; submit.textContent = cancel ? 'Confirm cancellation' : 'Save';
        }
      });
    }
    async function refresh(quiet = false) {
      if (loading || pendingSaves) return;
      const version = mutationVersion;
      loading = true; refreshButton.disabled = true;
      try {
        const result = await request();
        if (version !== mutationVersion) return;
        accept(result);
        if (!result.available) showStatus('Sign-ups are not open yet. Please check back soon.');
        else if (!quiet) showStatus('Choose an open dish, then enter your name and the family code.');
      } catch {
        if (version !== mutationVersion) return;
        available = false;
        // Avoid presenting stale sign-up controls while the service is unreachable.
        rows.forEach((row, index) => {
          const cell = row.querySelector('.menu-bringing');
          if (cell.querySelector('form')) return;
          const item = items.find(entry => entry.food === menu[index].food) || {...menu[index], source: 'preset'};
          cell.dataset.signupState = ''; renderCell(cell, item);
        });
        refreshButton.hidden = false;
        showStatus('Sign-ups are temporarily unavailable. Please try again shortly.', true);
      } finally { loading = false; refreshButton.disabled = false; }
    }
    refreshButton.addEventListener('click', () => refresh());
    window.addEventListener('hashchange', () => { if (location.hash === '#menu') refresh(); });
    window.addEventListener('focus', () => { if (location.hash === '#menu') refresh(true); });
    document.addEventListener('visibilitychange', () => { if (!document.hidden && location.hash === '#menu') refresh(true); });
    setInterval(() => { if (!document.hidden && location.hash === '#menu') refresh(true); }, 30000);
    showStatus('Loading sign-ups…'); refresh();
  }};
})();
