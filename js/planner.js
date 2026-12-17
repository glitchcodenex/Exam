/* STUDY//HQ — Study Planner: daily, weekly, calendar, upcoming, task CRUD */
(function () {
  'use strict';
  const SHQ = window.SHQ;
  const d = SHQ.d;
  const state = { tab: 'daily', date: d.today(), month: null, typeFilter: 'all' };
  let activeView = null;
  let activeBody = null;

  function esc(v) { return SHQ.esc(v); }
  function mondayOf(dateStr) {
    const dt = d.parseDate(dateStr);
    const dow = (dt.getDay() + 6) % 7;
    dt.setDate(dt.getDate() - dow);
    return d.dateStr(dt);
  }
  function monthKey(dateStr) { return String(dateStr).slice(0, 7); }
  function isToday(dateStr) { return dateStr === d.today(); }

  /* ---------- task rows & actions ---------- */
  function taskRowHtml(t) {
    const subj = SHQ.get.subjectOf(t.subjectId);
    const mod = t.moduleId ? SHQ.get.moduleOf(t.moduleId) : null;
    const done = t.status === 'completed';
    const missed = t.status === 'missed';
    const typeMap = { study: ['Study', 'grey'], practice: ['Practice', 'blue'], revision: ['Revision', 'amber'], custom: ['Custom', 'grey'] };
    const tm = typeMap[t.type] || typeMap.study;
    const cd = SHQ.countdown(t.date);
    return '<div class="task-row' + (done ? ' done' : '') + (missed ? ' missed' : '') + '" data-task-row="' + t.id + '">' +
      '<input type="checkbox" data-task-complete="' + t.id + '"' + (done ? ' checked' : '') + ' aria-label="Mark ' + esc(t.title) + ' as complete">' +
      '<div class="task-main">' +
      '<div class="task-title">' + esc(t.title) + '</div>' +
      '<div class="row-meta">' +
      (subj ? '<span class="tag"><span class="subj-dot" style="background:' + esc(SHQ.subjectColor(subj)) + '"></span>' + esc(subj.name) + (mod ? ' · M' + mod.number : '') + '</span>' : '') +
      '<span class="tag">' + SHQ.icon('clock', 12) + (t.duration || 0) + ' min</span>' +
      '<span class="tag">' + SHQ.icon('calendar', 12) + SHQ.fmtDate(t.date, 'short') + (cd && !cd.past ? ' · ' + cd.text : '') + '</span>' +
      SHQ.badge(tm[0], tm[1]) + ' ' + SHQ.priorityBadge(t.priority) +
      (t.status !== 'pending' ? ' ' + SHQ.statusBadge(t.status) : '') +
      (t.history && t.history.length ? ' <span class="tag" title="Rescheduled ' + t.history.length + ' time(s)">' + SHQ.icon('refresh', 12) + t.history.length + '</span>' : '') +
      '</div>' +
      (t.description ? '<div class="small muted mt-1 break">' + esc(t.description) + '</div>' : '') +
      '</div>' +
      '<div class="task-actions">' +
      (!done ? '<button class="icon-btn sm" data-task-action="timer" data-task-id="' + t.id + '" title="Start study timer" aria-label="Start timer for ' + esc(t.title) + '">' + SHQ.icon('timer', 15) + '</button>' : '') +
      (mod ? '<a class="icon-btn sm" href="#/module/' + mod.id + '" title="Open module" aria-label="Open module ' + esc(mod.title) + '">' + SHQ.icon('book', 15) + '</a>' : '') +
      (!done ? '<button class="icon-btn sm" data-task-action="reschedule" data-task-id="' + t.id + '" title="Reschedule" aria-label="Reschedule ' + esc(t.title) + '">' + SHQ.icon('calendar', 15) + '</button>' : '') +
      '<button class="icon-btn sm" data-task-action="edit" data-task-id="' + t.id + '" title="Edit task" aria-label="Edit ' + esc(t.title) + '">' + SHQ.icon('edit', 15) + '</button>' +
      '<button class="icon-btn sm danger" data-task-action="delete" data-task-id="' + t.id + '" title="Delete task" aria-label="Delete ' + esc(t.title) + '">' + SHQ.icon('trash', 15) + '</button>' +
      '</div></div>';
  }

  function bindTaskList(container, opts) {
    if (!container || container.dataset.bound === '1') return;
    container.dataset.bound = '1';
    opts = opts || {};
    const done = () => { if (opts.onChange) opts.onChange(); else rerenderBody(); };
    container.addEventListener('change', async (e) => {
      const cb = e.target.closest('[data-task-complete]');
      if (!cb) return;
      cb.disabled = true;
      try {
        await toggleTask(cb.dataset.taskComplete, cb.checked);
        done();
      } catch (err) { cb.disabled = false; SHQ.toast('Could not update task.', 'error'); }
    });
    container.addEventListener('click', async (e) => {
      const btn = e.target.closest('[data-task-action]');
      if (!btn) return;
      const id = btn.dataset.taskId;
      const action = btn.dataset.taskAction;
      if (action === 'timer') {
        const t = SHQ.get.taskOf(id);
        if (!t) return;
        const subj = SHQ.get.subjectOf(t.subjectId);
        await SHQ.startTimer({ taskId: id, subjectId: t.subjectId, moduleId: t.moduleId || null, title: t.title });
        done();
      } else if (action === 'reschedule') {
        openReschedule(id, { onChange: done });
      } else if (action === 'edit') {
        openTaskForm({ taskId: id, onChange: done });
      } else if (action === 'delete') {
        const t = SHQ.get.taskOf(id);
        if (!t) return;
        const ok = await SHQ.confirmDialog({ title: 'Delete task?', message: 'Delete "<strong>' + esc(t.title) + '</strong>" scheduled for ' + SHQ.fmtDate(t.date) + '? This cannot be undone.', confirmLabel: 'Delete task', danger: true });
        if (!ok) return;
        await SHQ.db.del('tasks', id);
        await SHQ.db.loadAll();
        SHQ.toast('Task deleted.', 'success');
        done();
      }
    });
  }

  async function toggleTask(taskId, completed) {
    const t = SHQ.get.taskOf(taskId);
    if (!t) return;
    const already = t.status === 'completed';
    if (already === completed) return;
    const todayStr = d.today();
    if (completed) {
      const dur = Number(t.duration) || 0;
      const ops = {
        put: [{ store: 'tasks', obj: Object.assign({}, t, { status: 'completed', completedAt: SHQ.nowISO() }) }],
        activity: { date: todayStr, deltas: { tasksCompleted: 1, minutes: dur, sessions: dur > 0 ? 1 : 0 } }
      };
      await SHQ.db.commit(ops);
      await SHQ.db.loadAll();
      SHQ.toast('Task completed. Planned duration logged as study time.', 'success');
    } else {
      const compDate = t.completedAt ? d.dateStr(new Date(t.completedAt)) : todayStr;
      const dur = Number(t.duration) || 0;
      const reopened = Object.assign({}, t, { status: (t.date < todayStr ? 'missed' : 'pending'), completedAt: null });
      const ops = {
        put: [{ store: 'tasks', obj: reopened }],
        activity: { date: compDate, deltas: { tasksCompleted: -1, minutes: -dur, sessions: dur > 0 ? -1 : 0 } }
      };
      await SHQ.db.commit(ops);
      await SHQ.db.loadAll();
      SHQ.toast('Task reopened.', 'success');
    }
  }

  /* ---------- task form ---------- */
  function moduleOptionsFor(subjectId, selectedModuleId) {
    const mods = SHQ.get.modulesOf(subjectId);
    let html = '<option value="">— No specific module —</option>';
    mods.forEach(m => {
      html += '<option value="' + m.id + '"' + (selectedModuleId === m.id ? ' selected' : '') + '>Module ' + m.number + ' — ' + esc(m.title) + '</option>';
    });
    return html;
  }

  function openTaskForm(opts) {
    opts = opts || {};
    const sem = SHQ.get.activeSemester();
    if (!sem) { SHQ.toast('Create or activate a semester first.', 'error'); return; }
    const existing = opts.taskId ? SHQ.get.taskOf(opts.taskId) : null;
    const subjects = SHQ.get.subjectsOf(sem.id, true).filter(s => !s.archived || (existing && existing.subjectId === s.id));
    if (!subjects.length) { SHQ.toast('Create a subject first, then schedule tasks for it.', 'error'); return; }
    const subjectId = existing ? existing.subjectId : (opts.subjectId || subjects[0].id);
    const moduleId = existing ? (existing.moduleId || '') : (opts.moduleId || '');
    const type = existing ? existing.type : (opts.type || 'study');
    const date = existing ? existing.date : (opts.date || d.today());
    const presetTitle = existing ? existing.title : (opts.title || '');
    const body = '<form id="task-form" novalidate><div class="form-grid">' +
      '<div class="field"><label for="tf-subject">Subject *</label><select class="input" id="tf-subject" name="subjectId" required>' +
      SHQ.options(subjects.map(s => ({ value: s.id, label: s.name + (s.archived ? ' (archived)' : '') })), subjectId) + '</select></div>' +
      '<div class="field"><label for="tf-module">Module (optional)</label><select class="input" id="tf-module" name="moduleId">' + moduleOptionsFor(subjectId, moduleId) + '</select></div>' +
      '<div class="field span-2"><label for="tf-title">Task title *</label><input class="input" id="tf-title" name="title" maxlength="160" required value="' + esc(presetTitle) + '" placeholder="e.g. Study Module 3 — Normal distribution"></div>' +
      '<div class="field"><label for="tf-type">Task type</label><select class="input" id="tf-type" name="type">' +
      SHQ.options([{ value: 'study', label: 'Study (initial learning)' }, { value: 'practice', label: 'Practice (counts in readiness)' }, { value: 'revision', label: 'Revision' }, { value: 'custom', label: 'Custom' }], type) + '</select></div>' +
      '<div class="field"><label for="tf-date">Date *</label><input class="input" id="tf-date" name="date" type="date" required value="' + esc(date) + '"></div>' +
      '<div class="field"><label for="tf-duration">Estimated duration (minutes)</label><input class="input" id="tf-duration" name="duration" type="number" min="5" max="600" step="5" value="' + (existing && existing.duration ? existing.duration : 60) + '"></div>' +
      '<div class="field"><label for="tf-priority">Priority</label><select class="input" id="tf-priority" name="priority">' +
      SHQ.options([{ value: 'high', label: 'High' }, { value: 'medium', label: 'Medium' }, { value: 'low', label: 'Low' }], existing ? existing.priority : 'medium') + '</select></div>' +
      '<div class="field span-2"><label for="tf-desc">Description (optional)</label><textarea class="input" id="tf-desc" name="description" maxlength="1000" placeholder="What exactly will you do?">' + esc(existing ? (existing.description || '') : '') + '</textarea></div>' +
      '</div><div class="modal-foot"><button type="button" class="btn" data-cancel>Cancel</button><button type="submit" class="btn btn-primary">' + (existing ? 'Save changes' : 'Schedule task') + '</button></div></form>';

    SHQ.openModal({
      title: existing ? 'Edit task' : 'New study task',
      wide: true,
      body: body,
      onOpen(el, close) {
        const form = el.querySelector('#task-form');
        const subjSel = form.elements.subjectId;
        const modSel = form.elements.moduleId;
        const titleInput = form.elements.title;
        subjSel.addEventListener('change', () => {
          modSel.innerHTML = moduleOptionsFor(subjSel.value, '');
        });
        modSel.addEventListener('change', () => {
          const m = modSel.value ? SHQ.get.moduleOf(modSel.value) : null;
          if (m && (!titleInput.value.trim() || titleInput.dataset.auto === '1')) {
            const t = form.elements.type.value;
            titleInput.value = (t === 'practice' ? 'Practice: ' : 'Study ') + 'Module ' + m.number + ' ' + m.title;
            titleInput.dataset.auto = '1';
          }
        });
        titleInput.addEventListener('input', () => { titleInput.dataset.auto = '0'; });
        el.querySelector('[data-cancel]').addEventListener('click', close);
        let busy = false;
        form.addEventListener('submit', async (e) => {
          e.preventDefault();
          if (busy) return;
          const data = {
            subjectId: subjSel.value,
            moduleId: modSel.value || null,
            title: titleInput.value.trim(),
            type: form.elements.type.value,
            date: form.elements.date.value,
            duration: parseInt(form.elements.duration.value, 10),
            priority: form.elements.priority.value,
            description: form.elements.description.value.trim()
          };
          if (!data.subjectId) { SHQ.toast('Choose a subject.', 'error'); return; }
          if (!data.title) { SHQ.toast('Enter a task title.', 'error'); return; }
          if (!data.date) { SHQ.toast('Choose a date for the task.', 'error'); return; }
          if (isNaN(data.duration) || data.duration < 5) { SHQ.toast('Duration must be at least 5 minutes.', 'error'); return; }
          if (data.duration > 600) data.duration = 600;
          const btn = form.querySelector('button[type="submit"]');
          busy = true; btn.disabled = true;
          try {
            if (existing) {
              const changedDate = existing.date !== data.date;
              const updated = Object.assign({}, existing, data);
              if (changedDate) {
                updated.history = (existing.history || []).concat([{ from: existing.date, to: data.date, at: SHQ.nowISO(), reason: 'Edited date' }]);
                if (updated.status === 'missed' || updated.status === 'rescheduled') updated.status = data.date < d.today() ? 'missed' : (data.date === d.today() ? 'pending' : 'rescheduled');
              }
              await SHQ.db.put('tasks', updated);
            } else {
              const dup = SHQ.state.tasks.some(t => t.subjectId === data.subjectId && (t.moduleId || null) === data.moduleId && t.title === data.title && t.date === data.date && t.status !== 'completed');
              if (dup) { SHQ.toast('A similar open task already exists for that date.', 'error'); busy = false; btn.disabled = false; return; }
              const rec = Object.assign({ id: SHQ.uid('task'), status: 'pending', completedAt: null, history: [], createdAt: SHQ.nowISO() }, data);
              await SHQ.db.put('tasks', rec);
            }
            await SHQ.db.loadAll();
            close();
            SHQ.toast(existing ? 'Task updated.' : 'Task scheduled.', 'success');
            if (opts.onChange) opts.onChange(); else SHQ.rerender();
          } catch (err) {
            SHQ.toast('Could not save task: ' + (err && err.message ? err.message : 'error'), 'error');
            busy = false; btn.disabled = false;
          }
        });
      }
    });
  }

  function openReschedule(taskId, opts) {
    opts = opts || {};
    const t = SHQ.getTaskOf ? SHQ.getTaskOf(taskId) : SHQ.get.taskOf(taskId);
    if (!t) return;
    const body = '<form id="resched-form"><p class="modal-text mb-2">Current date: <strong>' + SHQ.fmtDate(t.date) + '</strong>. The task keeps its history and ID — no duplicate is created.</p>' +
      '<div class="form-grid"><div class="field"><label for="rs-date">New date *</label><input class="input" id="rs-date" name="date" type="date" required value="' + esc(t.date < d.today() ? d.today() : d.addDays(t.date, 1)) + '"></div>' +
      '<div class="field"><label for="rs-reason">Reason (optional)</label><input class="input" id="rs-reason" name="reason" maxlength="160" placeholder="e.g. Ran out of time"></div></div>' +
      '<div class="modal-foot"><button type="button" class="btn" data-cancel>Cancel</button><button type="submit" class="btn btn-primary">Reschedule task</button></div></form>';
    SHQ.openModal({
      title: 'Reschedule task', body: body,
      onOpen(el, close) {
        const form = el.querySelector('#resched-form');
        el.querySelector('[data-cancel]').addEventListener('click', close);
        let busy = false;
        form.addEventListener('submit', async (e) => {
          e.preventDefault();
          if (busy) return;
          const newDate = form.elements.date.value;
          if (!newDate) { SHQ.toast('Choose a new date.', 'error'); return; }
          if (newDate === t.date) { SHQ.toast('Choose a different date to reschedule.', 'error'); return; }
          const btn = form.querySelector('button[type="submit"]');
          busy = true; btn.disabled = true;
          const updated = Object.assign({}, t, {
            date: newDate,
            status: newDate < d.today() ? 'missed' : (newDate === d.today() ? 'pending' : 'rescheduled'),
            missedAt: null,
            history: (t.history || []).concat([{ from: t.date, to: newDate, at: SHQ.nowISO(), reason: form.elements.reason.value.trim() || 'Rescheduled manually' }])
          });
          await SHQ.db.put('tasks', updated);
          await SHQ.db.loadAll();
          close();
          SHQ.toast('Task rescheduled to ' + SHQ.fmtDate(newDate) + '.', 'success');
          if (opts.onChange) opts.onChange(); else SHQ.rerender();
        });
      }
    });
  }

  /* ---------- planner shell ---------- */
  async function render(view) {
    activeView = view;
    const sem = SHQ.get.activeSemester();
    if (!sem) {
      view.innerHTML = '<div class="page-head"><div><h1>Study Planner</h1></div></div>' +
        SHQ.emptyState('planner', 'No active semester', 'Create or activate a semester in Settings & Data to start planning.', '<a class="btn btn-primary" href="#/settings">Open Settings &amp; Data</a>');
      return;
    }
    if (!state.date) state.date = d.today();
    view.innerHTML = '<div class="page-head"><div><h1>Study Planner</h1><p class="page-sub">' + esc(sem.name) + ' · Plan daily targets, review your week and recover missed work.</p></div>' +
      '<div class="page-actions"><button class="btn btn-primary" id="planner-new-task">' + SHQ.icon('plus', 16) + 'New task</button></div></div>' +
      '<div class="toolbar"><div class="tabs" role="tablist" id="planner-tabs">' +
      [['daily', 'Daily'], ['weekly', 'Weekly'], ['calendar', 'Calendar'], ['upcoming', 'Upcoming'], ['recovery', 'Recovery']].map(t =>
        '<button type="button" class="tab' + (state.tab === t[0] ? ' active' : '') + '" role="tab" aria-selected="' + (state.tab === t[0]) + '" data-ptab="' + t[0] + '">' + t[1] + '</button>').join('') +
      '</div></div><div id="planner-body"></div>';
    activeBody = view.querySelector('#planner-body');
    view.querySelector('#planner-new-task').addEventListener('click', () => openTaskForm({ date: state.tab === 'daily' ? state.date : d.today() }));
    view.querySelectorAll('[data-ptab]').forEach(b => b.addEventListener('click', () => {
      state.tab = b.dataset.ptab;
      if (state.tab !== 'recovery') SHQ.recovery.clearProposal();
      SHQ.rerender();
    }));
    rerenderBody();
  }

  function rerenderBody() {
    if (!activeBody) return;
    if (state.tab === 'daily') renderDaily(activeBody);
    else if (state.tab === 'weekly') renderWeekly(activeBody);
    else if (state.tab === 'calendar') renderCalendar(activeBody);
    else if (state.tab === 'upcoming') renderUpcoming(activeBody);
    else if (state.tab === 'recovery') SHQ.recovery.render(activeBody);
  }

  function renderDaily(body) {
    const date = state.date;
    const tasks = SHQ.get.tasksOn(date);
    const todayStr = d.today();
    const goal = Math.max(15, Number(SHQ.setting('dailyGoalMinutes')) || 60);
    const act = SHQ.get.activityFor(todayStr);
    const scheduledMin = tasks.filter(t => t.status !== 'completed').reduce((a, t) => a + (t.duration || 0), 0);
    const overdueCount = SHQ.state.tasks.filter(t => t.status !== 'completed' && (t.status === 'missed' || t.date < todayStr)).length;
    const cd = SHQ.countdown(date);

    let html = '<div class="card mb-2"><div class="row-between">' +
      '<div class="row">' +
      '<button class="icon-btn" id="day-prev" aria-label="Previous day">' + SHQ.icon('chevron-left', 18) + '</button>' +
      '<div><div class="bold" style="font-size:1.02rem">' + SHQ.fmtDate(date, 'long') + (isToday(date) ? ' <span class="badge badge-green">Today</span>' : '') + '</div>' +
      '<div class="tiny muted">' + (cd ? (cd.today ? 'Today' : cd.text) : '') + ' · ' + tasks.length + ' task' + (tasks.length === 1 ? '' : 's') + ' · ' + scheduledMin + ' min open</div></div>' +
      '<button class="icon-btn" id="day-next" aria-label="Next day">' + SHQ.icon('chevron-right', 18) + '</button>' +
      '</div>' +
      '<div class="row"><input class="input" type="date" id="day-date" value="' + date + '" aria-label="Pick a date">' +
      '<button class="btn btn-sm" id="day-today">Today</button>' +
      '<button class="btn btn-sm btn-primary" id="day-add">' + SHQ.icon('plus', 14) + 'Add task</button></div>' +
      '</div>' +
      '<div class="divider"></div>' +
      '<div class="grid grid-2" style="gap:14px">' +
      '<div><div class="progress-label"><span>Today\'s study goal (' + SHQ.fmtDate(todayStr, 'short') + ')</span><b>' + act.minutes + ' / ' + goal + ' min</b></div>' + SHQ.progressBar(goal ? act.minutes / goal * 100 : 0) + '</div>' +
      '<div><div class="progress-label"><span>Open load on selected day</span><b>' + scheduledMin + ' min</b></div>' + SHQ.progressBar(goal ? scheduledMin / goal * 100 : 0, scheduledMin > goal ? 'warn' : '') + '</div>' +
      '</div>' +
      '<p class="tiny muted mt-2">Completing a task logs its planned duration as study time. Use the timer for exact timing.</p></div>';

    if (overdueCount) {
      html += '<div class="warn-box mb-2">' + SHQ.icon('alert', 16) + '<div class="grow"><strong>' + overdueCount + ' missed / overdue task' + (overdueCount === 1 ? '' : 's') + '.</strong> Open the Recovery Planner to fit them back into your schedule.</div>' +
        '<button class="btn btn-sm" id="go-recovery">Open Recovery</button></div>';
    }

    html += '<div class="card"><div class="card-head"><h2>' + SHQ.icon('planner', 18) + 'Tasks on ' + SHQ.fmtDate(date, 'medium') + '</h2></div>';
    if (!tasks.length) {
      html += SHQ.emptyState('calendar-plus', 'No tasks on this day', 'Add a study target, revision or practice task for this date.', '<button class="btn btn-primary btn-sm" id="day-empty-add">' + SHQ.icon('plus', 14) + 'Add task</button>');
    } else {
      html += '<div id="daily-list" class="stack-sm">' + tasks.map(taskRowHtml).join('') + '</div>';
    }
    html += '</div>';
    body.innerHTML = html;

    body.querySelector('#day-prev').addEventListener('click', () => { state.date = d.addDays(state.date, -1); rerenderBody(); });
    body.querySelector('#day-next').addEventListener('click', () => { state.date = d.addDays(state.date, 1); rerenderBody(); });
    body.querySelector('#day-date').addEventListener('change', (e) => { if (e.target.value) { state.date = e.target.value; rerenderBody(); } });
    body.querySelector('#day-today').addEventListener('click', () => { state.date = d.today(); rerenderBody(); });
    body.querySelector('#day-add').addEventListener('click', () => openTaskForm({ date: state.date }));
    const emptyAdd = body.querySelector('#day-empty-add');
    if (emptyAdd) emptyAdd.addEventListener('click', () => openTaskForm({ date: state.date }));
    const goRec = body.querySelector('#go-recovery');
    if (goRec) goRec.addEventListener('click', () => { state.tab = 'recovery'; SHQ.rerender(); });
    const list = body.querySelector('#daily-list');
    if (list) bindTaskList(list);
  }

  function renderWeekly(body) {
    const start = mondayOf(state.date);
    const todayStr = d.today();
    let html = '<div class="card mb-2"><div class="cal-head">' +
      '<button class="icon-btn" id="week-prev" aria-label="Previous week">' + SHQ.icon('chevron-left', 18) + '</button>' +
      '<h3>' + SHQ.fmtDate(start, 'short') + ' – ' + SHQ.fmtDate(d.addDays(start, 6), 'short') + ' ' + d.parseDate(start).getFullYear() + '</h3>' +
      '<div class="row"><button class="btn btn-sm" id="week-today">This week</button><button class="icon-btn" id="week-next" aria-label="Next week">' + SHQ.icon('chevron-right', 18) + '</button></div>' +
      '</div>';
    let totalOpen = 0, totalDone = 0;
    for (let i = 0; i < 7; i++) {
      const day = d.addDays(start, i);
      const tasks = SHQ.get.tasksOn(day);
      totalOpen += tasks.filter(t => t.status !== 'completed').length;
      totalDone += tasks.filter(t => t.status === 'completed').length;
    }
    html += '<div class="tiny muted">' + totalOpen + ' open · ' + totalDone + ' completed this week</div></div>';
    html += '<div class="week-col">';
    for (let i = 0; i < 7; i++) {
      const day = d.addDays(start, i);
      const tasks = SHQ.get.tasksOn(day);
      const openMin = tasks.filter(t => t.status !== 'completed').reduce((a, t) => a + (t.duration || 0), 0);
      html += '<div class="day-card' + (day === todayStr ? ' today' : '') + '"><div class="day-head"><div class="row" style="gap:7px">' +
        '<strong class="small">' + SHQ.fmtDate(day, 'weekday') + '</strong><span class="muted small num">' + SHQ.fmtDate(day, 'short') + '</span>' +
        (day === todayStr ? '<span class="badge badge-green">Today</span>' : '') +
        '<span class="tiny muted">' + openMin + ' min open</span></div>' +
        '<div class="row" style="gap:2px"><button class="icon-btn sm" data-week-open="' + day + '" title="Open day" aria-label="Open ' + SHQ.fmtDate(day) + '">' + SHQ.icon('calendar', 15) + '</button>' +
        '<button class="icon-btn sm" data-week-add="' + day + '" title="Add task" aria-label="Add task on ' + SHQ.fmtDate(day) + '">' + SHQ.icon('plus', 15) + '</button></div></div>';
      if (!tasks.length) html += '<div class="tiny muted" style="padding:4px 2px">No tasks</div>';
      else html += '<div class="week-tasks" data-week-list="' + day + '">' + tasks.map(taskRowHtml).join('') + '</div>';
      html += '</div>';
    }
    html += '</div>';
    body.innerHTML = html;
    body.querySelector('#week-prev').addEventListener('click', () => { state.date = d.addDays(start, -7); rerenderBody(); });
    body.querySelector('#week-next').addEventListener('click', () => { state.date = d.addDays(start, 7); rerenderBody(); });
    body.querySelector('#week-today').addEventListener('click', () => { state.date = d.today(); rerenderBody(); });
    body.querySelectorAll('[data-week-open]').forEach(b => b.addEventListener('click', () => {
      const day = b.dataset.weekOpen;
      state.date = day; state.tab = 'daily'; SHQ.rerender();
    }));
    body.querySelectorAll('[data-week-add]').forEach(b => b.addEventListener('click', () => openTaskForm({ date: b.dataset.weekAdd })));
    body.querySelectorAll('[data-week-list]').forEach(l => bindTaskList(l));
  }

  function renderCalendar(body) {
    const todayStr = d.today();
    if (!state.month) state.month = monthKey(state.date);
    const first = d.parseDate(state.month + '-01');
    const year = first.getFullYear(), month = first.getMonth();
    const gridStart = mondayOf(d.dateStr(first));
    const todayMonth = monthKey(todayStr);
    let html = '<div class="card"><div class="cal-head">' +
      '<button class="icon-btn" id="cal-prev" aria-label="Previous month">' + SHQ.icon('chevron-left', 18) + '</button>' +
      '<h3>' + SHQ.fmtDate(state.month + '-01', 'month') + '</h3>' +
      '<div class="row"><button class="btn btn-sm" id="cal-today">Today</button><button class="icon-btn" id="cal-next" aria-label="Next month">' + SHQ.icon('chevron-right', 18) + '</button></div>' +
      '</div><div class="cal-grid">';
    ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].forEach(x => { html += '<div class="cal-dow">' + x + '</div>'; });
    for (let i = 0; i < 42; i++) {
      const day = d.addDays(gridStart, i);
      const dt = d.parseDate(day);
      const inMonth = dt.getMonth() === month && dt.getFullYear() === year;
      let tasks = SHQ.get.tasksOn(day);
      if (!inMonth) tasks = [];
      html += '<button type="button" class="cal-cell' + (inMonth ? '' : ' other') + (day === todayStr ? ' today' : '') + '" data-cal-date="' + day + '" aria-label="Open ' + SHQ.fmtDate(day, 'long') + ', ' + tasks.length + ' tasks">' +
        '<span class="cal-num">' + dt.getDate() + '</span>' +
        '<span class="cal-dots">' + tasks.map(t => '<span class="cal-dot" style="background:' + (t.status === 'completed' ? 'var(--border-strong)' : t.status === 'missed' ? 'var(--danger)' : 'var(--accent)') + '"></span>').join('') + '</span>' +
        tasks.slice(0, 2).map(t => '<span class="cal-task' + (t.status === 'completed' ? ' done' : t.status === 'missed' ? ' missed' : '') + '">' + esc(t.title) + '</span>').join('') +
        (tasks.length > 2 ? '<span class="tiny muted">+' + (tasks.length - 2) + ' more</span>' : '') +
        '</button>';
    }
    html += '</div><div class="chart-legend"><span><i style="background:var(--accent)"></i>Open task</span><span><i style="background:var(--danger)"></i>Missed</span><span><i style="background:var(--border-strong)"></i>Completed</span><span class="muted">Select a day to open its task list.</span></div></div>';
    body.innerHTML = html;
    const goMonth = (delta) => {
      const dt = d.parseDate(state.month + '-01');
      dt.setMonth(dt.getMonth() + delta);
      state.month = d.dateStr(dt).slice(0, 7);
      rerenderBody();
    };
    body.querySelector('#cal-prev').addEventListener('click', () => goMonth(-1));
    body.querySelector('#cal-next').addEventListener('click', () => goMonth(1));
    body.querySelector('#cal-today').addEventListener('click', () => { state.date = todayStr; state.month = monthKey(todayStr); rerenderBody(); });
    body.querySelectorAll('[data-cal-date]').forEach(c => c.addEventListener('click', () => {
      state.date = c.dataset.calDate; state.tab = 'daily'; SHQ.rerender();
    }));
  }

  function renderUpcoming(body) {
    const todayStr = d.today();
    const all = SHQ.state.tasks.filter(t => t.status !== 'completed');
    const overdue = all.filter(t => t.status === 'missed' || t.date < todayStr).sort((a, b) => a.date.localeCompare(b.date));
    const upcoming = all.filter(t => !(t.status === 'missed' || t.date < todayStr) && t.date >= todayStr)
      .filter(t => state.typeFilter === 'all' || t.type === state.typeFilter)
      .sort((a, b) => a.date.localeCompare(b.date) || SHQ.get.priorityRank(a.priority) - SHQ.get.priorityRank(b.priority));
    let html = '<div class="toolbar"><label class="check-inline" for="up-type">Filter by type:</label><select class="input" id="up-type" style="width:auto">' +
      SHQ.options([{ value: 'all', label: 'All types' }, { value: 'study', label: 'Study' }, { value: 'practice', label: 'Practice' }, { value: 'revision', label: 'Revision' }, { value: 'custom', label: 'Custom' }], state.typeFilter) + '</select>' +
      '<span class="muted small" style="margin-left:auto">' + upcoming.length + ' upcoming · ' + overdue.length + ' overdue</span></div>';
    if (overdue.length) {
      html += '<div class="card mb-2" style="border-color:var(--danger)"><div class="card-head"><h2 class="danger-text">' + SHQ.icon('alert', 18) + 'Overdue / missed (' + overdue.length + ')</h2><button class="btn btn-sm" id="up-recovery">Recovery Planner</button></div>' +
        '<div id="up-overdue-list" class="stack-sm">' + overdue.map(taskRowHtml).join('') + '</div></div>';
    }
    html += '<div class="card"><div class="card-head"><h2>' + SHQ.icon('calendar', 18) + 'Upcoming targets</h2></div>';
    if (!upcoming.length) {
      html += SHQ.emptyState('calendar-plus', 'No upcoming targets', 'Schedule your next study, practice or revision task.', '<button class="btn btn-primary btn-sm" id="up-add">' + SHQ.icon('plus', 14) + 'Add task</button>');
    } else {
      let lastDate = null;
      html += '<div id="upcoming-list">';
      upcoming.forEach(t => {
        if (t.date !== lastDate) {
          const cd = SHQ.countdown(t.date);
          html += '<div class="section-title" style="margin-top:12px">' + SHQ.fmtDate(t.date, 'long') + ' · ' + (cd ? cd.text : '') + '</div>';
          lastDate = t.date;
        }
        html += taskRowHtml(t);
      });
      html += '</div>';
    }
    html += '</div>';
    body.innerHTML = html;
    body.querySelector('#up-type').addEventListener('change', (e) => { state.typeFilter = e.target.value; rerenderBody(); });
    const rec = body.querySelector('#up-recovery');
    if (rec) rec.addEventListener('click', () => { state.tab = 'recovery'; SHQ.rerender(); });
    const add = body.querySelector('#up-add');
    if (add) add.addEventListener('click', () => openTaskForm({ date: d.today() }));
    const upList = body.querySelector('#upcoming-list');
    if (upList) bindTaskList(upList);
    const odList = body.querySelector('#up-overdue-list');
    if (odList) bindTaskList(odList);
  }

  SHQ.planner = {
    render: render, openTaskForm: openTaskForm, openReschedule: openReschedule, taskRowHtml: taskRowHtml,
    bindTaskList: bindTaskList, toggleTask: toggleTask, state: state
  };
})();
