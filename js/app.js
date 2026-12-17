/* STUDY//HQ — application shell: navigation, routing, dashboard, setup, theme, PWA */
(function () {
  'use strict';
  const SHQ = window.SHQ;
  const d = SHQ.d;
  const NAV = [
    { id: 'dashboard', label: 'Dashboard', short: 'Home', icon: 'dashboard', hash: '#/dashboard' },
    { id: 'subjects', label: 'Subjects', short: 'Subjects', icon: 'subjects', hash: '#/subjects' },
    { id: 'planner', label: 'Study Planner', short: 'Planner', icon: 'planner', hash: '#/planner' },
    { id: 'revision', label: 'Revision Centre', short: 'Revision', icon: 'revision', hash: '#/revision' },
    { id: 'exams', label: 'Exam Centre', short: 'Exams', icon: 'exams', hash: '#/exams' },
    { id: 'analytics', label: 'Analytics', short: 'Analytics', icon: 'analytics', hash: '#/analytics' },
    { id: 'settings', label: 'Settings & Data', short: 'Settings', icon: 'settings', hash: '#/settings' }
  ];
  let currentRoute = 'dashboard';
  let swRegistration = null;
  let deferredPrompt = null;
  let refreshing = false;

  /* ---------- theme ---------- */
  function effectiveTheme() {
    const pref = SHQ.setting('theme') || 'system';
    if (pref === 'light' || pref === 'dark') return pref;
    return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  function applyTheme() {
    const t = effectiveTheme();
    document.documentElement.dataset.theme = t;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', t === 'dark' ? '#121614' : '#3f7d5c');
    const btn = document.getElementById('theme-toggle');
    if (btn) {
      const next = t === 'dark' ? 'light' : 'dark';
      btn.innerHTML = SHQ.icon(t === 'dark' ? 'sun' : 'moon', 18);
      btn.title = 'Switch to ' + next + ' theme';
      btn.setAttribute('aria-label', btn.title);
    }
  }

  /* ---------- network status ---------- */
  function updateNet() {
    const online = navigator.onLine !== false;
    [['net-pill', 'net-label'], ['net-pill-mobile', 'net-label-mobile']].forEach(([pillId, labelId]) => {
      const pill = document.getElementById(pillId);
      const label = document.getElementById(labelId);
      if (pill) pill.classList.toggle('offline', !online);
      if (label) label.textContent = online ? 'Online' : 'Offline';
    });
  }

  /* ---------- navigation ---------- */
  function renderNav() {
    const badgeFor = (id) => {
      if (id === 'planner') {
        const n = SHQ.state.tasks.filter(t => t.status === 'missed' || ((t.status === 'pending' || t.status === 'in_progress' || t.status === 'rescheduled') && t.date < d.today())).length;
        return n || 0;
      }
      if (id === 'revision') {
        const n = SHQ.revision.analyse().filter(i => i.due).length;
        return n || 0;
      }
      return 0;
    };
    const sideHtml = NAV.map(n => {
      const b = badgeFor(n.id);
      return '<a class="nav-item" href="' + n.hash + '" data-nav="' + n.id + '">' + SHQ.icon(n.icon, 18) +
        '<span class="nav-label">' + SHQ.esc(n.label) + '</span>' + (b ? '<span class="nav-badge">' + b + '</span>' : '') + '</a>';
    }).join('');
    const bottomHtml = NAV.map(n =>
      '<a class="nav-item" href="' + n.hash + '" data-nav="' + n.id + '">' + SHQ.icon(n.icon, 19) + '<span class="nav-label">' + SHQ.esc(n.short) + '</span></a>').join('');
    document.getElementById('side-nav').innerHTML = sideHtml;
    document.getElementById('bottom-nav').innerHTML = bottomHtml;
  }

  function setActiveNav(route) {
    let active = route;
    if (route === 'subject' || route === 'module') active = 'subjects';
    if (route === 'setup') active = '';
    document.querySelectorAll('[data-nav]').forEach(a => {
      const on = a.dataset.nav === active;
      a.classList.toggle('active', on);
      if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
  }

  function updateChrome() {
    renderNav();
    setActiveNav(currentRoute);
    const item = NAV.find(n => n.id === currentRoute);
    const sem = SHQ.get.activeSemester();
    const title = document.getElementById('topbar-title');
    if (title) title.textContent = (item ? item.label : currentRoute === 'setup' ? 'Welcome' : currentRoute === 'subject' || currentRoute === 'module' ? 'Subjects' : '') + (sem ? ' · ' + sem.name : '');
    updateNet();
    applyTheme();
  }

  /* ---------- router ---------- */
  function parseHash() {
    const raw = (location.hash || '#/dashboard').replace(/^#\/?/, '');
    const parts = raw.split('?')[0].split('/').filter(Boolean);
    if (!parts.length) parts.push('dashboard');
    return parts;
  }

  async function render(keepScroll) {
    const parts = parseHash();
    let route = parts[0];
    const view = document.getElementById('view');
    const sem = SHQ.get.activeSemester();
    if (!['dashboard', 'subjects', 'subject', 'module', 'planner', 'revision', 'exams', 'analytics', 'settings', 'setup'].includes(route)) {
      location.hash = '#/dashboard';
      return;
    }
    if (!sem && route !== 'settings' && route !== 'setup') route = 'setup';
    currentRoute = route;
    setActiveNav(route);
    const y = window.scrollY;
    try {
      if (route === 'setup') renderSetup(view);
      else if (route === 'dashboard') {
        const modeId = SHQ.setting('examModeSubjectId');
        let shown = false;
        if (modeId) shown = await SHQ.exams.renderExamMode(view, modeId);
        if (!shown) await renderDashboard(view);
      }
      else if (route === 'subjects') await SHQ.subjects.render(view);
      else if (route === 'subject') await SHQ.subjects.renderDetail(view, parts[1]);
      else if (route === 'module') await SHQ.modules.render(view, parts[1]);
      else if (route === 'planner') await SHQ.planner.render(view);
      else if (route === 'revision') await SHQ.revision.render(view);
      else if (route === 'exams') await SHQ.exams.render(view);
      else if (route === 'analytics') await SHQ.analytics.render(view);
      else if (route === 'settings') SHQ.settings.render(view);
    } catch (err) {
      console.error(err);
      view.innerHTML = '<div class="page-head"><div><h1>Something went wrong</h1></div></div><div class="card"><p class="muted">' +
        SHQ.esc(err && err.message ? err.message : 'Unknown error') + '</p><div class="mt-2"><a class="btn btn-primary" href="#/dashboard">Go to Dashboard</a></div></div>';
    }
    updateChrome();
    if (keepScroll) window.scrollTo(0, y); else window.scrollTo(0, 0);
  }

  /* ---------- setup / first-time ---------- */
  function renderSetup(view) {
    const sems = SHQ.state.semesters.slice().sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
    let html = '<div class="hero mb-2"><div><div class="brand" style="padding:0 0 8px"><span class="brand-mark">S//</span><span class="brand-text">STUDY<em>//</em>HQ</span></div>' +
      '<h1>One semester. One command centre.</h1>' +
      '<p class="hero-sub">Plan intelligently. Study consistently. Revise strategically. Track everything.</p>' +
      '<p class="card-sub mt-2" style="max-width:560px">Private and local-first: all your data stays in this browser. Create a semester to begin, or load the editable sample Dec 2026 semester.</p>' +
      '<div class="row mt-2"><button class="btn btn-primary" id="setup-new">' + SHQ.icon('plus', 16) + 'Create semester</button>' +
      '<button class="btn" id="setup-sample">' + SHQ.icon('sparkles', 16) + 'Load sample semester</button></div></div>' +
      '<div class="hero-side" style="flex-direction:column;align-items:flex-start;gap:8px">' +
      ['Organise subjects, modules and checklists', 'Plan daily and weekly study targets', 'Track initial learning separately from revision', 'Recover missed targets intelligently', 'Exam Mode, readiness score and heatmap', 'JSON backup and restore'].map(x =>
        '<div class="row small" style="gap:7px;align-items:flex-start">' + SHQ.icon('check', 15) + '<span>' + x + '</span></div>').join('') +
      '</div></div>';
    if (sems.length) {
      html += '<div class="card"><div class="card-head"><h2>Your semesters</h2></div><div class="stack-sm">' + sems.map(s =>
        '<div class="list-row"><div class="row-main"><div class="row-title">' + SHQ.esc(s.name) + (s.archived ? ' ' + SHQ.badge('Archived', 'grey') : '') + '</div>' +
        '<div class="row-meta"><span>' + SHQ.fmtDate(s.startDate, 'medium') + ' → ' + SHQ.fmtDate(s.endDate, 'medium') + '</span></div></div>' +
        '<div class="row"><button class="btn btn-sm btn-primary" data-setup-activate="' + s.id + '">Open</button>' +
        '<button class="icon-btn sm danger" data-setup-delete="' + s.id + '" title="Delete semester" aria-label="Delete semester ' + SHQ.esc(s.name) + '">' + SHQ.icon('trash', 15) + '</button></div></div>').join('') + '</div></div>';
    }
    view.innerHTML = html;
    view.querySelector('#setup-new').addEventListener('click', () => SHQ.settings.openSemesterForm());
    view.querySelector('#setup-sample').addEventListener('click', async () => {
      const ok = await SHQ.confirmDialog({
        title: 'Load sample semester?',
        message: 'This adds an editable sample semester with the Dec 2026 examination schedule, module checklists and initial study targets.',
        confirmLabel: 'Load sample semester', danger: false
      });
      if (!ok) return;
      try {
        await SHQ.seedSampleSemester();
        SHQ.toast('Sample semester loaded. Everything is editable.', 'success');
        location.hash = '#/dashboard';
        SHQ.rerender();
      } catch (err) { SHQ.toast('Could not load sample semester: ' + (err && err.message ? err.message : 'error'), 'error'); }
    });
    view.querySelectorAll('[data-setup-activate]').forEach(b => b.addEventListener('click', async () => {
      const s = SHQ.state.semesters.find(x => x.id === b.dataset.setupActivate);
      if (!s) return;
      if (s.archived) { await SHQ.db.put('semesters', Object.assign({}, s, { archived: false })); await SHQ.db.loadAll(); }
      await SHQ.setSetting('activeSemesterId', s.id);
      location.hash = '#/dashboard';
      SHQ.rerender();
    }));
    view.querySelectorAll('[data-setup-delete]').forEach(b => b.addEventListener('click', async () => {
      const s = SHQ.state.semesters.find(x => x.id === b.dataset.setupDelete);
      if (!s) return;
      const ok = await SHQ.confirmDialog({ title: 'Delete semester?', message: 'Permanently delete <strong>' + SHQ.esc(s.name) + '</strong> and all of its data? This cannot be undone.', confirmLabel: 'Delete semester', danger: true });
      if (!ok) return;
      await SHQ.deleteSemesterCascade(s.id);
      SHQ.toast('Semester deleted.', 'success');
      SHQ.rerender();
    }));
  }

  /* ---------- dashboard ---------- */
  function semesterStats(sem) {
    const subjects = SHQ.get.subjectsOf(sem.id, false);
    const subjIds = new Set(subjects.map(s => s.id));
    const mods = SHQ.state.modules.filter(m => subjIds.has(m.subjectId));
    const modIds = new Set(mods.map(m => m.id));
    const completed = mods.filter(m => m.status === 'completed').length;
    const pending = mods.length - completed;
    const revDone = SHQ.state.revisions.filter(r => modIds.has(r.moduleId) && r.completed).length;
    const revTotal = mods.length * 3;
    return {
      subjects: subjects, subjectCount: subjects.length, mods: mods, totalModules: mods.length,
      completed: completed, pending: pending, pct: mods.length ? completed / mods.length * 100 : 0,
      revDone: revDone, revTotal: revTotal, revPct: revTotal ? revDone / revTotal * 100 : 0
    };
  }

  async function renderDashboard(view) {
    const sem = SHQ.get.activeSemester();
    if (!sem) { renderSetup(view); return; }
    const st = semesterStats(sem);
    const todayStr = d.today();
    const streak = SHQ.analytics.streaks(sem);
    const goal = Math.max(15, Number(SHQ.setting('dailyGoalMinutes')) || 60);
    const act = SHQ.get.activityFor(todayStr);
    const todayTasks = SHQ.get.tasksOn(todayStr);
    const nextEx = SHQ.exams.nextExam(sem);
    const cd = nextEx ? SHQ.countdown(nextEx.subject.examDate) : null;
    const upcoming = SHQ.exams.sortedExams(sem).filter(x => x.subject.examDate >= todayStr).slice(0, 4);
    const overdue = SHQ.state.tasks.filter(t => st.subjects.some(s => s.id === t.subjectId) && t.status !== 'completed' && (t.status === 'missed' || t.date < todayStr));
    const rec = SHQ.recommendations.compute();

    let html = '<div class="hero mb-2"><div>' +
      '<h1>' + SHQ.greeting() + '.</h1>' +
      '<p class="hero-sub">' + SHQ.todayLong() + ' · <strong>' + SHQ.esc(sem.name) + '</strong></p>' +
      '<div style="max-width:360px;margin-top:12px"><div class="progress-label"><span>Overall semester progress</span><b>' + st.completed + ' / ' + st.totalModules + ' modules · ' + Math.round(st.pct) + '%</b></div>' + SHQ.progressBar(st.pct) + '</div>' +
      '</div><div class="hero-side">' +
      '<div class="hero-stat"><div class="lbl">' + SHQ.icon('flame', 13) + 'Study streak</div><div class="val">' + streak.current + ' <span class="muted" style="font-size:.8rem;font-weight:500">day' + (streak.current === 1 ? '' : 's') + '</span></div><div class="tiny muted">goal ' + streak.goal + ' min/day</div></div>' +
      '<div class="hero-stat"><div class="lbl">' + SHQ.icon('clock', 13) + 'Next exam</div><div class="val">' + (nextEx ? (cd.today ? 'Today' : cd.days + ' <span class="muted" style="font-size:.8rem;font-weight:500">day' + (cd.days === 1 ? '' : 's') + '</span>') : '—') + '</div><div class="tiny muted">' + (nextEx ? SHQ.esc(nextEx.subject.code || nextEx.subject.name) + ' · ' + SHQ.fmtDate(nextEx.subject.examDate, 'short') : 'No exam scheduled') + '</div></div>' +
      '</div></div>';

    html += '<div class="stat-row mb-2">' +
      '<div class="stat-card"><div class="stat-label">' + SHQ.icon('subjects', 14) + 'Total subjects</div><div class="stat-value">' + st.subjectCount + '</div></div>' +
      '<div class="stat-card"><div class="stat-label">' + SHQ.icon('layers', 14) + 'Total modules</div><div class="stat-value">' + st.totalModules + '</div></div>' +
      '<div class="stat-card"><div class="stat-label">' + SHQ.icon('check', 14) + 'Completed modules</div><div class="stat-value">' + st.completed + '</div></div>' +
      '<div class="stat-card"><div class="stat-label">' + SHQ.icon('inbox', 14) + 'Pending modules</div><div class="stat-value">' + st.pending + '</div></div>' +
      '<div class="stat-card"><div class="stat-label">' + SHQ.icon('revision', 14) + 'Revision completion</div><div class="stat-value">' + Math.round(st.revPct) + '%</div><div class="stat-sub">' + st.revDone + ' of ' + st.revTotal + ' stages</div></div>' +
      '<div class="stat-card"><div class="stat-label">' + SHQ.icon('timer', 14) + 'Studied today</div><div class="stat-value">' + act.minutes + ' <span class="muted" style="font-size:.8rem;font-weight:500">/ ' + goal + ' min</span></div>' + SHQ.progressBar(goal ? act.minutes / goal * 100 : 0) + '</div>' +
      '</div>';

    if (!st.subjectCount) {
      html += '<div class="card mb-2">' + SHQ.emptyState('subjects', 'Start your semester', 'Add your first subject with a module count and examination date, then schedule your first study target.',
        '<a class="btn btn-primary" href="#/subjects">' + SHQ.icon('plus', 15) + 'Add subject</a>') + '</div>';
    }

    html += '<div class="detail-grid"><div class="stack">';

    // Today's focus
    html += '<div class="card"><div class="card-head"><h2>' + SHQ.icon('target', 18) + 'Today\'s Focus</h2>' +
      '<div class="row"><button class="btn btn-sm" id="dash-quick-timer">' + SHQ.icon('timer', 14) + 'Quick-start timer</button>' +
      '<button class="btn btn-sm btn-primary" id="dash-add-task">' + SHQ.icon('plus', 14) + 'Add task</button></div></div>' +
      '<div class="progress-label"><span>Daily target progress</span><b>' + act.minutes + ' / ' + goal + ' min</b></div>' + SHQ.progressBar(goal ? act.minutes / goal * 100 : 0, '', '') +
      (overdue.length ? '<div class="warn-box mt-2">' + SHQ.icon('alert', 16) + '<div class="grow"><strong>' + overdue.length + ' missed task' + (overdue.length === 1 ? '' : 's') + '.</strong> Recover them with a plan you approve.</div><a class="btn btn-sm" href="#/planner">Recovery</a></div>' : '') +
      '<div class="mt-2">';
    if (!todayTasks.length) {
      html += SHQ.emptyState('calendar-plus', 'Nothing scheduled for today', 'Add a study, practice or revision target for today.', '<button class="btn btn-primary btn-sm" id="dash-empty-add">' + SHQ.icon('plus', 14) + 'Add today\'s task</button>');
    } else {
      html += '<div id="dash-today-list" class="stack-sm">' + todayTasks.map(t => SHQ.planner.taskRowHtml(t)).join('') + '</div>';
    }
    html += '</div></div>';

    // Upcoming examinations
    html += '<div class="card"><div class="card-head"><h2>' + SHQ.icon('exams', 18) + 'Upcoming examinations</h2><a class="btn btn-sm btn-ghost" href="#/exams">Exam Centre ' + SHQ.icon('arrow-right', 13) + '</a></div>';
    if (!upcoming.length) html += '<div class="search-empty">No upcoming examinations scheduled. Add exam dates in the Exam Centre.</div>';
    else {
      html += '<div class="stack-sm">';
      upcoming.forEach(x => {
        const s = x.subject, c = SHQ.countdown(s.examDate);
        const r = x.readiness;
        html += '<div class="list-row"><div class="row-main"><div class="row-title">' + SHQ.esc(s.name) + ' <span class="tiny muted">' + SHQ.esc(s.code || '') + '</span></div>' +
          '<div class="row-meta"><span>' + SHQ.fmtDate(s.examDate, 'medium') + (s.examTime ? ', ' + SHQ.fmtTime(s.examTime) : '') + '</span>' +
          (s.venue ? '<span>' + SHQ.esc(s.venue) + '</span>' : '') + '<span>Readiness ' + (r.score == null ? '—' : r.score + '%') + '</span></div></div>' +
          '<div class="row">' + SHQ.badge(c.today ? 'Today' : 'in ' + c.days + ' day' + (c.days === 1 ? '' : 's'), c.urgent ? 'red' : 'grey') +
          '<button class="btn btn-sm" data-dash-prep="' + s.id + '">Open</button></div></div>';
      });
      html += '</div>';
    }
    html += '</div>';

    html += '</div>';

    // right column
    html += '<div class="stack">';
    html += '<div id="dash-rec">' + SHQ.recommendations.cardHtml(rec) + '</div>';
    html += '<div class="card"><div class="card-head"><h2>' + SHQ.icon('flame', 18) + 'Consistency snapshot</h2><a class="btn btn-sm btn-ghost" href="#/analytics">Analytics ' + SHQ.icon('arrow-right', 13) + '</a></div>' +
      '<div class="kv"><span class="k">Current streak</span><span class="v">' + streak.current + ' day' + (streak.current === 1 ? '' : 's') + '</span></div>' +
      '<div class="kv"><span class="k">Longest streak</span><span class="v">' + streak.longest + ' day' + (streak.longest === 1 ? '' : 's') + '</span></div>' +
      '<div class="kv"><span class="k">Active study days</span><span class="v">' + streak.activeDays + ' of ' + streak.totalDays + '</span></div>' +
      '<div class="kv"><span class="k">Consistency</span><span class="v">' + Math.round(streak.consistency) + '%</span></div>' +
      '<div class="kv"><span class="k">Today\'s target</span><span class="v">' + (act.minutes >= goal ? SHQ.badge('Goal reached', 'green', 'check') : SHQ.badge((goal - act.minutes) + ' min left', 'amber')) + '</span></div>' +
      '</div>';
    html += '</div></div>';

    view.innerHTML = html;

    /* bindings */
    view.querySelector('#dash-quick-timer').addEventListener('click', async () => {
      const subj = st.subjects[0];
      await SHQ.startTimer({ title: subj ? 'Quick study — ' + subj.name : 'Quick study session' });
    });
    view.querySelector('#dash-add-task').addEventListener('click', () => SHQ.planner.openTaskForm({ date: todayStr }));
    const emptyAdd = view.querySelector('#dash-empty-add');
    if (emptyAdd) emptyAdd.addEventListener('click', () => SHQ.planner.openTaskForm({ date: todayStr }));
    const list = view.querySelector('#dash-today-list');
    if (list) SHQ.planner.bindTaskList(list, { onChange: () => SHQ.rerender() });
    view.querySelectorAll('[data-dash-prep]').forEach(b => b.addEventListener('click', () => SHQ.exams.openPrep(b.dataset.dashPrep)));
    const recRoot = view.querySelector('#dash-rec');
    if (recRoot) SHQ.recommendations.bindCard(recRoot, rec);
  }

  /* ---------- PWA ---------- */
  function notifyUpdate(worker) {
    SHQ.toast('A new version of STUDY//HQ is ready.', '', { label: 'Reload', onClick: () => worker.postMessage({ type: 'SKIP_WAITING' }) });
  }
  function registerSW() {
    if (!('serviceWorker' in navigator)) return;
    if (location.protocol === 'file:') return;
    const doRegister = () => {
      navigator.serviceWorker.register('./service-worker.js').then(reg => {
        swRegistration = reg;
        if (reg.waiting && navigator.serviceWorker.controller) notifyUpdate(reg.waiting);
        reg.addEventListener('updatefound', () => {
          const nw = reg.installing;
          if (!nw) return;
          nw.addEventListener('statechange', () => {
            if (nw.state === 'installed' && navigator.serviceWorker.controller) notifyUpdate(nw);
          });
        });
        // Check for updates when the app becomes visible again
        document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => {}); });
      }).catch(err => console.warn('Service worker registration failed:', err));
    };
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (refreshing) return;
      refreshing = true;
      location.reload();
    });
    if (document.readyState === 'complete') doRegister(); else window.addEventListener('load', doRegister);
  }
  function showInstallButton() {
    if (document.getElementById('install-btn')) return;
    const wrap = document.getElementById('topbar-actions');
    if (!wrap) return;
    const b = document.createElement('button');
    b.id = 'install-btn'; b.type = 'button'; b.className = 'btn btn-sm';
    b.innerHTML = SHQ.icon('install', 14) + 'Install';
    b.title = 'Install STUDY//HQ as an app';
    b.addEventListener('click', promptInstall);
    wrap.insertBefore(b, wrap.firstChild);
  }
  function hideInstallButton() { const b = document.getElementById('install-btn'); if (b) b.remove(); }
  async function promptInstall() {
    if (!deferredPrompt) {
      SHQ.toast('To install: use your browser menu → "Install app" or "Add to Home screen".');
      return;
    }
    deferredPrompt.prompt();
    try { await deferredPrompt.userChoice; } catch (e) {}
    deferredPrompt = null;
    hideInstallButton();
  }
  function setupInstall() {
    window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferredPrompt = e; showInstallButton(); });
    window.addEventListener('appinstalled', () => { deferredPrompt = null; hideInstallButton(); SHQ.toast('STUDY//HQ installed.', 'success'); });
  }

  /* ---------- init ---------- */
  async function init() {
    renderNav();
    applyTheme();
    updateNet();
    window.addEventListener('online', updateNet);
    window.addEventListener('offline', updateNet);
    if (window.matchMedia) {
      const mq = window.matchMedia('(prefers-color-scheme: dark)');
      const onChange = () => { if ((SHQ.setting('theme') || 'system') === 'system') applyTheme(); };
      if (mq.addEventListener) mq.addEventListener('change', onChange);
    }
    const themeBtn = document.getElementById('theme-toggle');
    if (themeBtn) themeBtn.addEventListener('click', async () => {
      const next = effectiveTheme() === 'dark' ? 'light' : 'dark';
      await SHQ.setSetting('theme', next);
      applyTheme();
    });
    const skipLink = document.querySelector('.skip-link');
    if (skipLink) skipLink.addEventListener('click', (e) => {
      e.preventDefault();
      const v = document.getElementById('view');
      if (v) {
        v.focus();
        if (typeof v.scrollIntoView === 'function') v.scrollIntoView({ block: 'start' });
      }
    });
    try {
      await SHQ.db.loadAll();
    } catch (err) {
      document.getElementById('view').innerHTML = '<div class="card"><h2>Local database error</h2><p class="muted mt-1">' +
        SHQ.esc(err && err.message ? err.message : 'IndexedDB could not be opened.') +
        '</p><p class="small muted mt-2">STUDY//HQ stores data in this browser with IndexedDB. Check that private mode is off and that site data is allowed, then reload.</p></div>';
      return;
    }
    // Repair a missing or dangling active semester pointer
    const activeId = SHQ.setting('activeSemesterId');
    if (!activeId || !SHQ.state.semesters.some(s => s.id === activeId)) {
      if (SHQ.state.semesters.length) {
        const next = SHQ.state.semesters.find(s => !s.archived) || null;
        if (next) await SHQ.setSetting('activeSemesterId', next.id);
      }
    }
    applyTheme();
    try { await SHQ.db.markMissedTasks(); } catch (e) { console.warn(e); }
    window.addEventListener('hashchange', () => render(false));
    registerSW();
    setupInstall();
    await render(false);
  }

  SHQ.rerender = () => render(true);
  SHQ.applyTheme = applyTheme;
  SHQ.updateChrome = updateChrome;
  SHQ.promptInstall = promptInstall;
  SHQ.NAV = NAV;

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
