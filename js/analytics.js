/* STUDY//HQ — Analytics: heatmap, streaks, charts — all from real stored data */
(function () {
  'use strict';
  const SHQ = window.SHQ;
  const d = SHQ.d;
  const state = { metric: 'time' };
  const METRICS = [
    { value: 'time', label: 'Study time (minutes)' },
    { value: 'sessions', label: 'Study sessions' },
    { value: 'modules', label: 'Completed modules' },
    { value: 'revisions', label: 'Completed revision tasks' }
  ];
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  function levelFor(metric, value, goal) {
    if (!value || value <= 0) return 0;
    if (metric === 'time') {
      if (value < goal * 0.5) return 1;
      if (value < goal) return 2;
      return 3;
    }
    if (value === 1) return 1;
    if (value === 2) return 2;
    return 3;
  }
  function metricValue(metric, act) {
    if (metric === 'time') return act.minutes || 0;
    if (metric === 'sessions') return act.sessions || 0;
    if (metric === 'modules') return act.modulesCompleted || 0;
    return act.revisionsCompleted || 0;
  }
  function metricUnit(metric) {
    return metric === 'time' ? 'min' : metric === 'sessions' ? 'session(s)' : metric === 'modules' ? 'module(s) completed' : 'revision(s) completed';
  }

  function heatmapData(semester, metric) {
    const todayStr = d.today();
    let start = semester && semester.startDate ? semester.startDate : d.addDays(todayStr, -30);
    let end = semester && semester.endDate ? semester.endDate : d.addDays(todayStr, 30);
    if (end < start) end = d.addDays(start, 30);
    if (d.daysBetween(start, end) > 450) end = d.addDays(start, 450);
    const goal = Math.max(15, Number(SHQ.setting('dailyGoalMinutes')) || 60);
    const startDow = (d.parseDate(start).getDay() + 6) % 7;
    const gridStart = d.addDays(start, -startDow);
    const totalDays = d.daysBetween(gridStart, end) + 1;
    const weeks = Math.ceil(totalDays / 7);
    const cols = [];
    for (let w = 0; w < weeks; w++) {
      const cells = [];
      for (let i = 0; i < 7; i++) {
        const day = d.addDays(gridStart, w * 7 + i);
        const inRange = day >= start && day <= end;
        let value = 0;
        if (inRange) value = metricValue(metric, SHQ.get.activityFor(day));
        cells.push({ date: day, inRange: inRange, value: value, level: inRange ? levelFor(metric, value, goal) : -1 });
      }
      cols.push(cells);
    }
    let lastMonth = -1;
    const months = cols.map(cells => {
      const first = cells.find(c => c.inRange);
      if (!first) return '';
      const m = d.parseDate(first.date).getMonth();
      if (m !== lastMonth) { lastMonth = m; return MONTHS[m]; }
      return '';
    });
    return { start: start, end: end, weeks: weeks, cols: cols, months: months, goal: goal, metric: metric };
  }

  function heatmapHtml(data) {
    const unit = metricUnit(data.metric);
    let html = '<div class="heat-wrap"><div class="heat-inner">' +
      '<div class="heat-days"><span></span><span>Mon</span><span></span><span>Wed</span><span></span><span>Fri</span><span></span></div>' +
      '<div><div class="heat-months" style="grid-template-columns:repeat(' + data.weeks + ',12px)">' +
      data.months.map(m => '<span>' + m + '</span>').join('') + '</div><div class="heat-grid">';
    data.cols.forEach(cells => cells.forEach(c => {
      if (c.level === -1) html += '<span class="heat-cell" style="background:transparent" aria-hidden="true"></span>';
      else html += '<span class="heat-cell" data-l="' + c.level + '" title="' + SHQ.fmtDate(c.date) + ' — ' + c.value + ' ' + unit + '"></span>';
    }));
    html += '</div></div></div></div>' +
      '<div class="row-between mt-1"><div class="heat-legend"><span>Less</span>' +
      [0, 1, 2, 3].map(l => '<span class="heat-cell" data-l="' + l + '"></span>').join('') +
      '<span>More</span></div><span class="tiny muted">' + SHQ.fmtDate(data.start) + ' → ' + SHQ.fmtDate(data.end) +
      (data.metric === 'time' ? ' · levels vs daily goal (' + data.goal + ' min)' : ' · levels: 1, 2, 3+ events') + '</span></div>';
    return html;
  }

  function streaks(semester) {
    const goal = Math.max(1, Number(SHQ.setting('dailyGoalMinutes')) || 60);
    const todayStr = d.today();
    let start = semester && semester.startDate && semester.startDate < todayStr ? semester.startDate : todayStr;
    Object.keys(SHQ.state.activity).forEach(dt => {
      if (dt < start && dt <= todayStr) start = dt;
    });
    if (d.daysBetween(start, todayStr) > 400) start = d.addDays(todayStr, -400);
    const totalDays = d.daysBetween(start, todayStr) + 1;
    const active = {};
    let activeDays = 0;
    for (let day = start; day <= todayStr; day = d.addDays(day, 1)) {
      const ok = (SHQ.get.activityFor(day).minutes || 0) >= goal;
      active[day] = ok;
      if (ok) activeDays++;
    }
    let current = 0;
    let cur = todayStr;
    if (!active[cur]) cur = d.addDays(todayStr, -1);
    while (active[cur]) { current++; cur = d.addDays(cur, -1); }
    let longest = 0, run = 0;
    for (let day = start; day <= todayStr; day = d.addDays(day, 1)) {
      if (active[day]) { run++; if (run > longest) longest = run; } else run = 0;
    }
    return { current: current, longest: longest, activeDays: activeDays, totalDays: totalDays, consistency: totalDays ? (activeDays / totalDays) * 100 : 0, goal: goal };
  }

  function fmtMinutes(mins) {
    const m = Math.max(0, Math.round(mins || 0));
    if (m < 60) return m + ' min';
    const h = Math.floor(m / 60), r = m % 60;
    return h + 'h' + (r ? ' ' + r + 'm' : '');
  }

  function barChart(days, unit) {
    const max = Math.max(1, Math.max.apply(null, days.map(x => x.value || 0)));
    let html = '<div class="bars">';
    days.forEach(day => {
      const v = day.value || 0;
      const h = v > 0 ? Math.max(4, Math.round(v / max * 100)) : 0;
      html += '<div class="bar-col" title="' + SHQ.esc(day.full) + ': ' + v + ' ' + unit + '">' +
        '<div class="bar-plot"><div class="bar' + (v > 0 ? '' : ' empty-bar') + '" style="height:' + (v > 0 ? h : 2) + '%"></div></div></div>';
    });
    html += '</div><div class="bar-axis">' + days.map(x => '<span>' + SHQ.esc(x.label) + '</span>').join('') + '</div>';
    return html;
  }

  function pairedChart(days) {
    const max = Math.max(1, Math.max.apply(null, days.map(x => Math.max(x.a || 0, x.b || 0))));
    let html = '<div class="bars">';
    days.forEach(day => {
      const a = day.a || 0, b = day.b || 0;
      const ha = a > 0 ? Math.max(4, Math.round(a / max * 100)) : 0;
      const hb = b > 0 ? Math.max(4, Math.round(b / max * 100)) : 0;
      html += '<div class="bar-col" title="' + SHQ.esc(day.full) + ' — planned ' + a + ' min, actual ' + b + ' min">' +
        '<div class="bar-plot">' +
        '<div class="bar' + (a > 0 ? '' : ' empty-bar') + '" style="height:' + (a > 0 ? ha : 2) + '%"></div>' +
        '<div class="bar alt' + (b > 0 ? '' : ' empty-bar') + '" style="height:' + (b > 0 ? hb : 2) + '%"></div>' +
        '</div></div>';
    });
    html += '</div><div class="bar-axis">' + days.map(x => '<span>' + SHQ.esc(x.label) + '</span>').join('') + '</div>' +
      '<div class="chart-legend"><span><i style="background:var(--accent)"></i>Planned minutes</span><span><i style="background:var(--info)"></i>Actual recorded minutes</span></div>';
    return html;
  }

  function lastNDays(n) {
    const todayStr = d.today();
    const arr = [];
    for (let i = n - 1; i >= 0; i--) {
      const day = d.addDays(todayStr, -i);
      arr.push({ date: day, label: SHQ.fmtDate(day, 'short').split(' ')[0], full: SHQ.fmtDate(day, 'medium') });
    }
    return arr;
  }

  function render(view) {
    const sem = SHQ.get.activeSemester();
    view.innerHTML = '<div class="page-head"><div><h1>Analytics</h1><p class="page-sub">' +
      (sem ? SHQ.esc(sem.name) + ' · Real numbers from your stored study data.' : 'No active semester yet.') + '</p></div></div><div id="an-body"></div>';
    const body = view.querySelector('#an-body');
    if (!sem) {
      body.innerHTML = SHQ.emptyState('analytics', 'No active semester', 'Create or activate a semester first.', '<a class="btn btn-primary" href="#/settings">Open Settings &amp; Data</a>');
      return;
    }
    const subjects = SHQ.get.subjectsOf(sem.id, false);
    const subjIds = new Set(subjects.map(s => s.id));
    const mods = SHQ.state.modules.filter(m => subjIds.has(m.subjectId));
    const modIds = new Set(mods.map(m => m.id));
    const tasks = SHQ.state.tasks.filter(t => subjIds.has(t.subjectId));
    const sessions = SHQ.state.sessions.filter(x => !x.subjectId || subjIds.has(x.subjectId));
    const revisions = SHQ.state.revisions.filter(r => modIds.has(r.moduleId));
    const completedMods = mods.filter(m => m.status === 'completed').length;
    const revDone = revisions.filter(r => r.completed).length;
    const revTotal = mods.length * 3;
    const totalStudyMin = Object.keys(SHQ.state.activity).filter(dt => dt >= (sem.startDate || '0000-01-01') && dt <= (sem.endDate || '9999-12-31')).reduce((a, dt) => a + (SHQ.state.activity[dt].minutes || 0), 0) ||
      sessions.reduce((a, x) => a + (x.minutes || 0), 0);
    const missed = tasks.filter(t => t.status === 'missed' || ((t.status === 'pending' || t.status === 'in_progress' || t.status === 'rescheduled') && t.date < d.today()));
    const st = streaks(sem);
    const heat = heatmapData(sem, state.metric);
    const days = lastNDays(14);

    // stat cards
    let html = '<div class="stat-row mb-2">' +
      '<div class="stat-card"><div class="stat-label">' + SHQ.icon('layers', 14) + 'Total modules completed</div><div class="stat-value">' + completedMods + ' <span class="muted" style="font-size:.85rem;font-weight:500">/ ' + mods.length + '</span></div><div class="stat-sub">' + subjects.length + ' subject' + (subjects.length === 1 ? '' : 's') + '</div></div>' +
      '<div class="stat-card"><div class="stat-label">' + SHQ.icon('timer', 14) + 'Recorded study time</div><div class="stat-value">' + fmtMinutes(totalStudyMin) + '</div><div class="stat-sub">' + sessions.length + ' study session' + (sessions.length === 1 ? '' : 's') + '</div></div>' +
      '<div class="stat-card"><div class="stat-label">' + SHQ.icon('flame', 14) + 'Current streak</div><div class="stat-value">' + st.current + ' <span class="muted" style="font-size:.85rem;font-weight:500">day' + (st.current === 1 ? '' : 's') + '</span></div><div class="stat-sub">Daily goal: ' + st.goal + ' min</div></div>' +
      '<div class="stat-card"><div class="stat-label">' + SHQ.icon('revision', 14) + 'Revision completion</div><div class="stat-value">' + (revTotal ? Math.round(revDone / revTotal * 100) : 0) + '%</div><div class="stat-sub">' + revDone + ' of ' + revTotal + ' stages</div></div>' +
      '<div class="stat-card"><div class="stat-label">' + SHQ.icon('alert', 14) + 'Missed study targets</div><div class="stat-value">' + missed.length + '</div><div class="stat-sub">open overdue task' + (missed.length === 1 ? '' : 's') + '</div></div>' +
      '<div class="stat-card"><div class="stat-label">' + SHQ.icon('calendar', 14) + 'Active study days</div><div class="stat-value">' + st.activeDays + ' <span class="muted" style="font-size:.85rem;font-weight:500">/ ' + st.totalDays + '</span></div><div class="stat-sub">' + Math.round(st.consistency) + '% consistency</div></div>' +
      '</div>';

    // heatmap card
    html += '<div class="card mb-2"><div class="card-head"><h2>' + SHQ.icon('flame', 18) + 'Study heatmap</h2>' +
      '<div class="row"><label class="tiny muted" for="heat-metric">Metric:</label><select class="input" id="heat-metric" style="width:auto">' + SHQ.options(METRICS, state.metric) + '</select></div></div>' +
      '<p class="card-sub mb-2">Activity calendar for the semester. A day counts toward your streak only when recorded study time reaches your daily goal (' + st.goal + ' min) — opening the app does not count.</p>' +
      heatmapHtml(heat) +
      '<div class="stat-row mt-2">' +
      '<div class="stat-card" style="box-shadow:none"><div class="stat-label">Current streak</div><div class="stat-value">' + st.current + '</div></div>' +
      '<div class="stat-card" style="box-shadow:none"><div class="stat-label">Longest streak</div><div class="stat-value">' + st.longest + '</div></div>' +
      '<div class="stat-card" style="box-shadow:none"><div class="stat-label">Active study days</div><div class="stat-value">' + st.activeDays + '</div></div>' +
      '<div class="stat-card" style="box-shadow:none"><div class="stat-label">Weekly consistency</div><div class="stat-value">' + Math.round(st.consistency) + '%</div><div class="stat-sub">active days ÷ days elapsed</div></div>' +
      '</div></div>';

    // charts
    const modulesDays = days.map(day => ({ label: day.label, full: day.full, value: SHQ.get.activityFor(day.date).modulesCompleted || 0 }));
    const moduleTotal14 = modulesDays.reduce((a, x) => a + x.value, 0);
    html += '<div class="grid grid-2 mb-2">';
    html += '<div class="card"><div class="card-head"><h2>' + SHQ.icon('layers', 18) + 'Daily module completion</h2><span class="muted small">' + moduleTotal14 + ' in 14 days</span></div>' +
      (moduleTotal14 ? '' : '<p class="card-sub mb-1">No modules completed in the last 14 days.</p>') + barChart(modulesDays, 'module(s)') + '</div>';

    const plannedByDate = {};
    tasks.forEach(t => { plannedByDate[t.date] = (plannedByDate[t.date] || 0) + (Number(t.duration) || 0); });
    const pva = days.map(day => ({ label: day.label, full: day.full, a: plannedByDate[day.date] || 0, b: SHQ.get.activityFor(day.date).minutes || 0 }));
    html += '<div class="card"><div class="card-head"><h2>' + SHQ.icon('trend', 18) + 'Planned vs actual (14 days)</h2></div>' + pairedChart(pva) + '</div>';

    const timeDays = days.map(day => ({ label: day.label, full: day.full, value: SHQ.get.activityFor(day.date).minutes || 0 }));
    html += '<div class="card"><div class="card-head"><h2>' + SHQ.icon('timer', 18) + 'Recorded study time (14 days)</h2><span class="muted small">' + fmtMinutes(timeDays.reduce((a, x) => a + x.value, 0)) + '</span></div>' + barChart(timeDays, 'min') + '</div>';

    html += '<div class="card"><div class="card-head"><h2>' + SHQ.icon('subjects', 18) + 'Subject-wise completion</h2></div>';
    if (!subjects.length) html += '<div class="search-empty">No subjects yet.</div>';
    else {
      subjects.forEach(s => {
        const stt = SHQ.subjects.completionStats(s.id);
        html += '<div class="hbar-row"><span class="hbar-label" title="' + SHQ.esc(s.name) + '">' + SHQ.esc(s.name) + '</span>' +
          '<span class="hbar-track"><span class="hbar-fill" style="width:' + Math.round(stt.pct) + '%;display:block;background:' + SHQ.esc(SHQ.subjectColor(s)) + '"></span></span>' +
          '<span class="hbar-val">' + stt.done + '/' + stt.total + '</span></div>';
      });
    }
    html += '</div>';

    html += '<div class="card"><div class="card-head"><h2>' + SHQ.icon('revision', 18) + 'Revision completion by subject</h2></div>';
    if (!subjects.length) html += '<div class="search-empty">No subjects yet.</div>';
    else {
      subjects.forEach(s => {
        const stt = SHQ.subjects.completionStats(s.id);
        html += '<div class="hbar-row"><span class="hbar-label" title="' + SHQ.esc(s.name) + '">' + SHQ.esc(s.name) + '</span>' +
          '<span class="hbar-track"><span class="hbar-fill" style="width:' + Math.round(stt.revPct) + '%;display:block"></span></span>' +
          '<span class="hbar-val">' + Math.round(stt.revPct) + '%</span></div>';
      });
    }
    html += '</div>';

    html += '<div class="card"><div class="card-head"><h2>' + SHQ.icon('alert', 18) + 'Missed study targets</h2><span class="muted small">' + missed.length + ' open</span></div>';
    if (!missed.length) html += '<div class="search-empty">No missed targets. Great consistency!</div>';
    else {
      const bySubject = {};
      missed.forEach(t => { const s = SHQ.get.subjectOf(t.subjectId); const k = s ? s.name : 'No subject'; bySubject[k] = (bySubject[k] || 0) + 1; });
      Object.keys(bySubject).forEach(name => {
        html += '<div class="hbar-row"><span class="hbar-label" title="' + SHQ.esc(name) + '">' + SHQ.esc(name) + '</span>' +
          '<span class="hbar-track"><span class="hbar-fill" style="width:' + Math.round(bySubject[name] / missed.length * 100) + '%;display:block;background:var(--danger)"></span></span>' +
          '<span class="hbar-val">' + bySubject[name] + '</span></div>';
      });
      html += '<div class="tiny muted mt-2">Open the <a href="#/planner">Study Planner → Recovery</a> to fit overdue tasks back into your schedule.</div>';
    }
    html += '</div>';

    html += '</div>';
    body.innerHTML = html;
    body.querySelector('#heat-metric').addEventListener('change', (e) => { state.metric = e.target.value; render(view); });
  }

  SHQ.analytics = { render: render, heatmapData: heatmapData, streaks: streaks, heatmapHtml: heatmapHtml, fmtMinutes: fmtMinutes };
})();
