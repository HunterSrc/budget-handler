/* BudgetStore: IndexedDB + calcoli. Script classico, espone window.BudgetStore. */
(function () {
  'use strict';
  var DB_NAME = 'budget-family';
  var SEED = ['Mutuo', 'Macchina', 'Extra budget', 'Bollette', 'Carta di credito', 'Conto Pensione',
    'Abbonamenti', 'Spesa', 'Band', 'Investimento', 'Satispay'];
  var db = null;

  function r2(n) { return Math.round((Number(n) + Number.EPSILON) * 100) / 100; }
  function uid() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return 'id-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
  }
  function req(r) {
    return new Promise(function (res, rej) {
      r.onsuccess = function () { res(r.result); };
      r.onerror = function () { rej(r.error); };
    });
  }
  function tx(stores, mode) { return db.transaction(stores, mode); }
  function done(t) {
    return new Promise(function (res, rej) {
      t.oncomplete = function () { res(); };
      t.onerror = function () { rej(t.error); };
      t.onabort = function () { rej(t.error || new Error('Transazione annullata')); };
    });
  }
  function getAll(store) { return req(tx([store], 'readonly').objectStore(store).getAll()); }
  function checkMonthId(id) {
    if (typeof id !== 'string' || !/^\d{4}-(0[1-9]|1[0-2])$/.test(id)) throw new Error('Mese non valido: ' + id);
  }

  function init() {
    if (db) return Promise.resolve();
    return new Promise(function (res, rej) {
      var o = indexedDB.open(DB_NAME, 1);
      o.onupgradeneeded = function () {
        var d = o.result;
        d.createObjectStore('categories', { keyPath: 'id' });
        d.createObjectStore('months', { keyPath: 'id' });
        var e = d.createObjectStore('entries', { keyPath: 'id' });
        e.createIndex('monthId', 'monthId');
        d.createObjectStore('meta', { keyPath: 'key' });
      };
      o.onsuccess = function () { db = o.result; res(); };
      o.onerror = function () { rej(o.error); };
    }).then(function () {
      return req(tx(['meta'], 'readonly').objectStore('meta').get('seeded'));
    }).then(function (s) {
      if (s) return;
      var t = tx(['categories', 'meta'], 'readwrite');
      SEED.forEach(function (n, i) {
        t.objectStore('categories').put({ id: uid(), name: n, order: i, archived: false });
      });
      t.objectStore('meta').put({ key: 'seeded', value: true });
      return done(t);
    });
  }

  /* ---- Categorie ---- */
  function getCategories() {
    return getAll('categories').then(function (l) {
      return l.sort(function (a, b) { return a.order - b.order; });
    });
  }
  function saveCategory(c) {
    return getCategories().then(function (all) {
      var name = String((c && c.name) || '').trim();
      if (!name) throw new Error('Nome categoria obbligatorio');
      var ex = c.id ? all.filter(function (x) { return x.id === c.id; })[0] : null;
      var cat = ex ? Object.assign({}, ex) : {
        id: c.id || uid(), archived: false,
        order: all.length ? Math.max.apply(null, all.map(function (x) { return x.order; })) + 1 : 0
      };
      cat.name = name;
      if (typeof c.order === 'number') cat.order = c.order;
      if (typeof c.archived === 'boolean') cat.archived = c.archived;
      var t = tx(['categories'], 'readwrite');
      t.objectStore('categories').put(cat);
      return done(t).then(function () { return cat; });
    });
  }
  function archiveCategory(id) {
    var t = tx(['categories'], 'readwrite');
    var s = t.objectStore('categories');
    return req(s.get(id)).then(function (c) {
      if (!c) throw new Error('Categoria non trovata');
      c.archived = true;
      s.put(c);
      return done(t);
    });
  }

  /* ---- Mesi ---- */
  function listMonths() {
    return req(tx(['months'], 'readonly').objectStore('months').getAllKeys()).then(function (k) { return k.sort(); });
  }
  function putMonth(m) {
    var t = tx(['months'], 'readwrite');
    t.objectStore('months').put(m);
    return done(t).then(function () { return m; });
  }
  function getMonth(monthId) {
    checkMonthId(monthId);
    return req(tx(['months'], 'readonly').objectStore('months').get(monthId)).then(function (m) {
      if (m) return m;
      return listMonths().then(function (ids) {
        var prev = ids.filter(function (i) { return i < monthId; }).pop();
        if (!prev) return createMonth({ id: monthId, openingBalance: 0, budgets: {} });
        return Promise.all([getMonthRaw(prev), computeMonth(prev)]).then(function (r) {
          return createMonth({
            id: monthId, openingBalance: r2(r[1].remaining),
            budgets: JSON.parse(JSON.stringify(r[0].budgets || {}))
          });
        });
      });
    });
  }
  function getSalary() {
    return req(tx(['meta'], 'readonly').objectStore('meta').get('salary')).then(function (r) { return r ? r2(r.value) : 0; });
  }
  function setSalary(n) {
    if (n === null || n === undefined || n === '' || typeof n === 'boolean' || !isFinite(Number(n)) || Number(n) < 0) {
      return Promise.reject(new Error('Stipendio non valido'));
    }
    var t = tx(['meta'], 'readwrite');
    t.objectStore('meta').put({ key: 'salary', value: r2(n) });
    return done(t);
  }
  // Crea un mese nuovo (una sola volta) e vi aggiunge l'entrata Stipendio se impostato.
  function createMonth(m) {
    return getSalary().then(function (sal) {
      var t = tx(['months', 'entries'], 'readwrite');
      var ms = t.objectStore('months');
      return req(ms.get(m.id)).then(function (existing) {
        if (existing) return existing;
        ms.put(m);
        if (sal > 0) {
          t.objectStore('entries').put({ id: uid(), monthId: m.id, date: m.id + '-01', type: 'income', amount: sal,
            categoryId: null, note: 'Stipendio', isSalary: true });
        }
        return done(t).then(function () { return m; });
      });
    });
  }
  function getMonthRaw(id) { return req(tx(['months'], 'readonly').objectStore('months').get(id)); }
  function setOpeningBalance(monthId, n) {
    return getMonth(monthId).then(function (m) { m.openingBalance = r2(n); return putMonth(m); });
  }
  function setBudget(monthId, catId, n) {
    return getMonth(monthId).then(function (m) {
      m.budgets = m.budgets || {};
      m.budgets[catId] = r2(n);
      return putMonth(m);
    });
  }

  /* ---- Movimenti ---- */
  function validateEntry(e) {
    if (!e) throw new Error('Movimento mancante');
    checkMonthId(e.monthId);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(e.date || '')) throw new Error('Data non valida');
    if (e.type !== 'expense' && e.type !== 'income') throw new Error('Tipo non valido');
    if (!(Number(e.amount) > 0)) throw new Error('Importo non valido');
  }
  function normEntry(e) {
    var en = {
      id: e.id || uid(), monthId: e.monthId, date: e.date, type: e.type,
      amount: r2(e.amount), categoryId: e.categoryId || null, note: e.note || ''
    };
    if (e.isSalary) en.isSalary = true;
    return en;
  }
  function addEntry(e) {
    validateEntry(e);
    var en = normEntry(Object.assign({}, e, { id: undefined }));
    return getMonth(en.monthId).then(function () {
      var t = tx(['entries'], 'readwrite');
      t.objectStore('entries').put(en);
      return done(t).then(function () { return en; });
    });
  }
  function updateEntry(e) {
    validateEntry(e);
    if (!e.id) throw new Error('Movimento senza id');
    var en = normEntry(e);
    return getMonth(en.monthId).then(function () {
      var t = tx(['entries'], 'readwrite');
      t.objectStore('entries').put(en);
      return done(t).then(function () { return en; });
    });
  }
  function deleteEntry(id) {
    var t = tx(['entries'], 'readwrite');
    t.objectStore('entries').delete(id);
    return done(t);
  }
  function listEntries(monthId) {
    return req(tx(['entries'], 'readonly').objectStore('entries').index('monthId').getAll(monthId)).then(function (l) {
      return l.sort(function (a, b) {
        return a.date < b.date ? 1 : a.date > b.date ? -1 : 0;
      });
    });
  }

  /* ---- Calcoli ---- */
  function computeMonth(monthId) {
    return Promise.all([getMonth(monthId), listEntries(monthId), getCategories()]).then(function (r) {
      var m = r[0], entries = r[1], cats = r[2];
      var income = 0, spent = 0, per = {};
      entries.forEach(function (e) {
        if (e.type === 'income') income += e.amount;
        else { spent += e.amount; if (e.categoryId) per[e.categoryId] = (per[e.categoryId] || 0) + e.amount; }
      });
      var budgets = m.budgets || {};
      var planned = 0;
      Object.keys(budgets).forEach(function (k) { planned += Number(budgets[k]) || 0; });
      var by = [];
      cats.forEach(function (c) {
        var b = Number(budgets[c.id]) || 0, s = per[c.id] || 0;
        if (c.archived && !b && !s) return;
        by.push({ categoryId: c.id, name: c.name, budget: r2(b), spent: r2(s), over: r2(s) > r2(b) && b > 0 || (b === 0 && s > 0) });
      });
      var ob = r2(m.openingBalance);
      return {
        monthId: monthId, openingBalance: ob, income: r2(income), spent: r2(spent),
        remaining: r2(ob + income - spent),
        plannedSpent: r2(planned), plannedRemaining: r2(ob + income - planned),
        byCategory: by
      };
    });
  }
  function computeYear(year) {
    var p = String(year) + '-';
    return listMonths().then(function (ids) {
      ids = ids.filter(function (i) { return i.indexOf(p) === 0; });
      return Promise.all(ids.map(function (id) {
        return Promise.all([computeMonth(id), listEntries(id)]).then(function (r) {
          var by = {};
          r[1].forEach(function (e) {
            if (e.type === 'expense' && e.categoryId) by[e.categoryId] = r2((by[e.categoryId] || 0) + e.amount);
          });
          return { monthId: id, remaining: r[0].remaining, spent: r[0].spent, income: r[0].income, byCategory: by };
        });
      }));
    });
  }

  /* ---- Backup ---- */
  function exportBackup() {
    return Promise.all([getCategories(), getAll('months'), getAll('entries'), getSalary()]).then(function (r) {
      return {
        version: 1, exportedAt: new Date().toISOString(), settings: { salary: r[3] }, categories: r[0],
        months: r[1].sort(function (a, b) { return a.id < b.id ? -1 : 1; }), entries: r[2]
      };
    });
  }
  function todayStr() {
    var d = new Date(), p = function (n) { return (n < 10 ? '0' : '') + n; };
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }
  function shareBackup() {
    return exportBackup().then(function (obj) {
      var name = 'budget-backup-' + todayStr() + '.json';
      var blob = new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json' });
      var file = new File([blob], name, { type: 'application/json' });
      if (navigator.canShare && navigator.share && navigator.canShare({ files: [file] })) {
        return navigator.share({ files: [file], title: name }).then(function () { return 'shared'; }, function (err) {
          if (err && err.name === 'AbortError') return 'cancelled';
          return download(blob, name);
        });
      }
      return download(blob, name);
    });
  }
  function download(blob, name) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 1000);
    return 'downloaded';
  }
  function validateBackup(o) {
    var bad = function (m) { throw new Error('Backup non valido: ' + m); };
    if (!o || typeof o !== 'object') bad('file non riconosciuto.');
    if (o.version !== 1) bad('versione non supportata.');
    if (!Array.isArray(o.categories) || !Array.isArray(o.months) || !Array.isArray(o.entries)) bad('dati mancanti.');
    o.categories.forEach(function (c) {
      if (!c || typeof c.id !== 'string' || typeof c.name !== 'string') bad('categoria errata.');
    });
    o.months.forEach(function (m) {
      if (!m || !/^\d{4}-(0[1-9]|1[0-2])$/.test(m.id) || typeof m.openingBalance !== 'number' ||
        !m.budgets || typeof m.budgets !== 'object') bad('mese errato.');
    });
    o.entries.forEach(function (e) {
      if (!e || typeof e.id !== 'string' || !/^\d{4}-\d{2}$/.test(e.monthId) ||
        !/^\d{4}-\d{2}-\d{2}$/.test(e.date) || (e.type !== 'expense' && e.type !== 'income') ||
        typeof e.amount !== 'number' || !(e.amount > 0)) bad('movimento errato.');
    });
    if (o.settings !== undefined) {
      if (!o.settings || typeof o.settings !== 'object') bad('impostazioni errate.');
      if (o.settings.salary !== undefined && (typeof o.settings.salary !== 'number' || !isFinite(o.settings.salary) || o.settings.salary < 0)) {
        bad('stipendio errato.');
      }
    }
  }
  function importBackup(o) {
    return Promise.resolve().then(function () {
      validateBackup(o);
      var t = tx(['categories', 'months', 'entries', 'meta'], 'readwrite');
      ['categories', 'months', 'entries'].forEach(function (s) { t.objectStore(s).clear(); });
      o.categories.forEach(function (c, i) {
        t.objectStore('categories').put({ id: c.id, name: c.name, order: typeof c.order === 'number' ? c.order : i, archived: !!c.archived });
      });
      o.months.forEach(function (m) {
        t.objectStore('months').put({ id: m.id, openingBalance: r2(m.openingBalance), budgets: m.budgets });
      });
      o.entries.forEach(function (e) {
        var en = { id: e.id, monthId: e.monthId, date: e.date, type: e.type,
          amount: r2(e.amount), categoryId: e.categoryId || null, note: e.note || '' };
        if (e.isSalary) en.isSalary = true;
        t.objectStore('entries').put(en);
      });
      var sal = (o.settings && typeof o.settings.salary === 'number') ? r2(o.settings.salary) : 0;
      t.objectStore('meta').put({ key: 'salary', value: sal });
      t.objectStore('meta').put({ key: 'seeded', value: true });
      return done(t);
    });
  }

  var THEME_KEY = 'budget-family-theme';
  function normTheme(t) {
    return (t === 'light' || t === 'dark' || t === 'auto') ? t : 'auto';
  }
  function getTheme() {
    try { return normTheme(localStorage.getItem(THEME_KEY)); }
    catch (e) { return 'auto'; }
  }
  function setTheme(t) {
    var v = normTheme(t);
    try { localStorage.setItem(THEME_KEY, v); } catch (e) {}
    return v;
  }

  window.BudgetStore = {
    init: init, getCategories: getCategories, saveCategory: saveCategory, archiveCategory: archiveCategory,
    listMonths: listMonths, getMonth: getMonth, setOpeningBalance: setOpeningBalance, setBudget: setBudget,
    getSalary: getSalary, setSalary: setSalary,
    getTheme: getTheme, setTheme: setTheme,
    addEntry: addEntry, updateEntry: updateEntry, deleteEntry: deleteEntry, listEntries: listEntries,
    computeMonth: computeMonth, computeYear: computeYear,
    exportBackup: exportBackup, shareBackup: shareBackup, importBackup: importBackup,
    /* solo per i test: usare un DB separato */
    _setDbName: function (n) { if (db) { db.close(); db = null; } DB_NAME = n; }
  };
})();

