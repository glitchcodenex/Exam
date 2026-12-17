/* STUDY//HQ — shared UI helpers: icons, formatting, modals, toasts, timer */
(function () {
  'use strict';
  const SHQ = window.SHQ;
  const d = SHQ.d;

  /* ---------- icons (inline SVG, Lucide-style, offline-safe) ---------- */
  const ICON_PATHS = {
    dashboard: '<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/>',
    subjects: '<path d="M2 5.5A2.5 2.5 0 0 1 4.5 3H11v16H4.5A2.5 2.5 0 0 0 2 21.5z"/><path d="M22 5.5A2.5 2.5 0 0 0 19.5 3H13v16h6.5a2.5 2.5 0 0 1 2.5 2.5z"/>',
    planner: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4"/><path d="M8 2v4"/><path d="M3 10h18"/><path d="M8 14h.01"/><path d="M12 14h.01"/><path d="M16 14h.01"/><path d="M8 18h.01"/><path d="M12 18h.01"/>',
    revision: '<path d="m2 9 3-3 3 3"/><path d="M5 6h11a4 4 0 0 1 4 4v1"/><path d="m22 15-3 3-3-3"/><path d="M19 18H8a4 4 0 0 1-4-4v-1"/>',
    exams: '<path d="M22 10 12 5 2 10l10 5 10-5z"/><path d="M6 12v5c3 2 9 2 12 0v-5"/><path d="M22 10v6"/>',
    analytics: '<path d="M3 3v18h18"/><rect x="7" y="11" width="3" height="6" rx="1"/><rect x="12" y="7" width="3" height="10" rx="1"/><rect x="17" y="13" width="3" height="4" rx="1"/>',
    settings: '<path d="M4 6h9"/><path d="M17 6h3"/><circle cx="15" cy="6" r="2"/><path d="M4 12h3"/><path d="M11 12h9"/><circle cx="9" cy="12" r="2"/><path d="M4 18h9"/><path d="M17 18h3"/><circle cx="15" cy="18" r="2"/>',
    plus: '<path d="M12 5v14"/><path d="M5 12h14"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
    trash: '<path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><path d="M10 11v6"/><path d="M14 11v6"/>',
    edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    timer: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2 2"/><path d="M9 2h6"/><path d="M12 2v3"/>',
    play: '<path d="M6 3 20 12 6 21z"/>',
    pause: '<rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/>',
    square: '<rect x="5" y="5" width="14" height="14" rx="2"/>',
    alert: '<path d="m21.7 18-8-14a2 2 0 0 0-3.4 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.7-3Z"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 16v-4"/><path d="M12 8h.01"/>',
    download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/><path d="M12 15V3"/>',
    upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m17 8-5-5-5 5"/><path d="M12 3v12"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
    'chevron-left': '<path d="m15 18-6-6 6-6"/>',
    'chevron-right': '<path d="m9 18 6-6-6-6"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.9 4.9 1.4 1.4"/><path d="m17.7 17.7 1.4 1.4"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m4.9 19.1 1.4-1.4"/><path d="m17.7 6.3 1.4-1.4"/>',
    moon: '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z"/>',
    flag: '<path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><path d="M4 22v-7"/>',
    target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
    flame: '<path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"/>',
    sparkles: '<path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3Z"/><path d="M5 3v4"/><path d="M3 5h4"/><path d="M19 17v4"/><path d="M17 19h4"/>',
    external: '<path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
    refresh: '<path d="M3 12a9 9 0 0 1 15-6.7L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-15 6.7L3 16"/><path d="M3 21v-5h5"/>',
    archive: '<rect x="2" y="3" width="20" height="5" rx="1"/><path d="M4 8v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8"/><path d="M10 12h4"/>',
    layers: '<path d="m12 2-10 5 10 5 10-5z"/><path d="m2 17 10 5 10-5"/><path d="m2 12 10 5 10-5"/>',
    'arrow-right': '<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>',
    star: '<path d="m12 2 3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1z"/>',
    link: '<path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/>',
    book: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>',
    shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/>',
    calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4"/><path d="M8 2v4"/><path d="M3 10h18"/>',
    'calendar-plus': '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4"/><path d="M8 2v4"/><path d="M3 10h18"/><path d="M12 14v4"/><path d="M10 16h4"/>',
    clipboard: '<rect x="8" y="2" width="8" height="4" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="m9 14 2 2 4-4"/>',
    trend: '<path d="m3 17 6-6 4 4 8-8"/><path d="M17 7h4v4"/>',
    inbox: '<path d="M22 12h-6l-2 3h-4l-2-3H2"/><path d="M5.5 5.1 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.5-6.9A2 2 0 0 0 16.8 4H7.2a2 2 0 0 0-1.7 1.1z"/>',
    'wifi-off': '<path d="m2 2 20 20"/><path d="M8.5 16.5a5 5 0 0 1 7 0"/><path d="M5 12.5a10 10 0 0 1 5-2.5"/><path d="M19 12.5a10 10 0 0 0-8-2.9"/><path d="M2 8.8a15 15 0 0 1 4-2.6"/><path d="M22 8.8a15 15 0 0 0-11-3.7"/><path d="M12 20h.01"/>',
    install: '<rect x="4" y="2" width="16" height="20" rx="2"/><path d="M12 7v7"/><path d="m9 11 3 3 3-3"/><path d="M9 18h6"/>'
  };
  function icon(name, size) {
    const p = ICON_PATHS[name] || ICON_PATHS.info;
    const s = size || 18;
    return '<svg xmlns="http://www.w3.org/2000/svg" width="' + s + '" height="' + s + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + p + '</svg>';
  }
  function esc(v) {
    return String(v == null ? '' : v)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  /* ---------- formatting ---------- */
  const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const DAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const DAYS_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  function fmtDate(iso, style) {
    if (!iso) return '—';
    const dt = d.parseDate(iso);
    if (isNaN(dt.getTime())) return '—';
    const day = dt.getDate(), mon = dt.getMonth(), yr = dt.getFullYear(), dow = dt.getDay();
    if (style === 'short') return day + ' ' + MONTHS_SHORT[mon];
    if (style === 'long') return DAYS_LONG[dow] + ', ' + day + ' ' + MONTHS_SHORT[mon] + ' ' + yr;
    if (style === 'weekday') return DAYS_LONG[dow];
    if (style === 'month') return MONTHS_LONG[mon] + ' ' + yr;
    return day + ' ' + MONTHS_SHORT[mon] + ' ' + yr;
  }
  function fmtTime(t) {
    if (!t) return '';
    const m = /^(\d{1,2}):(\d{2})/.exec(t);
    if (!m) return t;
    let h = Number(m[1]);
    const mi = m[2];
    const ap = h >= 12 ? 'PM' : 'AM';
    h = h % 12; if (h === 0) h = 12;
    return h + ':' + mi + ' ' + ap;
  }
  function todayLong() {
    const t = new Date();
    return DAYS_LONG[t.getDay()] + ', ' + t.getDate() + ' ' + MONTHS_LONG[t.getMonth()] + ' ' + t.getFullYear();
  }
  function greeting() {
    const h = new Date().getHours();
    if (h < 12) return 'Good morning';
    if (h < 17) return 'Good afternoon';
    return 'Good evening';
  }
  function countdown(iso) {
    if (!iso) return null;
    const days = d.daysBetween(d.today(), iso);
    let text;
    if (days === 0) text = 'Today';
    else if (days === 1) text = 'Tomorrow';
    else if (days > 1) text = 'in ' + days + ' days';
    else if (days === -1) text = 'Yesterday';
    else text = Math.abs(days) + ' days ago';
    return { days: days, text: text, past: days < 0, today: days === 0, urgent: days >= 0 && days <= 3 };
  }
  function greetingName() {
    const sem = SHQ.get.activeSemester();
    return sem ? sem.name : '';
  }

  /* ---------- small html builders ---------- */
  function progressBar(pct, cls) {
    const p = Math.max(0, Math.min(100, Math.round(pct || 0)));
    return '<div class="progress ' + (cls || '') + '" role="progressbar" aria-valuenow="' + p + '" aria-valuemin="0" aria-valuemax="100"><span style="width:' + p + '%"></span></div>';
  }
  function badge(text, kind, iconName) {
    return '<span class="badge ' + (kind ? 'badge-' + kind : '') + '">' + (iconName ? icon(iconName, 12) : '') + esc(text) + '</span>';
  }
  function statusBadge(status) {
    const map = {
      pending: ['Pending', 'grey'], in_progress: ['In progress', 'blue'], completed: ['Completed', 'green'],
      missed: ['Missed', 'red'], rescheduled: ['Rescheduled', 'amber']
    };
    const x = map[status] || [status || 'Unknown', 'grey'];
    return badge(x[0], x[1]);
  }
  function priorityBadge(p) {
    const map = { high: ['High', 'red'], medium: ['Medium', 'amber'], low: ['Low', 'grey'] };
    const x = map[p] || map.medium;
    return badge(x[0], x[1]);
  }
  function emptyState(iconName, title, text, actionHtml) {
    return '<div class="empty"><div class="empty-icon">' + icon(iconName || 'inbox', 20) + '</div><strong>' + esc(title) + '</strong>' +
      (text ? '<span>' + esc(text) + '</span>' : '') + (actionHtml ? '<div class="mt-1">' + actionHtml + '</div>' : '') + '</div>';
  }
  function options(list, selected) {
    return list.map(o => '<option value="' + esc(o.value) + '"' + (String(o.value) === String(selected == null ? '' : selected) ? ' selected' : '') + '>' + esc(o.label) + '</option>').join('');
  }
  function subjectColor(s) { return (s && s.color) || '#3f7d5c'; }

  /* ---------- toast ---------- */
  function toast(msg, type, action) {
    const wrap = document.getElementById('toasts');
    if (!wrap) return;
    const el = document.createElement('div');
    el.className = 'toast ' + (type || '');
    el.setAttribute('role', 'status');
    el.innerHTML = '<span class="grow">' + esc(msg) + '</span>';
    if (action && action.label) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = action.label;
      b.addEventListener('click', () => { el.remove(); if (action.onClick) action.onClick(); });
      el.appendChild(b);
    }
    wrap.appendChild(el);
    const ttl = type === 'error' ? 6000 : 3400;
    setTimeout(() => { if (el.parentNode) el.remove(); }, action ? 8000 : ttl);
  }

  /* ---------- modal ---------- */
  let activeKeyHandler = null;
  function openModal(opts) {
    const root = document.getElementById('modal-root');
    root.innerHTML = '<div class="modal-backdrop" data-backdrop><div class="modal ' + (opts.wide ? 'wide' : '') + '" role="dialog" aria-modal="true" aria-label="' + esc(opts.title) + '">' +
      '<div class="modal-head"><h2>' + esc(opts.title) + '</h2><button type="button" class="icon-btn sm" data-modal-close aria-label="Close dialog">' + icon('x', 18) + '</button></div>' +
      '<div class="modal-body">' + (opts.body || '') + '</div></div></div>';
    document.body.classList.add('modal-open');
    const backdrop = root.querySelector('[data-backdrop]');
    const modalEl = root.querySelector('.modal');
    if (activeKeyHandler) document.removeEventListener('keydown', activeKeyHandler);
    const close = function () {
      if (document.querySelector('[data-backdrop]') !== backdrop) return;
      root.innerHTML = '';
      document.body.classList.remove('modal-open');
      document.removeEventListener('keydown', activeKeyHandler);
      activeKeyHandler = null;
      if (opts.onClose) opts.onClose();
    };
    activeKeyHandler = (e) => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', activeKeyHandler);
    root.querySelectorAll('[data-modal-close]').forEach(b => b.addEventListener('click', close));
    backdrop.addEventListener('mousedown', (e) => { if (e.target === backdrop) close(); });
    if (opts.onOpen) opts.onOpen(modalEl, close);
    const first = modalEl.querySelector('.modal-body input:not([type=hidden]):not([readonly]), .modal-body select, .modal-body textarea');
    if (first) setTimeout(() => { try { first.focus(); } catch (e) {} }, 40);
    return { close: close, el: modalEl };
  }
  function closeModal() {
    const root = document.getElementById('modal-root');
    if (!root) return;
    root.innerHTML = '';
    document.body.classList.remove('modal-open');
    if (activeKeyHandler) { document.removeEventListener('keydown', activeKeyHandler); activeKeyHandler = null; }
  }
  function confirmDialog(opts) {
    opts = opts || {};
    return new Promise((resolve) => {
      let done = false;
      const finish = (v) => { if (done) return; done = true; resolve(v); };
      openModal({
        title: opts.title || 'Are you sure?',
        body: '<div class="modal-text">' + (opts.message || '') + '</div>' +
          '<div class="modal-foot"><button type="button" class="btn" data-cancel>' + esc(opts.cancelLabel || 'Cancel') + '</button>' +
          '<button type="button" class="btn ' + (opts.danger === false ? 'btn-primary' : 'btn-danger') + '" data-ok>' + esc(opts.confirmLabel || 'Confirm') + '</button></div>',
        onOpen(el, close) {
          el.querySelector('[data-ok]').addEventListener('click', () => { finish(true); close(); });
          el.querySelector('[data-cancel]').addEventListener('click', () => { finish(false); close(); });
        },
        onClose() { finish(false); }
      });
    });
  }

  /* ---------- study timer ---------- */
  const timer = {
    active: false, running: false, elapsed: 0, lastTick: 0, timerId: null,
    meta: { title: '', moduleId: null, subjectId: null, taskId: null }
  };
  function fmtClock(sec) {
    const s = Math.max(0, Math.floor(sec));
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), ss = s % 60;
    return (h > 0 ? h + ':' + d.pad(m) : d.pad(m)) + ':' + d.pad(ss);
  }
  function renderTimer() {
    const root = document.getElementById('timer-root');
    if (!root) return;
    if (!timer.active) { root.innerHTML = ''; return; }
    root.innerHTML = '<div class="timer-widget" role="region" aria-label="Study timer">' +
      '<div class="timer-head"><span class="row" style="gap:5px">' + icon('timer', 15) + 'Study timer</span>' +
      '<button type="button" class="icon-btn sm" data-timer-discard aria-label="Discard timer" title="Discard">' + icon('x', 15) + '</button></div>' +
      '<div class="timer-label">' + esc(timer.meta.title || 'Study session') + '</div>' +
      '<div class="timer-time" data-timer-time>' + fmtClock(timer.elapsed) + '</div>' +
      '<div class="row" style="gap:6px">' +
      '<button type="button" class="btn btn-sm btn-primary grow" data-timer-toggle>' + icon(timer.running ? 'pause' : 'play', 14) + (timer.running ? 'Pause' : 'Resume') + '</button>' +
      '<button type="button" class="btn btn-sm" data-timer-finish>' + icon('square', 13) + 'Finish &amp; save</button>' +
      '</div></div>';
    root.querySelector('[data-timer-toggle]').addEventListener('click', toggleTimer);
    root.querySelector('[data-timer-finish]').addEventListener('click', finishTimer);
    root.querySelector('[data-timer-discard]').addEventListener('click', () => {
      confirmDialog({ title: 'Discard this timer?', message: 'The elapsed time will not be saved.', confirmLabel: 'Discard', danger: true }).then(ok => {
        if (ok) stopTimer(true);
      });
    });
  }
  function tick() {
    if (!timer.running) return;
    const now = Date.now();
    timer.elapsed += (now - timer.lastTick) / 1000;
    timer.lastTick = now;
    const el = document.querySelector('[data-timer-time]');
    if (el) el.textContent = fmtClock(timer.elapsed);
  }
  async function startTimer(opts) {
    opts = opts || {};
    if (timer.active) {
      const ok = await confirmDialog({ title: 'Replace the running timer?', message: 'A study timer is already active. Replace it with this session?', confirmLabel: 'Replace', danger: false });
      if (!ok) return;
      stopTimer(true);
    }
    timer.active = true;
    timer.running = true;
    timer.elapsed = 0;
    timer.lastTick = Date.now();
    timer.meta = {
      title: opts.title || 'Study session',
      moduleId: opts.moduleId || null,
      subjectId: opts.subjectId || null,
      taskId: opts.taskId || null
    };
    if (timer.timerId) clearInterval(timer.timerId);
    timer.timerId = setInterval(tick, 500);
    if (opts.taskId) {
      const t = SHQ.get.taskOf(opts.taskId);
      if (t && t.status === 'pending') {
        await SHQ.db.put('tasks', Object.assign({}, t, { status: 'in_progress' }));
        await SHQ.db.loadAll();
      }
    }
    renderTimer();
    toast('Study timer started.', 'success');
  }
  function toggleTimer() {
    if (!timer.active) return;
    if (timer.running) { tick(); timer.running = false; }
    else { timer.running = true; timer.lastTick = Date.now(); }
    renderTimer();
  }
  function stopTimer(silent) {
    if (timer.timerId) clearInterval(timer.timerId);
    timer.timerId = null;
    timer.active = false;
    timer.running = false;
    timer.elapsed = 0;
    renderTimer();
    if (!silent && SHQ.rerender) SHQ.rerender();
  }
  async function finishTimer() {
    tick();
    const secs = timer.elapsed;
    if (secs < 10) {
      toast('Session is too short to save (under 10 seconds).', 'error');
      return;
    }
    const minutes = Math.max(1, Math.round(secs / 60));
    const meta = Object.assign({}, timer.meta);
    const date = d.today();
    const ops = {
      put: [{
        store: 'studySessions',
        obj: {
          id: SHQ.uid('sess'), moduleId: meta.moduleId, subjectId: meta.subjectId, taskId: meta.taskId,
          title: meta.title, date: date, minutes: minutes, seconds: Math.round(secs * 10) / 10, createdAt: SHQ.nowISO()
        }
      }],
      activity: { date: date, deltas: { minutes: minutes, sessions: 1 } }
    };
    if (meta.moduleId) {
      const m = SHQ.get.moduleOf(meta.moduleId);
      if (m) ops.put.push({ store: 'modules', obj: Object.assign({}, m, { lastStudied: date }) });
    }
    try {
      await SHQ.db.commit(ops);
      await SHQ.db.loadAll();
      stopTimer(true);
      if (SHQ.rerender) await SHQ.rerender();
      toast('Saved ' + minutes + ' min study session.', 'success');
    } catch (err) {
      toast('Could not save session: ' + (err && err.message ? err.message : 'unknown error'), 'error');
    }
  }

  Object.assign(SHQ, {
    icon, esc, fmtDate, fmtTime, todayLong, greeting, countdown, progressBar, badge,
    statusBadge, priorityBadge, emptyState, options, subjectColor,
    toast, openModal, closeModal, confirmDialog, timer, startTimer, stopTimer
  });
})();
