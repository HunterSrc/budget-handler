(function () {
'use strict';
const S = window.BudgetStore;
const $ = (s) => document.querySelector(s);
const view = $('#view'), modal = $('#modal'), fab = $('#fab');
const state = { tab: 'mese', monthId: null, year: null, filter: 'all', search: '' };
let cats = [];
let salary = 0;
let deferredPrompt = null;
let ready = false;

const INSTALL_KEY = 'budget-family-install-dismissed';
const isStandalone = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const isIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent) && !window.MSStream;
const isInstallDismissed = () => { try { return localStorage.getItem(INSTALL_KEY) === '1'; } catch (e) { return false; } };
const dismissInstall = () => { try { localStorage.setItem(INSTALL_KEY, '1'); } catch (e) {} };
async function triggerInstall() {
  if (!deferredPrompt) return;
  const p = deferredPrompt;
  deferredPrompt = null;
  p.prompt();
  try {
    const res = await p.userChoice;
    if (res && res.outcome === 'accepted') toast('Installazione avviata');
  } catch (e) {}
  render();
}
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredPrompt = e;
  if (ready && (state.tab === 'mese' || state.tab === 'impostazioni')) render();
});
window.addEventListener('appinstalled', () => {
  deferredPrompt = null;
  toast('App installata');
  if (ready) render();
});

const eur = new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR' });
const fmt = (n) => eur.format(Number(n) || 0);
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const cls = (n) => (n < 0 ? 'neg' : 'pos');
const parseNum = (v) => { const n = parseFloat(String(v).trim().replace(/\s/g, '').replace(',', '.')); return isFinite(n) ? Math.round(n * 100) / 100 : NaN; };
const todayStr = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const monthLabel = (id) => { const [y, m] = id.split('-').map(Number); return new Date(y, m - 1, 1).toLocaleDateString('it-IT', { month: 'long', year: 'numeric' }); };
const monthShort = (id) => new Date(2000, Number(id.split('-')[1]) - 1, 1).toLocaleDateString('it-IT', { month: 'short' });
const nextId = (id) => { let [y, m] = id.split('-').map(Number); m++; if (m > 12) { m = 1; y++; } return y + '-' + String(m).padStart(2, '0'); };
const catName = (id) => { if (id == null) return 'Senza categoria'; const c = cats.find((x) => x.id === id); return c ? c.name : 'Categoria'; };

function dayLabel(dStr) {
  const t = todayStr();
  if (dStr === t) return 'Oggi';
  const d = new Date(); d.setDate(d.getDate() - 1);
  const yest = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  if (dStr === yest) return 'Ieri';
  const [y, m, day] = dStr.split('-').map(Number);
  if (!y || !m || !day) return dStr;
  return new Date(y, m - 1, day).toLocaleDateString('it-IT', { day: 'numeric', month: 'short' });
}

function applyTheme(t) {
  if (t === 'light' || t === 'dark') document.documentElement.setAttribute('data-theme', t);
  else document.documentElement.removeAttribute('data-theme');
}

const PALETTE = [
  ['#3b82f6', 'rgba(59,130,246,.14)'], ['#8b5cf6', 'rgba(139,92,246,.14)'],
  ['#ec4899', 'rgba(236,72,153,.14)'], ['#f59e0b', 'rgba(245,158,11,.15)'],
  ['#10b981', 'rgba(16,185,129,.14)'], ['#06b6d4', 'rgba(6,182,212,.14)']
];
const ICONS = {
  home: '<path d="M3 10.5L12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  car: '<path d="M5 17h14v-5l-2-5H7L5 12v5z"/><circle cx="7.5" cy="17" r="1.5"/><circle cx="16.5" cy="17" r="1.5"/>',
  bolt: '<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>',
  card: '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20"/>',
  cart: '<circle cx="9" cy="20" r="1.5"/><circle cx="18" cy="20" r="1.5"/><path d="M2 3h3l2.5 12h11l2-8H6"/>',
  trend: '<path d="M3 17l6-6 4 4 8-8"/><path d="M17 7h4v4"/>',
  repeat: '<path d="M17 2l4 4-4 4"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><path d="M7 22l-4-4 4-4"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/>',
  wallet: '<rect x="2" y="6" width="20" height="13" rx="2"/><path d="M16 12h4"/>',
  tag: '<path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/><circle cx="7" cy="7" r="1.5"/>'
};
const TRASH_SVG = '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M8 6V4h8v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/></svg>';

