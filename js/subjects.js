/* STUDY//HQ — subjects: list, create/edit/archive/delete, subject detail */
(function () {
  'use strict';
  const SHQ = window.SHQ;
  const d = SHQ.d, ui = SHQ;
  const COLORS = ['#3f7d5c', '#4f6f9f', '#8a5a9e', '#a06a3b', '#3b7d8a', '#9a5b5b', '#5d7a3a', '#6b6f9c', '#b5802e', '#4a7c6f'];
  const state = { q: '', showArchived: false };

  function subjectsOfActive(includeArchived) {
    const sem = SHQ.get.activeSemester();
    if (!sem) return [];
    return SHQ.get.subjectsOf(sem.id, includeArchived);
  }

  function completionStats(subjectId) {
    const mods = SHQ.get.modulesOf(subjectId);
    const done = mods.filter(m => m.status === 'completed').length;
    const revs = SHQ.state.revisions.filter(r => r.completed && mods.some(m => m.id === r.moduleId)).length;
    return { total: mods.length, done: done, pct: mods.length ? (done / mods.length) * 100 : 0, revPct: mods.length ? (revs / (mods.length * 3)) * 100 : 0, revDone: revs };
  }

  /* ---------- form + save ---------- */
  function subjectFormHtml(semesterId, subj) {
    const s = subj || {};
    const colors = COLORS.slice();
    if (s.color && colors.indexOf(s.color) === -1) colors.push(s.color);
    return '<form id="subject-form" novalidate>' +
      '<div class="form-grid">' +
      '<div class="field span-2"><label for="sf-name">Subject name *</label><input class="input" id="sf-name" name="name" required maxlength="120" value="' + SHQ.esc(s.name || '') + '" placeholder="e.g. Probability &amp; Statistics"></div>' +
      '<div class="field"><label for="sf-code">Subject code</label><input class="input" id="sf-code" name="code" maxlength="30" value="' + SHQ.esc(s.code || '') + '" placeholder="e.g. CUTM1005"></div>' +
      '<div class="field"><label for="sf-color">Colour</label><select class="input" id="sf-color" name="color">' +
      colors.map((c, i) => '<option value="' + c + '"' + ((s.color || COLORS[0]) === c ? ' selected' : '') + '>Colour ' + (i + 1) + '</option>').join('') + '</select></div>' +
      '<div class="field"><label for="sf-modules">Total modules (syllabus)</label><input class="input" id="sf-modules" name="moduleCount" type="number" min="0" max="60" step="1" value="' + (s.moduleCount == null ? 0 : s.moduleCount) + '"><span class="hint">Actual module count for the syllabus.</span></div>' +
      '<div class="field"><label for="sf-target">Preparation target</label><input class="input" id="sf-target" name="prepTarget" type="number" min="0" max="60" step="1" value="' + (s.prepTarget == null ? (s.moduleCount == null ? 0 : s.moduleCount) : s.prepTarget) + '"><span class="hint">How many modules you plan to prepare first. Can be less than the syllabus total.</span></div>' +
      '<div class="field"><label for="sf-examdate">Examination date</label><input class="input" id="sf-examdate" name="examDate" type="date" value="' + SHQ.esc(s.examDate || '') + '"></div>' +
      '<div class="field"><label for="sf-examtime">Examination time (optional)</label><input class="input" id="sf-examtime" name="examTime" type="time" value="' + SHQ.esc(s.examTime || '') + '"></div>' +
      '<div class="field"><label for="sf-venue">Venue (optional)</label><input class="input" id="sf-venue" name="venue" maxlength="120" value="' + SHQ.esc(s.venue || '') + '" placeholder="Room / block"></div>' +
      '<div class="field"><label for="sf-priority">Priority</label><select class="input" id="sf-priority" name="priority">' +
      SHQ.options([{ value: 'high', label: 'High' }, { value: 'medium', label: 'Medium' }, { value: 'low', label: 'Low' }], s.priority || 'medium') + '</select></div>' +
      '<div class="field span-2"><label for="sf-notes">General notes</label><textarea class="input" id="sf-notes" name="notes" maxlength="3000" placeholder="Syllabus notes, exam pattern, references…">' + SHQ.esc(s.notes || '') + '</textarea></div>' +
      '</div>' +
      '<div class="modal-foot"><button type="button" class="btn" data-cancel>Cancel</button><button type="submit" class="btn btn-primary">' + (subj ? 'Save changes' : 'Create subject') + '</button></div>' +
      '</form>';
  }

  function readSubjectForm(form) {
    const get = (n) => { const el = form.elements[n]; return el ? el.value : ''; };
    return {
      semesterId: form.dataset.semesterId,
      name: get('name').trim(),
      code: get('code').trim(),
      color: get('color'),
      moduleCount: parseInt(get('moduleCount'), 10),
      prepTarget: parseInt(get('prepTarget'), 10),
      examDate: get('examDate'),
      examTime: get('examTime'),
      venue: get('venue').trim(),
      priority: get('priority'),
      notes: get('notes').trim()
    };
  }

  async function saveSubject(subjectId, input) {
    if (!input.name) throw new Error('Subject name is required.');
    if (isNaN(input.moduleCount) || input.moduleCount < 0) throw new Error('Module count must be 0 or more.');
    if (isNaN(input.prepTarget) || input.prepTarget < 0) input.prepTarget = 0;
    if (input.prepTarget > input.moduleCount) input.prepTarget = input.moduleCount;
    if (!subjectId) {
      const built = SHQ.buildSubjectRecords(input);
      await SHQ.db.commit({ put: built.puts });
      await SHQ.db.loadAll();
      return built.subject.id;
    }
    const old = SHQ.get.subjectOf(subjectId);
    if (!old) throw new Error('Subject not found.');
    const ops = { put: [], del: [] };
    const updated = Object.assign({}, old, {
      name: input.name, code: input.code, color: input.color, moduleCount: input.moduleCount,
      prepTarget: input.prepTarget, examDate: input.examDate || '', examTime: input.examTime || '',
      venue: input.venue, priority: input.priority, notes: input.notes
    });
    const mods = SHQ.get.modulesOf(subjectId);
    // Add missing modules
    const existingNumbers = new Set(mods.map(m => m.number));
    for (let n = 1; n <= input.moduleCount; n++) {
      if (existingNumbers.has(n)) continue;
      const m = SHQ.buildModule(subjectId, n);
      ops.put.push({ store: 'modules', obj: m });
      SHQ.buildChecklist(m.id).forEach(c => ops.put.push({ store: 'checklistItems', obj: c }));
    }
    // Remove modules above the new count (only if they have no recorded progress)
    const extra = mods.filter(m => m.number > input.moduleCount).sort((a, b) => b.number - a.number);
    for (const m of extra) {
      const hasTasks = SHQ.state.tasks.some(t => t.moduleId === m.id);
      const hasRev = SHQ.state.revisions.some(r => r.moduleId === m.id && (r.completed || r.confidence || r.doubts || r.notes));
      if (m.status === 'completed' || hasTasks || hasRev) {
        throw new Error('Module ' + m.number + ' ("' + m.title + '") has recorded progress. Clear its tasks and revisions before reducing the module count.');
      }
      ops.del.push({ store: 'modules', id: m.id });
      SHQ.state.checklistItems.filter(c => c.moduleId === m.id).forEach(c => ops.del.push({ store: 'checklistItems', id: c.id }));
      SHQ.state.resources.filter(r => r.moduleId === m.id).forEach(r => ops.del.push({ store: 'resources', id: r.id }));
      SHQ.state.sessions.filter(x => x.moduleId === m.id).forEach(x => ops.del.push({ store: 'studySessions', id: x.id }));
    }
    // Exam record sync
    const exam = SHQ.get.examOf(subjectId);
    if (input.examDate) {
      if (exam) ops.put.push({ store: 'exams', obj: Object.assign({}, exam, { date: input.examDate, time: input.examTime || '', venue: input.venue || '' }) });
      else ops.put.push({ store: 'exams', obj: SHQ.buildExam(subjectId, { date: input.examDate, time: input.examTime || '', venue: input.venue || '' }) });
    } else if (exam) {
      ops.del.push({ store: 'exams', id: exam.id });
    }
    ops.put.push({ store: 'subjects', obj: updated });
    await SHQ.db.commit(ops);
    await SHQ.db.loadAll();
    return subjectId;
  }

  function openSubjectForm(semesterId, subjectId, onSaved) {
    const subj = subjectId ? SHQ.get.subjectOf(subjectId) : null;
    SHQ.openModal({
      title: subj ? 'Edit subject' : 'New subject',
      wide: true,
      body: subjectFormHtml(semesterId, subj),
      onOpen(el, close) {
        const form = el.querySelector('#subject-form');
        form.dataset.semesterId = semesterId;
        let busy = false;
        el.querySelector('[data-cancel]').addEventListener('click', close);
        form.addEventListener('submit', async (e) => {
          e.preventDefault();
          if (busy) return;
          const btn = form.querySelector('button[type="submit"]');
          busy = true; btn.disabled = true;
          try {
            const id = await saveSubject(subjectId, readSubjectForm(form));
            close();
            SHQ.toast(subj ? 'Subject updated.' : 'Subject created.', 'success');
            if (onSaved) onSaved(id); else SHQ.rerender();
          } catch (err) {
            SHQ.toast(err && err.message ? err.message : 'Could not save subject.', 'error');
            busy = false; btn.disabled = false;
          }
        });
      }
    });
  }

  /* ---------- list view ---------- */
  async function render(view) {
    const sem = SHQ.get.activeSemester();
    view.innerHTML = '<div class="page-head"><div><h1>Subjects</h1><p class="page-sub">' +
      (sem ? SHQ.esc(sem.name) + ' · Manage subjects, modules and resources.' : 'No active semester yet.') + '</p></div>' +
      '<div class="page-actions">' + (sem ? '<button class="btn btn-primary" id="btn-new-subject">' + SHQ.icon('plus', 16) + 'New subject</button>' : '') + '</div></div><div id="subjects-body"></div>';
    const body = view.querySelector('#subjects-body');
    if (!sem) {
      body.innerHTML = SHQ.emptyState('subjects', 'No active semester', 'Create or activate a semester in Settings & Data first.', '<a class="btn btn-primary" href="#/settings">Open Settings &amp; Data</a>');
      return;
    }
    if (view.querySelector('#btn-new-subject')) {
      view.querySelector('#btn-new-subject').addEventListener('click', () => openSubjectForm(sem.id, null));
    }
    renderList(body, sem);
  }

  function renderList(body, sem) {
    const all = SHQ.get.subjectsOf(sem.id, true);
    const q = state.q.trim().toLowerCase();
    const visible = all.filter(s => (state.showArchived ? true : !s.archived) &&
      (!q || s.name.toLowerCase().includes(q) || (s.code || '').toLowerCase().includes(q)));
    const activeCount = all.filter(s => !s.archived).length;
    const archivedCount = all.filter(s => s.archived).length;
    let html = '<div class="toolbar">' +
      '<div class="search-wrap">' + SHQ.icon('search', 16) + '<input class="input" id="subj-search" type="search" placeholder="Search subjects…" aria-label="Search subjects" value="' + SHQ.esc(state.q) + '"></div>' +
      (archivedCount ? '<label class="check-inline"><input type="checkbox" id="subj-archived"' + (state.showArchived ? ' checked' : '') + '>Show archived (' + archivedCount + ')</label>' : '') +
      '<span class="muted small" style="margin-left:auto">' + activeCount + ' active subject' + (activeCount === 1 ? '' : 's') + '</span>' +
      '</div>';
    if (!all.length) {
      html += SHQ.emptyState('subjects', 'No subjects yet', 'Create your first subject to start organising your semester.',
        '<button class="btn btn-primary" id="btn-empty-new">' + SHQ.icon('plus', 16) + 'Create subject</button>');
    } else if (!visible.length) {
      html += SHQ.emptyState('search', 'No matching subjects', 'Try a different search or show archived subjects.');
    } else {
      html += '<div class="grid grid-3">';
      visible.forEach(s => {
        const st = completionStats(s.id);
        const cd = SHQ.countdown(s.examDate);
        html += '<div class="card subject-card">' +
          '<span class="color-bar" style="background:' + SHQ.esc(SHQ.subjectColor(s)) + '"></span>' +
          '<div class="card-top"><div><h3><a href="#/subject/' + s.id + '" style="color:inherit">' + SHQ.esc(s.name) + '</a></h3>' +
          (s.code ? '<div class="code">' + SHQ.esc(s.code) + '</div>' : '') + '</div>' +
          '<div class="row" style="gap:4px">' + (s.archived ? SHQ.badge('Archived', 'grey') : '') + SHQ.priorityBadge(s.priority) + '</div></div>' +
          '<div class="small muted row" style="gap:10px">' +
          '<span class="tag">' + SHQ.icon('calendar', 13) + (s.examDate ? SHQ.fmtDate(s.examDate) + (cd && !cd.past ? ' · ' + cd.text : cd && cd.past ? ' · ' + cd.text : '') : 'No exam date') + '</span>' +
          '</div>' +
          '<div><div class="progress-label"><span>Modules complete</span><b>' + st.done + ' / ' + st.total + '</b></div>' + SHQ.progressBar(st.pct) + '</div>' +
          '<div><div class="progress-label"><span>Revision complete</span><b>' + Math.round(st.revPct) + '%</b></div>' + SHQ.progressBar(st.revPct) + '</div>' +
          '<div class="subject-stats"><span>Prep target: <b>' + (s.prepTarget || 0) + '</b> of <b>' + st.total + '</b></span>' +
          (st.total ? '<span>Readiness: <b>' + (SHQ.readiness.compute(s.id).score == null ? '—' : SHQ.readiness.compute(s.id).score) + '</b></span>' : '') + '</div>' +
          '<div class="row" style="justify-content:space-between;border-top:1px solid var(--border);padding-top:10px;margin-top:2px">' +
          '<a class="btn btn-sm btn-primary" href="#/subject/' + s.id + '">Open ' + SHQ.icon('arrow-right', 13) + '</a>' +
          '<div class="row" style="gap:2px">' +
          '<button class="icon-btn sm" data-subj-edit="' + s.id + '" aria-label="Edit ' + SHQ.esc(s.name) + '" title="Edit">' + SHQ.icon('edit', 15) + '</button>' +
          '<button class="icon-btn sm" data-subj-archive="' + s.id + '" aria-label="' + (s.archived ? 'Restore' : 'Archive') + ' ' + SHQ.esc(s.name) + '" title="' + (s.archived ? 'Restore' : 'Archive') + '">' + SHQ.icon('archive', 15) + '</button>' +
          '<button class="icon-btn sm danger" data-subj-delete="' + s.id + '" aria-label="Delete ' + SHQ.esc(s.name) + '" title="Delete">' + SHQ.icon('trash', 15) + '</button>' +
          '</div></div></div>';
      });
      html += '</div>';
    }
    body.innerHTML = html;

    const search = body.querySelector('#subj-search');
    if (search) {
      search.addEventListener('input', () => {
        state.q = search.value;
        const pos = search.selectionStart;
        renderList(body, sem);
        const s2 = body.querySelector('#subj-search');
        if (s2) { s2.focus(); try { s2.setSelectionRange(pos, pos); } catch (e) {} }
      });
    }
    const arch = body.querySelector('#subj-archived');
    if (arch) arch.addEventListener('change', () => { state.showArchived = arch.checked; renderList(body, sem); });
    const emptyNew = body.querySelector('#btn-empty-new');
    if (emptyNew) emptyNew.addEventListener('click', () => openSubjectForm(sem.id, null));

    body.querySelectorAll('[data-subj-edit]').forEach(b => b.addEventListener('click', () => openSubjectForm(sem.id, b.dataset.subjEdit)));
    body.querySelectorAll('[data-subj-archive]').forEach(b => b.addEventListener('click', async () => {
      const s = SHQ.get.subjectOf(b.dataset.subjArchive);
      if (!s) return;
      const ok = await SHQ.confirmDialog({
        title: s.archived ? 'Restore subject?' : 'Archive subject?',
        message: s.archived ? 'Restore <strong>' + SHQ.esc(s.name) + '</strong> to the active subject list?' : 'Archive <strong>' + SHQ.esc(s.name) + '</strong>? Its modules, tasks and revision history stay saved.',
        confirmLabel: s.archived ? 'Restore' : 'Archive', danger: false
      });
      if (!ok) return;
      await SHQ.db.put('subjects', Object.assign({}, s, { archived: !s.archived }));
      if (!s.archived && SHQ.setting('examModeSubjectId') === s.id) await SHQ.setSetting('examModeSubjectId', null);
      await SHQ.db.loadAll();
      SHQ.toast(s.archived ? 'Subject restored.' : 'Subject archived.', 'success');
      renderList(body, sem);
      SHQ.updateChrome();
    }));
    body.querySelectorAll('[data-subj-delete]').forEach(b => b.addEventListener('click', async () => {
      const s = SHQ.get.subjectOf(b.dataset.subjDelete);
      if (!s) return;
      const mods = SHQ.get.modulesOf(s.id);
      const taskCount = SHQ.state.tasks.filter(t => t.subjectId === s.id).length;
      const ok = await SHQ.confirmDialog({
        title: 'Delete subject?',
        message: 'This permanently deletes <strong>' + SHQ.esc(s.name) + '</strong> and its <strong>' + mods.length + '</strong> module(s), <strong>' + taskCount + '</strong> task(s), revision history, exam and resources. This cannot be undone. Export a backup first if unsure.',
        confirmLabel: 'Delete subject', danger: true
      });
      if (!ok) return;
      await SHQ.deleteSubjectCascade(s.id);
      if (SHQ.setting('examModeSubjectId') === s.id) await SHQ.setSetting('examModeSubjectId', null);
      SHQ.toast('Subject deleted.', 'success');
      SHQ.rerender();
    }));
  }

  /* ---------- subject detail ---------- */
  async function renderDetail(view, subjectId) {
    const s = SHQ.get.subjectOf(subjectId);
    if (!s) {
      view.innerHTML = '<div class="page-head"><div><h1>Subject not found</h1></div></div>' + SHQ.emptyState('subjects', 'Subject not found', 'It may have been deleted.', '<a class="btn btn-primary" href="#/subjects">Back to subjects</a>');
      return;
    }
    const sem = SHQ.state.semesters.find(x => x.id === s.semesterId);
    const mods = SHQ.get.modulesOf(s.id);
    const st = completionStats(s.id);
    const cd = SHQ.countdown(s.examDate);
    const readiness = SHQ.readiness.compute(s.id);
    const openTasks = SHQ.state.tasks.filter(t => t.subjectId === s.id && t.status !== 'completed').sort((a, b) => a.date.localeCompare(b.date) || SHQ.get.priorityRank(a.priority) - SHQ.get.priorityRank(b.priority));
    const resources = SHQ.get.resourcesOf(s.id, null);

    let html = '<a class="back-link" href="#/subjects">' + SHQ.icon('chevron-left', 15) + 'All subjects</a>' +
      '<div class="page-head"><div>' +
      '<div class="row" style="gap:8px"><span class="subj-dot" style="background:' + SHQ.esc(SHQ.subjectColor(s)) + ';width:12px;height:12px"></span><h1>' + SHQ.esc(s.name) + '</h1>' + (s.archived ? SHQ.badge('Archived', 'grey') : '') + SHQ.priorityBadge(s.priority) + '</div>' +
      '<p class="page-sub">' + (s.code ? 'Code ' + SHQ.esc(s.code) + ' · ' : '') + (sem ? SHQ.esc(sem.name) : '') + ' · ' + st.total + ' syllabus module' + (st.total === 1 ? '' : 's') +
      (s.prepTarget < st.total ? ' · Preparation target: ' + s.prepTarget + ' of ' + st.total : '') + '</p></div>' +
      '<div class="page-actions">' +
      '<button class="btn" id="subj-edit">' + SHQ.icon('edit', 15) + 'Edit subject</button>' +
      '<button class="btn btn-primary" id="subj-add-task">' + SHQ.icon('calendar-plus', 15) + 'Schedule task</button>' +
      '</div></div>';

    // stats
    html += '<div class="stat-row mb-2">' +
      '<div class="stat-card"><div class="stat-label">' + SHQ.icon('layers', 14) + 'Modules complete</div><div class="stat-value">' + st.done + ' <span class="muted" style="font-size:.9rem;font-weight:500">/ ' + st.total + '</span></div>' + SHQ.progressBar(st.pct) + '</div>' +
      '<div class="stat-card"><div class="stat-label">' + SHQ.icon('target', 14) + 'Completion</div><div class="stat-value">' + Math.round(st.pct) + '%</div><div class="stat-sub">of syllabus modules</div></div>' +
      '<div class="stat-card"><div class="stat-label">' + SHQ.icon('revision', 14) + 'Revision progress</div><div class="stat-value">' + Math.round(st.revPct) + '%</div><div class="stat-sub">' + st.revDone + ' of ' + (st.total * 3) + ' stages done</div></div>' +
      '<div class="stat-card"><div class="stat-label">' + SHQ.icon('calendar', 14) + 'Examination</div><div class="stat-value">' + (s.examDate ? (cd.past ? '—' : cd.text.replace('in ', '')) : '—') + '</div><div class="stat-sub">' + (s.examDate ? SHQ.fmtDate(s.examDate) + (s.examTime ? ', ' + SHQ.fmtTime(s.examTime) : '') + (s.venue ? ' · ' + SHQ.esc(s.venue) : '') : 'No exam date set') + '</div></div>' +
      '</div>';

    if (s.notes) html += '<div class="card mb-2"><div class="section-title">General notes</div><p class="break" style="white-space:pre-wrap">' + SHQ.esc(s.notes) + '</p></div>';
    if (s.prepTarget < st.total) {
      html += '<div class="info-box neutral mb-2">' + SHQ.icon('info', 16) + '<div>Preparation target is <strong>' + s.prepTarget + '</strong> modules, while the syllabus has <strong>' + st.total + '</strong>. Schedule the remaining module(s) whenever you are ready. The syllabus count stays ' + st.total + '.</div></div>';
    }

    html += '<div class="detail-grid">';
    // left: modules + targets
    html += '<div class="stack">';
    html += '<div class="card"><div class="card-head"><h2>' + SHQ.icon('layers', 18) + 'Modules</h2><span class="muted small">' + st.total + ' total</span></div>';
    if (!mods.length) {
      html += SHQ.emptyState('layers', 'No modules yet', 'Set the module count for this subject to create modules and checklists.', '<button class="btn btn-primary btn-sm" id="subj-set-modules">' + SHQ.icon('plus', 14) + 'Set module count</button>');
    } else {
      html += '<div class="stack-sm">';
      mods.forEach(m => {
        const chk = SHQ.get.checklistOf(m.id);
        const chkDone = chk.filter(c => c.done).length;
        const revDone = [1, 2, 3].filter(stg => { const r = SHQ.get.revisionOf(m.id, stg); return r && r.completed; }).length;
        const diff = Number(m.difficulty) || 0;
        html += '<a class="card-link" href="#/module/' + m.id + '"><div class="card" style="padding:12px 14px;display:flex;gap:12px;align-items:center;flex-wrap:wrap">' +
          '<div class="grow" style="min-width:180px"><div class="row" style="gap:8px"><span class="row-title">' + m.number + '. ' + SHQ.esc(m.title) + '</span>' +
          (m.status === 'completed' ? SHQ.badge('Completed', 'green', 'check') : SHQ.badge('Pending', 'grey')) + '</div>' +
          '<div class="row-meta"><span>' + SHQ.icon('check', 12) + ' Checklist ' + chkDone + '/' + chk.length + '</span>' +
          '<span>Revision ' + revDone + '/3</span>' +
          '<span>Difficulty ' + diff + '/5</span>' +
          '<span>' + (m.confidence ? 'Confidence ' + m.confidence + '/5' : 'Confidence —') + '</span></div></div>' +
          '<div style="width:96px;max-width:100%">' + SHQ.progressBar(chk.length ? chkDone / chk.length * 100 : 0) + '</div>' +
          '<span class="muted">' + SHQ.icon('chevron-right', 16) + '</span></div></a>';
      });
      html += '</div>';
    }
    html += '</div>';

    // upcoming targets
    html += '<div class="card"><div class="card-head"><h2>' + SHQ.icon('calendar', 18) + 'Upcoming study targets</h2><span class="muted small">' + openTasks.length + ' open</span></div>';
    if (!openTasks.length) {
      html += '<div class="search-empty">No open study targets for this subject.</div>';
    } else {
      html += '<div class="stack-sm">';
      openTasks.slice(0, 8).forEach(t => {
        const c = SHQ.countdown(t.date);
        html += '<div class="list-row"><div class="row-main"><div class="row-title">' + SHQ.esc(t.title) + '</div>' +
          '<div class="row-meta"><span>' + SHQ.fmtDate(t.date) + (c ? ' · ' + c.text : '') + '</span><span>' + (t.duration || 0) + ' min</span>' + SHQ.priorityBadge(t.priority) + ' ' + SHQ.statusBadge(t.status) + '</div></div></div>';
      });
      html += '</div>';
    }
    html += '</div>';
    html += '</div>';

    // right column: readiness, resources, revision
    html += '<div class="stack">';
    html += '<div class="card"><div class="card-head"><h2>' + SHQ.icon('target', 18) + 'Readiness score</h2></div>' + SHQ.readiness.breakdownHtml(readiness) + '</div>';

    html += '<div class="card"><div class="card-head"><h2>' + SHQ.icon('link', 18) + 'Subject resources</h2></div>';
    if (!resources.length) html += '<div class="search-empty">No resources saved yet.</div>';
    else {
      html += '<div class="stack-sm">';
      resources.forEach(r => {
        html += '<div class="link-item">' + SHQ.icon('link', 15) + '<a href="' + SHQ.esc(r.url) + '" target="_blank" rel="noopener noreferrer">' + SHQ.esc(r.title || r.url) + '</a>' +
          '<button class="icon-btn sm danger" data-del-res="' + r.id + '" aria-label="Delete resource ' + SHQ.esc(r.title || r.url) + '" title="Remove">' + SHQ.icon('trash', 14) + '</button></div>';
      });
      html += '</div>';
    }
    html += '<form class="inline-form mt-2" id="res-form"><div class="field"><label for="res-title">Title</label><input class="input" id="res-title" name="title" placeholder="e.g. Lecture notes" maxlength="120"></div>' +
      '<div class="field"><label for="res-url">URL</label><input class="input" id="res-url" name="url" type="url" placeholder="https://…" required></div>' +
      '<button class="btn btn-sm" type="submit">' + SHQ.icon('plus', 14) + 'Add</button></form></div>';

    html += '<div class="card"><div class="card-head"><h2>' + SHQ.icon('revision', 18) + 'Revision progress</h2></div>' +
      SHQ.revision.subjectSummaryHtml(s.id) + '</div>';
    html += '</div></div>';

    view.innerHTML = html;

    view.querySelector('#subj-edit').addEventListener('click', () => openSubjectForm(s.semesterId, s.id));
    view.querySelector('#subj-add-task').addEventListener('click', () => SHQ.planner.openTaskForm({ subjectId: s.id, date: d.today() }));
    const setMods = view.querySelector('#subj-set-modules');
    if (setMods) setMods.addEventListener('click', () => openSubjectForm(s.semesterId, s.id));
    view.querySelectorAll('[data-del-res]').forEach(b => b.addEventListener('click', async () => {
      const r = SHQ.state.resources.find(x => x.id === b.dataset.delRes);
      if (!r) return;
      const ok = await SHQ.confirmDialog({ title: 'Remove resource?', message: 'Remove <strong>' + SHQ.esc(r.title || r.url) + '</strong> from this subject?', confirmLabel: 'Remove', danger: true });
      if (!ok) return;
      await SHQ.db.del('resources', r.id);
      await SHQ.db.loadAll();
      SHQ.rerender();
    }));
    const resForm = view.querySelector('#res-form');
    resForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const title = resForm.elements.title.value.trim();
      const url = resForm.elements.url.value.trim();
      if (!url) return;
      const ok = await addResource({ subjectId: s.id, moduleId: null, title: title || url, url: url, type: 'link' });
      if (ok) { SHQ.toast('Resource added.', 'success'); SHQ.rerender(); }
    });
  }

  function normalizeUrl(u) {
    let url = String(u || '').trim();
    if (!url) return '';
    if (!/^https?:\/\//i.test(url)) url = 'https://' + url;
    try {
      const parsed = new URL(url);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return '';
      return parsed.href;
    } catch (e) { return ''; }
  }
  async function addResource(input) {
    const url = normalizeUrl(input.url);
    if (!url) { SHQ.toast('Enter a valid web link (starting with http:// or https://).', 'error'); return false; }
    const rec = {
      id: SHQ.uid('res'), subjectId: input.subjectId, moduleId: input.moduleId || null,
      title: (input.title || url).slice(0, 160), url: url, type: input.type || 'link', createdAt: SHQ.nowISO()
    };
    try {
      await SHQ.db.commit({ put: [{ store: 'resources', obj: rec }] });
      await SHQ.db.loadAll();
      return true;
    } catch (err) {
      SHQ.toast('Could not save resource.', 'error');
      return false;
    }
  }

  SHQ.subjects = {
    render: render, renderDetail: renderDetail, openSubjectForm: openSubjectForm, saveSubject: saveSubject,
    addResource: addResource, normalizeUrl: normalizeUrl, completionStats: completionStats, COLORS: COLORS
  };
})();