function catMeta(name) {
  const n = String(name || '').toLowerCase();
  let key = 'tag';
  if (n.includes('mutuo') || n.includes('casa') || n.includes('affitt')) key = 'home';
  else if (n.includes('macchin') || n.includes('auto')) key = 'car';
  else if (n.includes('bollett') || n.includes('luce') || n.includes('gas')) key = 'bolt';
  else if (n.includes('carta') || n.includes('satispay')) key = 'card';
  else if (n.includes('spesa') || n.includes('cibo')) key = 'cart';
  else if (n.includes('invest') || n.includes('pension')) key = 'trend';
  else if (n.includes('abbon')) key = 'repeat';
  else if (n.includes('extra') || n.includes('band')) key = 'wallet';
  let h = 0; for (let i = 0; i < n.length; i++) h = (h * 31 + n.charCodeAt(i)) >>> 0;
  const [fg, bg] = PALETTE[h % PALETTE.length];
  return { fg, bg, svg: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="${fg}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICONS[key]}</svg>` };
}
function incomeIcon() {
  return `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--ok)" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5M5 12l7-7 7 7"/></svg>`;
}

function toast(msg, action) {
  const t = $('#toast');
  t.innerHTML = '';
  const span = document.createElement('span');
  span.textContent = msg;
  t.appendChild(span);
  if (action) {
    const btn = document.createElement('button');
    btn.className = 'toast-act';
    btn.type = 'button';
    btn.textContent = action.label;
    btn.onclick = () => { t.hidden = true; clearTimeout(toast.t); action.onClick(); };
    t.appendChild(btn);
  }
  t.hidden = false;
  clearTimeout(toast.t);
  toast.t = setTimeout(() => { t.hidden = true; }, action ? 5000 : 2500);
}
function openModal(html) { modal.innerHTML = '<div class="sheet"><div class="handle"></div>' + html + '</div>'; modal.hidden = false; return modal.firstChild; }
function closeModal() { modal.hidden = true; modal.innerHTML = ''; }
modal.addEventListener('click', (e) => { if (e.target === modal) closeModal(); });
async function guard(fn) { try { await fn(); } catch (e) { console.error(e); toast(e && e.message ? e.message : 'Errore'); } }

/* ---------- MESE ---------- */
function renderMovList(entries) {
  const box = $('#mov-list');
  if (!box) return;
  const q = state.search.trim().toLowerCase();
  const filtered = entries.filter((e) => {
    if (state.filter !== 'all' && e.type !== state.filter) return false;
    if (q) {
      const title = (e.type === 'income' ? (e.isSalary ? 'stipendio' : 'entrata') : catName(e.categoryId)).toLowerCase();
      const note = String(e.note || '').toLowerCase();
      if (!title.includes(q) && !note.includes(q)) return false;
    }
    return true;
  });
  if (!filtered.length) {
    box.innerHTML = `<div class="empty">${entries.length ? 'Nessun movimento corrisponde ai filtri.' : 'Nessun movimento. Tocca + per aggiungerne uno.'}</div>`;
    return;
  }
  let h = '', lastDay = null;
  filtered.forEach((e) => {
    if (e.date !== lastDay) {
      lastDay = e.date;
      h += `<div class="day-hdr">${esc(dayLabel(e.date))}</div>`;
    }
    const inc = e.type === 'income';
    const title = inc ? (e.isSalary ? 'Stipendio' : 'Entrata') : catName(e.categoryId);
    const subNote = inc && e.isSalary && e.note === 'Stipendio' ? '' : e.note;
    const av = inc
      ? `<span class="mov-avatar" style="background:rgba(22,163,74,.14)">${incomeIcon()}</span>`
      : (() => { const m = catMeta(title); return `<span class="mov-avatar" style="background:${m.bg}">${m.svg}</span>`; })();
    h += `<div class="row" data-entry="${esc(e.id)}" style="cursor:pointer">${av}
      <div class="main"><div class="title">${esc(title)}</div>
      ${subNote ? `<div class="sub">${esc(subNote)}</div>` : ''}</div>
      <div class="amt ${inc ? 'pos' : ''}">${inc ? '+' : '−'}${fmt(e.amount)}</div>
      <button class="del-btn" type="button" data-del="${esc(e.id)}" aria-label="Elimina movimento">${TRASH_SVG}</button></div>`;
  });
  box.innerHTML = h;

  box.querySelectorAll('[data-entry]').forEach((el) => {
    el.onclick = (ev) => {
      if (ev.target.closest('.del-btn')) return;
      entryForm(entries.find((x) => String(x.id) === el.dataset.entry));
    };
  });
  box.querySelectorAll('[data-del]').forEach((btn) => {
    btn.onclick = (ev) => {
      ev.stopPropagation();
      const entry = entries.find((x) => String(x.id) === btn.dataset.del);
      if (!entry) return;
      const copy = { monthId: entry.monthId, date: entry.date, type: entry.type, amount: entry.amount, categoryId: entry.categoryId, note: entry.note || '' };
      if (entry.isSalary) copy.isSalary = true;
      guard(async () => {
        await S.deleteEntry(entry.id);
        await render();
        toast('Movimento eliminato', {
          label: 'Annulla',
          onClick: () => guard(async () => { await S.addEntry(copy); await render(); })
        });
      });
    };
  });
}

async function renderMese() {
  let months = await S.listMonths();
  if (!state.monthId) {
    const d = new Date();
    const cur = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
    state.monthId = months.length ? (months.includes(cur) ? cur : months[months.length - 1]) : cur;
  }
  if (!months.includes(state.monthId)) { await S.getMonth(state.monthId); months = await S.listMonths(); }
  const id = state.monthId;
  const [m, entries] = await Promise.all([S.computeMonth(id), S.listEntries(id)]);
  const i = months.indexOf(id);
  const hasNext = i < months.length - 1;

  const avail = Math.max(0, m.openingBalance + m.income);
  const spentPct = avail > 0 ? Math.min(100, (m.spent / avail) * 100) : (m.spent > 0 ? 100 : 0);

  let h = `<div class="monthbar">
    <button class="icon-btn" id="prev" aria-label="Mese precedente" ${i <= 0 ? 'disabled' : ''}>‹</button>
    <div class="title">${esc(monthLabel(id))}</div>
    <button class="icon-btn" id="next" aria-label="Mese successivo" ${!hasNext ? 'disabled' : ''}>›</button></div>`;

  const showBanner = !isStandalone() && !isInstallDismissed() && (deferredPrompt || isIOS());
  if (showBanner) {
    h += `<div class="install-banner" id="install-banner"><div class="ib-text">${
      deferredPrompt
        ? '<strong>Installa Budget Family</strong><span>Accesso rapido e offline dalla Home</span>'
        : '<strong>Installa su iPhone</strong><span>Tocca Condividi ↑ poi Aggiungi a Home</span>'
    }</div>${deferredPrompt ? '<button class="ib-btn" type="button" id="ib-go">Installa App</button>' : ''}<button class="ib-close" type="button" id="ib-x" aria-label="Chiudi">×</button></div>`;
  }

  h += `<div class="hero"><div class="hero-top">
    <div><div class="hero-lbl">Rimanenza reale</div><div class="hero-big ${m.remaining < 0 ? 'neg' : ''}">${fmt(m.remaining)}</div></div>
    <div style="text-align:right"><div class="hero-lbl">Prevista</div><div class="hero-planned ${m.plannedRemaining < 0 ? 'neg' : ''}">${fmt(m.plannedRemaining)}</div></div></div>
    <div class="ratio-wrap"><div class="ratio-bar"><i class="${m.spent > avail ? 'over' : ''}" style="width:${spentPct}%"></i></div>
    <div class="ratio-meta"><span>Speso ${Math.round(spentPct)}%</span><span>Previsto ${fmt(m.plannedSpent)}</span></div></div>
    <div class="hero-kpis">
      <div class="hkpi tap" id="opening"><small>Saldo iniziale ✎</small><b>${fmt(m.openingBalance)}</b></div>
      <div class="hkpi"><small>Entrate</small><b>${fmt(m.income)}</b></div>
      <div class="hkpi"><small>Speso</small><b>${fmt(m.spent)}</b></div>
    </div></div>`;

  h += '<h2>Categorie</h2><div class="card">';
  if (!m.byCategory.length) h += '<div class="empty">Nessuna categoria</div>';
  m.byCategory.forEach((c) => {
    const pct = c.budget > 0 ? Math.min(100, (c.spent / c.budget) * 100) : (c.spent > 0 ? 100 : 0);
    const meta = catMeta(c.name);
    const paidBtn = c.budget > 0
      ? (c.spent >= c.budget
        ? '<button class="paid-btn done" type="button" disabled>✓ Pagato</button>'
        : `<button class="paid-btn" type="button" data-paid="${esc(c.categoryId)}">Pagato</button>`)
      : '';
    h += `<div class="cat" data-cat="${esc(c.categoryId)}"><div class="top">
      <span class="cat-avatar" style="background:${meta.bg}">${meta.svg}</span>
      <div class="cat-info"><div class="cat-head">
        <span class="name">${esc(c.name)}${c.over ? ' <span class="badge over">Sforato</span>' : ''}</span>
        <div class="cat-r"><span class="amt ${c.over ? 'neg' : ''}">${fmt(c.spent)} <span class="budget">/ ${fmt(c.budget)}</span></span>${paidBtn}</div>
      </div><div class="bar ${c.over ? 'over' : ''}"><i style="width:${pct}%"></i></div></div></div></div>`;
  });

  h += `</div><h2>Movimenti</h2>
    <div class="mov-tools">
      <div class="pills">
        <button class="pill ${state.filter === 'all' ? 'on' : ''}" data-flt="all">Tutti</button>
        <button class="pill ${state.filter === 'expense' ? 'on' : ''}" data-flt="expense">Spese</button>
        <button class="pill ${state.filter === 'income' ? 'on' : ''}" data-flt="income">Entrate</button>
      </div>
      <div class="search-box">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.35-4.35"/></svg>
        <input id="mov-search" type="search" placeholder="Cerca per nota o categoria…" value="${esc(state.search)}">
      </div>
    </div>
    <div class="card" id="mov-list"></div>`;
  if (hasNext) h += '<button class="btn block subtle" id="realign">↻ Riallinea saldi successivi</button>';
  h += `<button class="btn block" id="newmonth">＋ Nuovo mese (${esc(monthLabel(nextId(months[months.length - 1] || id)))})</button>`;
  view.innerHTML = h;

  renderMovList(entries);

  if ($('#ib-go')) $('#ib-go').onclick = () => triggerInstall();
  if ($('#ib-x')) $('#ib-x').onclick = () => { dismissInstall(); const b = $('#install-banner'); if (b) b.remove(); };
  if ($('#realign')) $('#realign').onclick = () => guard(async () => {
    await S.recalculateFollowingMonths(id);
    toast('Saldi successivi riallineati');
  });

  $('#prev').onclick = () => { if (i > 0) { state.monthId = months[i - 1]; render(); } };
  $('#next').onclick = () => { if (hasNext) { state.monthId = months[i + 1]; render(); } };
  $('#opening').onclick = () => editNumber('Saldo iniziale', m.openingBalance, (v) => S.setOpeningBalance(id, v));

  view.querySelectorAll('[data-flt]').forEach((b) => {
    b.onclick = () => {
      state.filter = b.dataset.flt;
      view.querySelectorAll('[data-flt]').forEach((x) => x.classList.toggle('on', x.dataset.flt === state.filter));
      renderMovList(entries);
    };
  });
  $('#mov-search').oninput = (ev) => { state.search = ev.target.value; renderMovList(entries); };

  view.querySelectorAll('[data-cat]').forEach((el) => {
    const c = m.byCategory.find((x) => String(x.categoryId) === el.dataset.cat);
    el.onclick = (ev) => {
      if (ev.target.closest('.paid-btn')) return;
      editNumber('Budget previsto: ' + c.name, c.budget, (v) => S.setBudget(id, c.categoryId, v));
    };
  });
  view.querySelectorAll('[data-paid]').forEach((btn) => {
    btn.onclick = (ev) => {
      ev.stopPropagation();
      const c = m.byCategory.find((x) => String(x.categoryId) === btn.dataset.paid);
      if (!c || c.budget <= 0 || c.spent >= c.budget) return;
      guard(async () => {
        const curMonth = todayStr().slice(0, 7);
        const created = await S.addEntry({
          monthId: id, date: id === curMonth ? todayStr() : id + '-01',
          type: 'expense', amount: c.budget, categoryId: c.categoryId, note: ''
        });
        await render();
        toast(c.name + ' segnato pagato', {
          label: 'Annulla',
          onClick: () => guard(async () => { await S.deleteEntry(created.id); await render(); })
        });
      });
    };
  });
  $('#newmonth').onclick = () => guard(async () => {
    const nid = nextId(months[months.length - 1] || id);
    await S.getMonth(nid); state.monthId = nid; toast('Mese creato: saldo e budget riportati'); render();
  });
}

function editNumber(title, value, save) {
  const sh = openModal(`<h3>${esc(title)}</h3><label>Importo (€)</label>
    <input id="f-n" inputmode="decimal" value="${esc(String(value).replace('.', ','))}">
    <div class="actions"><button class="btn" id="f-x">Annulla</button><button class="btn primary" id="f-ok">Salva</button></div>`);
  const inp = sh.querySelector('#f-n'); inp.focus(); inp.select();
  sh.querySelector('#f-x').onclick = closeModal;
  sh.querySelector('#f-ok').onclick = () => guard(async () => {
    const v = parseNum(inp.value);
    if (isNaN(v)) { toast('Importo non valido'); return; }
    await save(v); closeModal(); render();
  });
}

function entryForm(entry) {
  const edit = !!entry;
  const e = entry || { type: 'expense', amount: '', categoryId: null, date: defaultDate(), note: '' };
  let type = e.type;
  let isSal = edit ? !!e.isSalary : (type === 'income');
  const active = cats.filter((c) => !c.archived || c.id === e.categoryId);
  const opts = active.map((c) => `<option value="${esc(c.id)}" ${c.id === e.categoryId ? 'selected' : ''}>${esc(c.name)}</option>`).join('')
    + `<option value="" ${e.categoryId == null && edit ? 'selected' : ''}>Senza categoria</option>`;
  const sh = openModal(`<h3>${edit ? 'Modifica movimento' : 'Nuovo movimento'}</h3>
    <div class="seg"><button data-t="expense">Spesa</button><button data-t="income">Entrata</button></div>
    <label>Importo (€)</label><input id="f-a" inputmode="decimal" placeholder="0,00" value="${esc(String(e.amount).replace('.', ','))}">
    <div class="chips"><button type="button" class="chip" data-add="10">+10 €</button><button type="button" class="chip" data-add="20">+20 €</button><button type="button" class="chip" data-add="50">+50 €</button><button type="button" class="chip" data-add="100">+100 €</button></div>
    <div id="f-sw"><label>Voce</label><div class="seg"><button data-s="1">Stipendio</button><button data-s="0">Altra entrata</button></div></div>
    <div id="f-catw"><label>Categoria</label><select id="f-c">${opts}</select></div>
    <label>Data</label><input id="f-d" type="date" value="${esc(e.date)}">
    <label>Nota</label><input id="f-note" value="${esc(e.note || '')}" placeholder="Facoltativa">
    <div class="actions">${edit ? '<button class="btn danger" id="f-del">Elimina</button>' : ''}<button class="btn" id="f-x">Annulla</button><button class="btn primary" id="f-ok">Salva</button></div>`);
  const sync = () => {
    sh.querySelectorAll('.seg button[data-t]').forEach((b) => b.classList.toggle('on', b.dataset.t === type));
    sh.querySelectorAll('#f-sw button').forEach((b) => b.classList.toggle('on', (b.dataset.s === '1') === isSal));
    sh.querySelector('#f-sw').hidden = type !== 'income';
    sh.querySelector('#f-catw').hidden = type === 'income';
  };
  const amtEl = sh.querySelector('#f-a'), noteEl = sh.querySelector('#f-note');
  const applySal = () => {
    if (type === 'income' && isSal) {
      noteEl.value = 'Stipendio';
      if (!edit && salary > 0 && (amtEl.value === '' || amtEl.dataset.auto)) {
        amtEl.value = String(salary).replace('.', ',');
        amtEl.dataset.auto = '1';
      }
    }
  };
  amtEl.oninput = () => { delete amtEl.dataset.auto; };
  sh.querySelectorAll('.chip[data-add]').forEach((c) => {
    c.onclick = () => {
      delete amtEl.dataset.auto;
      const cur = parseNum(amtEl.value);
      const next = (isNaN(cur) ? 0 : cur) + Number(c.dataset.add);
      amtEl.value = String(Math.round(next * 100) / 100).replace('.', ',');
    };
  });
  sh.querySelectorAll('#f-sw button').forEach((b) => {
    b.onclick = () => {
      isSal = b.dataset.s === '1';
      if (!isSal) {
        if (noteEl.value === 'Stipendio') noteEl.value = '';
        if (amtEl.dataset.auto) { amtEl.value = ''; delete amtEl.dataset.auto; }
      }
      sync(); applySal();
    };
  });
  sh.querySelectorAll('.seg button[data-t]').forEach((b) => {
    b.onclick = () => {
      type = b.dataset.t;
      if (type === 'income' && !edit) isSal = true;
      if (type === 'expense') {
        if (noteEl.value === 'Stipendio') noteEl.value = '';
        if (amtEl.dataset.auto) { amtEl.value = ''; delete amtEl.dataset.auto; }
      }
      sync(); applySal();
    };
  });
  sync(); applySal();
  sh.querySelector('#f-x').onclick = closeModal;
  if (edit) sh.querySelector('#f-del').onclick = () => guard(async () => {
    if (!confirm('Eliminare questo movimento?')) return;
    await S.deleteEntry(e.id); closeModal(); toast('Movimento eliminato'); render();
  });
  sh.querySelector('#f-ok').onclick = () => guard(async () => {
    const amount = parseNum(sh.querySelector('#f-a').value);
    const date = sh.querySelector('#f-d').value;
    if (isNaN(amount) || amount <= 0) { toast('Inserisci un importo maggiore di zero'); return; }
    if (!date) { toast('Inserisci la data'); return; }
    const data = Object.assign({}, e, {
      type, amount, date, note: sh.querySelector('#f-note').value.trim(),
      categoryId: type === 'income' ? null : (sh.querySelector('#f-c').value || null),
      monthId: date.slice(0, 7)
    });
    const moved = edit && data.monthId !== e.monthId;
    if (type === 'income') data.isSalary = isSal; else delete data.isSalary;
    if (edit) await S.updateEntry(data); else await S.addEntry(data);
    state.monthId = data.monthId;
    closeModal(); toast(moved ? 'Movimento spostato in ' + monthLabel(data.monthId) : 'Salvato'); render();
  });
}
function defaultDate() {
  const t = todayStr();
  if (!state.monthId || t.slice(0, 7) === state.monthId) return t;
  return state.monthId + '-01';
}

/* ---------- ANNO ---------- */
function lineChart(data) {
  const W = 360, H = 195, L = 44, R = 14, T = 14, B = 26;
  if (!data.length) return '';
  const vals = data.map((d) => d.remaining);
  let min = Math.min(0, ...vals), max = Math.max(0, ...vals);
  if (max === min) max = min + 1;
  const x = (k) => L + (data.length === 1 ? (W - L - R) / 2 : (k * (W - L - R)) / (data.length - 1));
  const y = (v) => T + ((max - v) / (max - min)) * (H - T - B);
  const pts = data.map((d, k) => `${x(k)},${y(d.remaining)}`);
  const base = H - B;
  const areaD = data.length > 1
    ? `M ${x(0)},${base} L ${pts.join(' L ')} L ${x(data.length - 1)},${base} Z`
    : '';
  let s = `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Rimanenza per mese">
    <defs><linearGradient id="areaGrad" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="var(--accent)" stop-opacity="0.32"/>
      <stop offset="100%" stop-color="var(--accent)" stop-opacity="0.01"/>
    </linearGradient></defs>`;
  for (let k = 0; k <= 3; k++) {
    const v = min + ((max - min) * k) / 3;
    s += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="currentColor" opacity=".1"/><text x="${L - 4}" y="${y(v) + 3}" text-anchor="end">${Math.round(v)}</text>`;
  }
  s += `<line x1="${L}" x2="${W - R}" y1="${y(0)}" y2="${y(0)}" stroke="currentColor" opacity=".3" stroke-dasharray="3 3"/>`;
  if (areaD) s += `<path d="${areaD}" fill="url(#areaGrad)"/>`;
  s += `<polyline fill="none" stroke="var(--accent)" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" points="${pts.join(' ')}"/>`;
  data.forEach((d, k) => {
    s += `<circle cx="${x(k)}" cy="${y(d.remaining)}" r="4" fill="${d.remaining < 0 ? 'var(--bad)' : 'var(--accent)'}" stroke="var(--card)" stroke-width="1.5"/>
      <text x="${x(k)}" y="${H - 8}" text-anchor="middle">${esc(monthShort(d.monthId))}</text>`;
  });
  return s + '</svg>';
}
function barChart(items) {
  if (!items.length) return '<div class="empty">Nessuna spesa</div>';
  const max = Math.max(...items.map((i) => i.total)) || 1;
  const grand = items.reduce((a, i) => a + i.total, 0) || 1;
  const rowH = 28, W = 360, L = 104, R = 86, H = items.length * rowH + 4;
  let s = `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Spesa per categoria">`;
  items.forEach((it, k) => {
    const yy = k * rowH + 2, w = Math.max(3, (it.total / max) * (W - L - R));
    const name = it.name.length > 15 ? it.name.slice(0, 14) + '…' : it.name;
    const pct = Math.round((it.total / grand) * 100);
    const { fg } = catMeta(it.name);
    s += `<text x="${L - 6}" y="${yy + 16}" text-anchor="end" style="font-size:11px">${esc(name)}</text>
      <rect x="${L}" y="${yy + 4}" width="${w}" height="16" rx="5" fill="${fg}"/>
      <text x="${L + w + 5}" y="${yy + 16}" style="font-size:10px;font-weight:700">${Math.round(it.total)} € (${pct}%)</text>`;
  });
  return s + '</svg>';
}
async function renderAnno() {
  if (!state.year) state.year = Number((state.monthId || todayStr()).slice(0, 4));
  const year = state.year;
  const data = await S.computeYear(year);
  const totals = {};
  data.forEach((d) => Object.keys(d.byCategory || {}).forEach((k) => { totals[k] = (totals[k] || 0) + d.byCategory[k]; }));
  const items = Object.keys(totals).filter((k) => totals[k] > 0).map((k) => ({ name: catName(k === 'null' ? null : k), total: totals[k] })).sort((a, b) => b.total - a.total);
  const sum = (f) => data.reduce((a, d) => a + (d[f] || 0), 0);
  let h = `<div class="monthbar"><button class="icon-btn" id="py" aria-label="Anno precedente">‹</button><div class="title">${year}</div><button class="icon-btn" id="ny" aria-label="Anno successivo">›</button></div>`;
  if (!data.length) h += '<div class="card empty">Nessun dato per questo anno.</div>';
  else {
    h += `<h2>Rimanenza per mese</h2><div class="card">${lineChart(data)}</div>
      <h2>Spesa per categoria</h2><div class="card">${barChart(items)}</div>
      <h2>Riepilogo</h2><div class="card tscroll"><table><thead><tr><th>Mese</th><th>Entrate</th><th>Speso</th><th>Rimanenza</th></tr></thead><tbody>`;
    data.forEach((d) => { h += `<tr><td style="text-transform:capitalize">${esc(monthShort(d.monthId))}</td><td>${fmt(d.income)}</td><td>${fmt(d.spent)}</td><td class="${cls(d.remaining)}">${fmt(d.remaining)}</td></tr>`; });
    h += `</tbody><tfoot><tr><th>Totale</th><th>${fmt(sum('income'))}</th><th>${fmt(sum('spent'))}</th><th class="${cls(data[data.length - 1].remaining)}">${fmt(data[data.length - 1].remaining)}</th></tr></tfoot></table></div>`;
  }
  view.innerHTML = h;
  $('#py').onclick = () => { state.year--; render(); };
  $('#ny').onclick = () => { state.year++; render(); };
}

/* ---------- IMPOSTAZIONI ---------- */
async function renderImpostazioni() {
  const active = cats.filter((c) => !c.archived).sort((a, b) => (a.order || 0) - (b.order || 0));
  const archived = cats.filter((c) => c.archived).sort((a, b) => (a.order || 0) - (b.order || 0));
  const lastBackup = S.getLastBackupAt ? await S.getLastBackupAt() : null;
  let backupText = 'Ultimo backup: Mai eseguito', backupWarn = true;
  if (lastBackup) {
    const dt = new Date(lastBackup);
    const days = Math.max(0, Math.floor((Date.now() - dt.getTime()) / 86400000));
    const dStr = dt.toLocaleDateString('it-IT');
    backupWarn = days > 14;
    backupText = days === 0 ? `Ultimo backup: oggi (${dStr})` : `Ultimo backup: ${dStr} (${days} giorn${days === 1 ? 'o' : 'i'} fa)${backupWarn ? ' — consigliato nuovo backup' : ''}`;
  }
  const curTheme = S.getTheme ? S.getTheme() : 'auto';
  let h = `<h1>Impostazioni</h1>
    <h2>Aspetto</h2><div class="card"><label style="margin-top:0">Tema</label>
    <div class="seg" id="themeseg">
      <button type="button" data-th="auto" class="${curTheme === 'auto' ? 'on' : ''}">Auto</button>
      <button type="button" data-th="dark" class="${curTheme === 'dark' ? 'on' : ''}">Scuro</button>
      <button type="button" data-th="light" class="${curTheme === 'light' ? 'on' : ''}">Chiaro</button>
    </div></div>
    <h2>Stipendio</h2><div class="card"><label style="margin-top:0">Stipendio mensile (€)</label>
    <input id="sal" inputmode="decimal" value="${esc(String(salary).replace('.', ','))}">
    <button class="btn primary block" id="salsave">Salva stipendio</button>
    <p class="note">Viene aggiunto come entrata ai mesi nuovi. I mesi esistenti non cambiano.</p></div>
    <h2>Categorie</h2><div class="card">`;
  if (!active.length) h += '<div class="empty">Nessuna categoria</div>';
  active.forEach((c) => {
    const meta = catMeta(c.name);
    h += `<div class="row"><span class="cat-avatar" style="background:${meta.bg}">${meta.svg}</span>
      <div class="main"><div class="title">${esc(c.name)}</div></div>
      <button class="icon-btn" data-ren="${esc(c.id)}" aria-label="Rinomina">✎</button>
      <button class="icon-btn danger" data-arc="${esc(c.id)}" aria-label="Archivia" style="color:var(--bad)">${TRASH_SVG}</button></div>`;
  });
  h += `</div><button class="btn block" id="addcat">＋ Nuova categoria</button>
    <p class="note">Archiviare una categoria la nasconde dai nuovi movimenti; lo storico resta.</p>`;
  if (archived.length) {
    h += '<h2>Categorie archiviate</h2><div class="card">';
    archived.forEach((c) => {
      h += `<div class="row"><div class="main"><div class="title" style="color:var(--muted)">${esc(c.name)}</div></div>
        <button class="paid-btn" type="button" data-unarc="${esc(c.id)}">Ripristina</button></div>`;
    });
    h += '</div>';
  }
  if (!isStandalone()) {
    h += `<h2>Installa App</h2><div class="card" id="install-card">${
      deferredPrompt
        ? '<p class="note" style="margin-top:0">Installa Budget Family sulla schermata Home per usarla a schermo intero e offline.</p><button class="btn primary block" id="inst-btn">Installa App</button>'
        : isIOS()
          ? '<p class="note" style="margin:0">Installa su iPhone: tocca Condividi ↑ in Safari poi Aggiungi a Home.</p>'
          : '<p class="note" style="margin:0">Per installare l’app, apri il menu del browser e scegli «Installa app» o «Aggiungi a schermata Home».</p>'
    }</div>`;
  }
  h += `<h2>Backup</h2><div class="card"><div class="backup-status ${backupWarn ? 'warn' : ''}" id="backup-status">${esc(backupText)}</div>
    <p class="note" style="margin-top:0">I dati sono solo su questo dispositivo. Esporta un backup ogni tanto e salvalo su Drive, File o iCloud dal menu Condividi.</p>
    <button class="btn primary block" id="export">Esporta backup</button>
    <button class="btn block" id="export-csv">Esporta CSV</button>
    <button class="btn block" id="import">Importa backup da file</button>
    <input type="file" id="file" accept="application/json,.json" hidden></div>`;
  view.innerHTML = h;

  if ($('#inst-btn')) $('#inst-btn').onclick = () => triggerInstall();
  view.querySelectorAll('[data-unarc]').forEach((b) => {
    b.onclick = () => guard(async () => {
      const c = cats.find((x) => x.id === b.dataset.unarc);
      if (!c) return;
      await S.saveCategory({ id: c.id, name: c.name, archived: false });
      await loadCats();
      toast('Categoria ripristinata');
      render();
    });
  });

  view.querySelectorAll('#themeseg button').forEach((b) => {
    b.onclick = () => {
      const t = S.setTheme ? S.setTheme(b.dataset.th) : b.dataset.th;
      applyTheme(t);
      view.querySelectorAll('#themeseg button').forEach((x) => x.classList.toggle('on', x.dataset.th === t));
    };
  });
  view.querySelectorAll('[data-ren]').forEach((b) => { b.onclick = () => catForm(cats.find((c) => c.id === b.dataset.ren)); });
  view.querySelectorAll('[data-arc]').forEach((b) => {
    b.onclick = () => guard(async () => {
      const c = cats.find((x) => x.id === b.dataset.arc);
      if (!confirm('Archiviare "' + c.name + '"?')) return;
      await S.archiveCategory(c.id); await loadCats(); render();
    });
  });
  $('#salsave').onclick = () => guard(async () => {
    const v = parseNum($('#sal').value);
    if (isNaN(v) || v < 0) { toast('Importo non valido'); return; }
    await S.setSalary(v); salary = v; toast('Stipendio salvato');
  });
  $('#addcat').onclick = () => catForm(null);
  $('#export').onclick = () => guard(async () => { await S.shareBackup(); render(); });
  $('#export-csv').onclick = () => guard(async () => { await S.shareCsv(); });
  const file = $('#file');
  $('#import').onclick = () => file.click();
  file.onchange = () => guard(async () => {
    const f = file.files[0]; file.value = '';
    if (!f) return;
    let obj;
    try { obj = JSON.parse(await f.text()); } catch (e) { toast('File non valido'); return; }
    if (!confirm('Importare il backup? TUTTI i dati attuali verranno sostituiti.')) return;
    await S.importBackup(obj);
    await loadCats(); state.monthId = null; state.year = null;
    toast('Backup importato'); render();
  });
}
function catForm(c) {
  const sh = openModal(`<h3>${c ? 'Rinomina categoria' : 'Nuova categoria'}</h3><label>Nome</label><input id="f-n" value="${esc(c ? c.name : '')}">
    <div class="actions"><button class="btn" id="f-x">Annulla</button><button class="btn primary" id="f-ok">Salva</button></div>`);
  sh.querySelector('#f-x').onclick = closeModal;
  sh.querySelector('#f-ok').onclick = () => guard(async () => {
    const name = sh.querySelector('#f-n').value.trim();
    if (!name) { toast('Inserisci un nome'); return; }
    const o = c ? Object.assign({}, c, { name }) : { name, order: cats.length + 1 };
    await S.saveCategory(o); await loadCats(); closeModal(); render();
  });
}

/* ---------- core ---------- */
async function loadCats() { cats = await S.getCategories(); salary = S.getSalary ? (Number(await S.getSalary()) || 0) : 0; }
async function render() {
  document.querySelectorAll('.tabbar button').forEach((b) => b.classList.toggle('active', b.dataset.tab === state.tab));
  fab.hidden = state.tab !== 'mese';
  try {
    if (state.tab === 'mese') await renderMese();
    else if (state.tab === 'anno') await renderAnno();
    else await renderImpostazioni();
  } catch (e) { console.error(e); view.innerHTML = '<div class="card empty">Errore: ' + esc(e.message || e) + '</div>'; }
  window.scrollTo(0, 0);
}
document.querySelectorAll('.tabbar button').forEach((b) => { b.onclick = () => { state.tab = b.dataset.tab; render(); }; });
fab.onclick = () => entryForm(null);

(async function start() {
  if (S.getTheme) applyTheme(S.getTheme());
  try { await S.init(); await loadCats(); } catch (e) { view.innerHTML = '<div class="card empty">Impossibile aprire il database: ' + esc(e.message || e) + '</div>'; return; }
  ready = true;
  render();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch((e) => console.warn('SW', e));
})();
})();
