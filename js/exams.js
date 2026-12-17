/* STUDY//HQ — Exam Centre, examination preparation dashboard and Exam Mode */
(function () {
  'use strict';
  const SHQ = window.SHQ;
  const d = SHQ.d;
  const STATUS_LABELS = { 'not-started': ['Not started', 'grey'], 'in-progress': ['In progress', 'blue'], 'on-track': ['On track', 'green'], 'completed': ['Completed', 'green'] };
  const STATUS_VALUES = [{ value: 'not-started', label: 'Not started' }, { value: 'in-progress', label: 'In progress' }, { value: 'on-track', label: 'On track' }, { value: 'completed', label: 'Completed' }];

  function statusBadge(st) {
    const x = STATUS_LABELS[st] || STATUS_LABELS['not-started'];
    return SHQ.badge(x[0], x[1]);
  }
  function examList(sem, includeArchived) {
    return SHQ.get.subjectsOf(sem.id, includeArchived)
      .filter(s => includeArchived || !s.archived)
      .map(s => ({ subject: s, exam: SHQ.get.examOf(s.id), readiness: SHQ.readiness.compute(s.id) }))
      .filter(x => x.subject.examDate);
  }
  function sortedExams(sem) {
    return examList(sem).sort((a, b) => a.subject.examDate.localeCompare(b.subject.examDate));
  }
  function nextExam(sem) {
    const todayStr = d.today();
    const list = sortedExams(sem);
    return list.find(x => x.subject.examDate >= todayStr) || list.find(x => x.subject.examDate >= todayStr) || null;
  }
  function weakModules(subjectId) {
    const mods = SHQ.get.modulesOf(subjectId);
    return mods.filter(m => m.status !== 'completed' || (m.confidence && Number(m.confidence) <= 2))
      .sort((a, b) => {
        const pa = a.status === 'completed' ? 1 : 0, pb = b.status === 'completed' ? 1 : 0;
        if (pa !== pb) return pa - pb;
        const ca = Number(a.confidence) || 3, cb = Number(b.confidence) || 3;
        if (ca !== cb) return ca - cb;
        return (Number(b.difficulty) || 3) - (Number(a.difficulty) || 3);
      });
  }

  async function activateExamMode(subjectId) {
    await SHQ.setSetting('examModeSubjectId', subjectId);
    SHQ.toast('Exam Mode activated. Unrelated dashboard sections are hidden; your schedule is unchanged.', 'success');
    if (location.hash === '#/dashboard' || location.hash === '' || location.hash === '#/') SHQ.rerender();
    else location.hash = '#/dashboard';
  }
  async function exitExamMode() {
    await SHQ.setSetting('examModeSubjectId', null);
    SHQ.toast('Exam Mode closed. Normal dashboard restored.', 'success');
    SHQ.rerender();
  }

  /* ---------- exam edit ---------- */
  function openExamEdit(subjectId, onSaved) {
    const s = SHQ.get.subjectOf(subjectId);
    if (!s) return;
    const exam = SHQ.get.examOf(subjectId) || {};
    const body = '<form id="exam-form"><p class="modal-text mb-2"><strong>' + SHQ.esc(s.name) + '</strong>' + (s.code ? ' · ' + SHQ.esc(s.code) : '') + '</p>' +
      '<div class="form-grid">' +
      '<div class="field"><label for="ex-date">Examination date</label><input class="input" id="ex-date" name="date" type="date" value="' + SHQ.esc(exam.date || s.examDate || '') + '"></div>' +
      '<div class="field"><label for="ex-time">Time (optional)</label><input class="input" id="ex-time" name="time" type="time" value="' + SHQ.esc(exam.time || s.examTime || '') + '"></div>' +
      '<div class="field"><label for="ex-venue">Venue (optional)</label><input class="input" id="ex-venue" name="venue" maxlength="120" value="' + SHQ.esc(exam.venue || s.venue || '') + '" placeholder="Room / block"></div>' +
      '<div class="field"><label for="ex-status">Preparation status</label><select class="input" id="ex-status" name="status">' + SHQ.options(STATUS_VALUES, exam.status || 'not-started') + '</select></div>' +
      '<div class="field span-2"><label for="ex-syllabus">Syllabus coverage</label><textarea class="input" id="ex-syllabus" name="syllabus" placeholder="Chapters, units and topics included in this exam…">' + SHQ.esc(exam.syllabus || '') + '</textarea></div>' +
      '<div class="field span-2"><label for="ex-iq">Important questions for this exam</label><textarea class="input" id="ex-iq" name="importantQuestions" placeholder="One question per line…">' + SHQ.esc(exam.importantQuestions || '') + '</textarea></div>' +
      '</div><div class="modal-foot"><button type="button" class="btn" data-cancel>Cancel</button><button type="submit" class="btn btn-primary">Save exam</button></div></form>';
    SHQ.openModal({
      title: exam.id ? 'Edit examination' : 'Add examination', wide: true, body: body,
      onOpen(el, close) {
        const form = el.querySelector('#exam-form');
        el.querySelector('[data-cancel]').addEventListener('click', close);
        let busy = false;
        form.addEventListener('submit', async (e) => {
          e.preventDefault();
          if (busy) return;
          const data = {
            date: form.elements.date.value,
            time: form.elements.time.value,
            venue: form.elements.venue.value.trim(),
            status: form.elements.status.value,
            syllabus: form.elements.syllabus.value.trim(),
            importantQuestions: form.elements.importantQuestions.value.trim()
          };
          const btn = form.querySelector('button[type="submit"]');
          busy = true; btn.disabled = true;
          try {
            const ops = { put: [], del: [] };
            ops.put.push({ store: 'subjects', obj: Object.assign({}, s, { examDate: data.date, examTime: data.time, venue: data.venue }) });
            if (data.date) {
              if (exam.id) ops.put.push({ store: 'exams', obj: Object.assign({}, exam, data) });
              else ops.put.push({ store: 'exams', obj: SHQ.buildExam(subjectId, data) });
            } else if (exam.id) {
              ops.del.push({ store: 'exams', id: exam.id });
            }
            await SHQ.db.commit(ops);
            await SHQ.db.loadAll();
            close();
            SHQ.toast('Examination saved.', 'success');
            if (onSaved) onSaved(); else SHQ.rerender();
          } catch (err) {
            SHQ.toast('Could not save exam: ' + (err && err.message ? err.message : 'error'), 'error');
            busy = false; btn.disabled = false;
          }
        });
      }
    });
  }

  /* ---------- preparation dashboard modal ---------- */
  function openPrep(subjectId) {
    const s = SHQ.get.subjectOf(subjectId);
    if (!s) return;
    const exam = SHQ.get.examOf(subjectId);
    if (!exam) { SHQ.toast('Add an examination date for this subject first.', 'error'); openExamEdit(subjectId); return; }
    const mods = SHQ.get.modulesOf(subjectId);
    const done = mods.filter(m => m.status === 'completed').length;
    const cd = SHQ.countdown(exam.date || s.examDate);
    const readiness = SHQ.readiness.compute(subjectId);
    const weak = weakModules(subjectId);
    const checklist = (exam.finalChecklist || []).slice().sort((a, b) => a.order - b.order);
    const isMode = SHQ.setting('examModeSubjectId') === subjectId;

    let html = '<div class="row-between mb-2"><div><div class="bold">' + SHQ.esc(s.name) + '</div><div class="tiny muted">' + SHQ.esc(s.code || '') + ' · ' + SHQ.fmtDate(exam.date || s.examDate, 'long') + (exam.time ? ' · ' + SHQ.fmtTime(exam.time) : '') + (exam.venue ? ' · ' + SHQ.esc(exam.venue) : '') + '</div></div>' +
      '<div class="right"><div class="score-mid num">' + (cd ? (cd.past ? Math.abs(cd.days) + 'd ago' : cd.today ? 'Today' : cd.days + ' days') : '—') + '</div><div class="tiny muted">' + (cd && !cd.past ? cd.text : '') + '</div></div></div>';

    html += '<div class="stat-row mb-2">' +
      '<div class="stat-card"><div class="stat-label">Modules complete</div><div class="stat-value">' + done + ' <span class="muted" style="font-size:.85rem;font-weight:500">/ ' + mods.length + '</span></div></div>' +
      '<div class="stat-card"><div class="stat-label">Pending modules</div><div class="stat-value">' + (mods.length - done) + '</div></div>' +
      '<div class="stat-card"><div class="stat-label">Readiness</div><div class="stat-value">' + (readiness.score == null ? '—' : readiness.score) + '<span class="muted" style="font-size:.85rem;font-weight:500"> / 100</span></div></div>' +
      '<div class="stat-card"><div class="stat-label">Preparation status</div><div class="stat-value" style="font-size:1.1rem;margin-top:8px">' + statusBadge(exam.status) + '</div></div>' +
      '</div>';

    html += '<div class="detail-grid"><div class="stack">';
    html += '<div class="card"><div class="card-head"><h2>' + SHQ.icon('target', 17) + 'Readiness breakdown</h2></div>' + SHQ.readiness.breakdownHtml(readiness) + '</div>';

    html += '<div class="card"><div class="card-head"><h2>' + SHQ.icon('alert', 17) + 'Weak &amp; pending modules</h2><span class="muted small">' + weak.length + '</span></div>';
    if (!weak.length) html += '<div class="search-empty">' + (mods.length ? 'All modules are complete with good confidence.' : 'No modules configured for this subject yet.') + '</div>';
    else {
      html += '<div class="stack-sm">';
      weak.forEach(m => {
        html += '<a class="card-link" href="#/module/' + m.id + '"><div class="row-between" style="padding:6px 2px">' +
          '<div class="grow"><div class="row-title">' + m.number + '. ' + SHQ.esc(m.title) + '</div>' +
          '<div class="row-meta">' + (m.status === 'completed' ? SHQ.badge('Complete', 'green') : SHQ.badge('Pending', 'grey')) +
          '<span>Difficulty ' + (m.difficulty || 3) + '/5</span>' +
          (m.confidence ? '<span>Confidence ' + m.confidence + '/5</span>' : '<span>Not rated</span>') + '</div></div>' +
          SHQ.icon('chevron-right', 16) + '</div></a>';
      });
      html += '</div>';
    }
    html += '</div>';

    html += '<div class="card"><div class="card-head"><h2>' + SHQ.icon('clipboard', 17) + 'Final revision checklist</h2></div>';
    html += '<div class="check-list" id="final-list">';
    if (!checklist.length) html += '<div class="search-empty">No checklist items yet.</div>';
    checklist.forEach(c => {
      html += '<div class="check-row' + (c.done ? ' done' : '') + '"><input type="checkbox" id="fc-' + c.id + '" data-fc="' + c.id + '"' + (c.done ? ' checked' : '') + '>' +
        '<label class="check-text" for="fc-' + c.id + '">' + SHQ.esc(c.label) + '</label>' +
        '<button class="icon-btn sm danger" data-fc-del="' + c.id + '" aria-label="Remove checklist item" title="Remove">' + SHQ.icon('x', 14) + '</button></div>';
    });
    html += '</div><form class="checklist-add" id="fc-add"><input class="input" name="label" maxlength="160" placeholder="Add final revision item…" aria-label="New final checklist item"><button class="btn btn-sm" type="submit">' + SHQ.icon('plus', 14) + 'Add</button></form></div>';
    html += '</div>'; // left col

    html += '<div class="stack">';
    html += '<div class="card"><div class="card-head"><h2>' + SHQ.icon('book', 17) + 'Important questions</h2></div>' +
      '<textarea class="input" id="prep-iq" rows="5" placeholder="Important questions for this exam…">' + SHQ.esc(exam.importantQuestions || '') + '</textarea>' +
      '<div class="row mt-1" style="justify-content:flex-end"><button class="btn btn-sm" id="prep-iq-save">Save questions</button></div></div>';

    html += '<div class="card"><div class="card-head"><h2>' + SHQ.icon('book', 17) + 'Syllabus coverage</h2></div>' +
      '<textarea class="input" id="prep-syllabus" rows="4" placeholder="Topics, units and chapters covered…">' + SHQ.esc(exam.syllabus || '') + '</textarea>' +
      '<div class="row mt-1" style="justify-content:flex-end"><button class="btn btn-sm" id="prep-syl-save">Save syllabus</button></div></div>';

    html += '<div class="card"><div class="card-head"><h2>' + SHQ.icon('settings', 17) + 'Exam details</h2></div>' +
      '<div class="kv"><span class="k">Date</span><span class="v">' + SHQ.fmtDate(exam.date || s.examDate, 'long') + '</span></div>' +
      '<div class="kv"><span class="k">Time</span><span class="v">' + (exam.time ? SHQ.fmtTime(exam.time) : 'Not set') + '</span></div>' +
      '<div class="kv"><span class="k">Venue</span><span class="v">' + (exam.venue ? SHQ.esc(exam.venue) : 'Not set') + '</span></div>' +
      '<div class="row mt-2"><button class="btn btn-sm" id="prep-edit">' + SHQ.icon('edit', 14) + 'Edit exam</button>' +
      '<button class="btn btn-sm ' + (isMode ? '' : 'btn-primary') + '" id="prep-mode">' + (isMode ? 'Exit Exam Mode' : 'Activate Exam Mode') + '</button></div></div>';
    html += '</div></div>';

    SHQ.openModal({
      title: 'Exam preparation — ' + s.name, wide: true, body: html,
      onOpen(el) {
        const refresh = async () => { await SHQ.db.loadAll(); SHQ.closeModal(); openPrep(subjectId); SHQ.rerender(); };
        el.querySelectorAll('[data-fc]').forEach(cb => cb.addEventListener('change', async () => {
          const ex = SHQ.get.examOf(subjectId); if (!ex) return;
          const list = (ex.finalChecklist || []).map(c => c.id === cb.dataset.fc ? Object.assign({}, c, { done: cb.checked }) : c);
          await SHQ.db.put('exams', Object.assign({}, ex, { finalChecklist: list }));
          await SHQ.db.loadAll();
          const row = cb.closest('.check-row'); if (row) row.classList.toggle('done', cb.checked);
          SHQ.rerender();
        }));
        el.querySelectorAll('[data-fc-del]').forEach(b => b.addEventListener('click', async () => {
          const ex = SHQ.get.examOf(subjectId); if (!ex) return;
          const ok = await SHQ.confirmDialog({ title: 'Remove checklist item?', message: 'Remove this item from the final revision checklist?', confirmLabel: 'Remove', danger: true });
          if (!ok) return;
          const list = (ex.finalChecklist || []).filter(c => c.id !== b.dataset.fcDel);
          await SHQ.db.put('exams', Object.assign({}, ex, { finalChecklist: list }));
          await SHQ.db.loadAll();
          SHQ.closeModal(); openPrep(subjectId); SHQ.rerender();
        }));
        const addForm = el.querySelector('#fc-add');
        addForm.addEventListener('submit', async (e) => {
          e.preventDefault();
          const label = addForm.elements.label.value.trim();
          if (!label) { SHQ.toast('Enter a checklist item.', 'error'); return; }
          const ex = SHQ.get.examOf(subjectId); if (!ex) return;
          const list = (ex.finalChecklist || []).slice();
          const order = list.length ? Math.max.apply(null, list.map(c => c.order || 0)) + 1 : 0;
          list.push({ id: SHQ.uid('fc'), label: label, done: false, order: order });
          await SHQ.db.put('exams', Object.assign({}, ex, { finalChecklist: list }));
          await SHQ.db.loadAll();
          SHQ.closeModal(); openPrep(subjectId); SHQ.rerender();
        });
        el.querySelector('#prep-iq-save').addEventListener('click', async () => {
          const ex = SHQ.get.examOf(subjectId); if (!ex) return;
          await SHQ.db.put('exams', Object.assign({}, ex, { importantQuestions: el.querySelector('#prep-iq').value.trim() }));
          await SHQ.db.loadAll();
          SHQ.toast('Important questions saved.', 'success');
          SHQ.rerender();
        });
        el.querySelector('#prep-syl-save').addEventListener('click', async () => {
          const ex = SHQ.get.examOf(subjectId); if (!ex) return;
          await SHQ.db.put('exams', Object.assign({}, ex, { syllabus: el.querySelector('#prep-syllabus').value.trim() }));
          await SHQ.db.loadAll();
          SHQ.toast('Syllabus coverage saved.', 'success');
          SHQ.rerender();
        });
        el.querySelector('#prep-edit').addEventListener('click', () => { SHQ.closeModal(); openExamEdit(subjectId, () => { openPrep(subjectId); SHQ.rerender(); }); });
        el.querySelector('#prep-mode').addEventListener('click', async () => {
          if (SHQ.setting('examModeSubjectId') === subjectId) { SHQ.closeModal(); await exitExamMode(); }
          else { SHQ.closeModal(); await activateExamMode(subjectId); }
        });
      }
    });
  }

  /* ---------- Exam Centre view ---------- */
  async function render(view) {
    const sem = SHQ.get.activeSemester();
    if (!sem) {
      view.innerHTML = '<div class="page-head"><div><h1>Exam Centre</h1></div></div>' +
        SHQ.emptyState('exams', 'No active semester', 'Create or activate a semester in Settings & Data first.', '<a class="btn btn-primary" href="#/settings">Open Settings &amp; Data</a>');
      return;
    }
    const all = sortedExams(sem);
    const upcoming = all.filter(x => x.subject.examDate >= d.today());
    const past = all.filter(x => x.subject.examDate < d.today());
    const next = upcoming[0] || null;
    const modeId = SHQ.setting('examModeSubjectId');
    const modeSubj = modeId ? SHQ.get.subjectOf(modeId) : null;
    const subjectsNoExam = SHQ.get.subjectsOf(sem.id, false).filter(s => !s.examDate);

    let html = '<div class="page-head"><div><h1>Exam Centre</h1><p class="page-sub">' + SHQ.esc(sem.name) + ' · Countdowns, preparation dashboards and Exam Mode.</p></div>' +
      '<div class="page-actions"><button class="btn btn-primary" id="exam-add">' + SHQ.icon('plus', 16) + 'Add exam</button></div></div>';

    if (modeSubj) {
      html += '<div class="warn-box mb-2">' + SHQ.icon('alert', 16) + '<div class="grow"><strong>Exam Mode is active for ' + SHQ.esc(modeSubj.name) + '.</strong> The dashboard shows only this subject\'s exam information. Your normal study schedule is not changed.</div>' +
        '<button class="btn btn-sm" id="exam-exit-mode">Exit Exam Mode</button></div>';
    }

    if (next) {
      const cd = SHQ.countdown(next.subject.examDate);
      const r = next.readiness;
      html += '<div class="hero exam-hero mb-2"><div>' +
        '<div class="tiny muted bold" style="text-transform:uppercase;letter-spacing:.08em">Next examination</div>' +
        '<h1 class="mt-1">' + SHQ.esc(next.subject.name) + '</h1>' +
        '<div class="hero-sub">' + (next.subject.code ? SHQ.esc(next.subject.code) + ' · ' : '') + SHQ.fmtDate(next.subject.examDate, 'long') + (next.subject.examTime ? ' · ' + SHQ.fmtTime(next.subject.examTime) : '') + (next.subject.venue ? ' · ' + SHQ.esc(next.subject.venue) : '') + '</div>' +
        '</div><div class="hero-side">' +
        '<div class="hero-stat"><div class="lbl">' + SHQ.icon('clock', 13) + 'Countdown</div><div class="val">' + (cd.today ? 'Today' : cd.days + ' day' + (cd.days === 1 ? '' : 's')) + '</div></div>' +
        '<div class="hero-stat"><div class="lbl">' + SHQ.icon('target', 13) + 'Readiness</div><div class="val">' + (r.score == null ? '—' : r.score + '%') + '</div></div>' +
        '<div class="row">' + (modeId === next.subject.id
          ? '<button class="btn" id="exam-hero-exit">Exit Exam Mode</button>'
          : '<button class="btn btn-primary" id="exam-hero-mode">' + SHQ.icon('sparkles', 15) + 'Activate Exam Mode</button>') +
        '<button class="btn" id="exam-hero-open">Open preparation</button></div>' +
        '</div></div>';
    } else {
      html += '<div class="card mb-2">' + SHQ.emptyState('exams', 'No upcoming examinations', all.length ? 'All scheduled exams are in the past.' : 'Add subjects with exam dates, or add an examination with the button above.') + '</div>';
    }

    html += '<div class="card mb-2"><div class="card-head"><h2>' + SHQ.icon('calendar', 18) + 'Examination schedule</h2><span class="muted small">' + upcoming.length + ' upcoming' + (past.length ? ' · ' + past.length + ' past' : '') + '</span></div>';
    if (!all.length) {
      html += '<div class="search-empty">No examinations scheduled yet. <button class="btn btn-sm" id="exam-add-empty">Add examination</button></div>';
    } else {
      html += '<div class="stack-sm">';
      all.forEach(x => {
        const s = x.subject, cd = SHQ.countdown(s.examDate);
        const dt = d.parseDate(s.examDate);
        const r = x.readiness;
        const active = modeId === s.id;
        html += '<div class="card" style="padding:12px 14px;' + (active ? 'border-color:var(--accent)' : '') + ';' + (cd.past ? 'opacity:.72' : '') + '">' +
          '<div class="row" style="align-items:center;gap:14px">' +
          '<div class="center" style="min-width:52px;flex:none"><div class="big-count" style="font-size:1.5rem">' + dt.getDate() + '</div><div class="tiny muted bold" style="text-transform:uppercase">' + SHQ.fmtDate(s.examDate, 'short').split(' ')[1] + '</div><div class="tiny muted">' + SHQ.fmtDate(s.examDate, 'weekday').slice(0, 3) + '</div></div>' +
          '<div class="grow" style="min-width:170px">' +
          '<div class="row" style="gap:7px"><a href="#/subject/' + s.id + '" class="row-title" style="font-size:.96rem">' + SHQ.esc(s.name) + '</a>' + (s.code ? '<span class="tiny muted">' + SHQ.esc(s.code) + '</span>' : '') + (active ? SHQ.badge('Exam Mode', 'amber') : '') + '</div>' +
          '<div class="row-meta">' +
          '<span class="tag">' + SHQ.icon('clock', 12) + (cd.past ? cd.text : cd.today ? 'Today' : 'in ' + cd.days + ' day' + (cd.days === 1 ? '' : 's')) + '</span>' +
          (s.examTime ? '<span class="tag">' + SHQ.fmtTime(s.examTime) + '</span>' : '') +
          (s.venue ? '<span class="tag">' + SHQ.esc(s.venue) + '</span>' : '') +
          statusBadge(x.exam ? x.exam.status : 'not-started') +
          (cd.urgent && !cd.past ? SHQ.badge('Soon', 'red') : '') +
          '</div></div>' +
          '<div style="width:130px;max-width:100%;flex:none"><div class="progress-label"><span class="tiny">Readiness</span><b>' + (r.score == null ? '—' : r.score + '%') + '</b></div>' + SHQ.progressBar(r.score == null ? 0 : r.score) + '</div>' +
          '<div class="row" style="gap:4px;flex:none">' +
          '<button class="btn btn-sm btn-primary" data-exam-prep="' + s.id + '">Preparation</button>' +
          '<button class="icon-btn sm" data-exam-edit="' + s.id + '" title="Edit exam" aria-label="Edit exam for ' + SHQ.esc(s.name) + '">' + SHQ.icon('edit', 15) + '</button>' +
          '<button class="icon-btn sm" data-exam-mode="' + s.id + '" title="' + (active ? 'Exit Exam Mode' : 'Activate Exam Mode') + '" aria-label="' + (active ? 'Exit Exam Mode' : 'Activate Exam Mode for ' + SHQ.esc(s.name)) + '">' + SHQ.icon(active ? 'x' : 'sparkles', 15) + '</button>' +
          '</div></div></div>';
      });
      html += '</div>';
    }
    html += '</div>';

    if (subjectsNoExam.length) {
      html += '<div class="card"><div class="card-head"><h2>' + SHQ.icon('calendar-plus', 18) + 'Subjects without an exam date</h2></div><div class="stack-sm">';
      subjectsNoExam.forEach(s => {
        html += '<div class="list-row"><div class="row-main"><div class="row-title"><span class="subj-dot" style="background:' + SHQ.esc(SHQ.subjectColor(s)) + '"></span> ' + SHQ.esc(s.name) + '</div></div>' +
          '<button class="btn btn-sm" data-exam-add-sub="' + s.id + '">' + SHQ.icon('plus', 13) + 'Add exam</button></div>';
      });
      html += '</div></div>';
    }
    view.innerHTML = html;

    view.querySelector('#exam-add').addEventListener('click', () => {
      if (!subjectsNoExam.length && SHQ.get.subjectsOf(sem.id, false).length) {
        // Let the user choose any subject to edit its exam
        openExamPicker(sem);
      } else openExamPicker(sem);
    });
    const addEmpty = view.querySelector('#exam-add-empty');
    if (addEmpty) addEmpty.addEventListener('click', () => openExamPicker(sem));
    const exitBtn = view.querySelector('#exam-exit-mode') || view.querySelector('#exam-hero-exit');
    if (exitBtn) exitBtn.addEventListener('click', exitExamMode);
    const heroMode = view.querySelector('#exam-hero-mode');
    if (heroMode) heroMode.addEventListener('click', () => activateExamMode(next.subject.id));
    const heroOpen = view.querySelector('#exam-hero-open');
    if (heroOpen) heroOpen.addEventListener('click', () => openPrep(next.subject.id));
    view.querySelectorAll('[data-exam-prep]').forEach(b => b.addEventListener('click', () => openPrep(b.dataset.examPrep)));
    view.querySelectorAll('[data-exam-edit]').forEach(b => b.addEventListener('click', () => openExamEdit(b.dataset.examEdit)));
    view.querySelectorAll('[data-exam-mode]').forEach(b => b.addEventListener('click', async () => {
      const id = b.dataset.examMode;
      if (SHQ.setting('examModeSubjectId') === id) await exitExamMode();
      else await activateExamMode(id);
    }));
    view.querySelectorAll('[data-exam-add-sub]').forEach(b => b.addEventListener('click', () => openExamEdit(b.dataset.examAddSub)));
  }

  function openExamPicker(sem) {
    const subjects = SHQ.get.subjectsOf(sem.id, false);
    if (!subjects.length) { SHQ.toast('Create a subject first.', 'error'); return; }
    const body = '<div class="stack-sm">' + subjects.map(s =>
      '<button type="button" class="list-row clickable" data-pick-subject="' + s.id + '" style="width:100%;background:none;border-left:0;border-right:0;border-top:0;text-align:left;padding:10px 4px">' +
      '<span class="card" style="display:contents;border:none;padding:0;background:none;box-shadow:none"></span>' +
      '<div class="row-main"><div class="row-title">' + SHQ.esc(s.name) + '</div><div class="row-meta">' + SHQ.esc(s.code || '') + ' · ' + (s.examDate ? 'Exam ' + SHQ.fmtDate(s.examDate) : 'No exam date') + '</div></div>' +
      SHQ.icon('chevron-right', 16) + '</button>').join('') + '</div>';
    SHQ.openModal({
      title: 'Choose a subject', body: body,
      onOpen(el) {
        el.querySelectorAll('[data-pick-subject]').forEach(b => b.addEventListener('click', () => {
          SHQ.closeModal();
          openExamEdit(b.dataset.pickSubject);
        }));
      }
    });
  }

  /* ---------- Exam Mode dashboard ---------- */
  async function renderExamMode(view, subjectId) {
    const s = SHQ.get.subjectOf(subjectId);
    if (!s || s.archived) {
      await SHQ.setSetting('examModeSubjectId', null);
      SHQ.toast('Exam Mode subject is no longer available. Normal dashboard restored.', 'error');
      return false;
    }
    const exam = SHQ.get.examOf(subjectId) || { date: s.examDate, time: s.examTime, venue: s.venue, importantQuestions: '', finalChecklist: [] };
    const mods = SHQ.get.modulesOf(subjectId);
    const done = mods.filter(m => m.status === 'completed').length;
    const pending = mods.length - done;
    const cd = SHQ.countdown(exam.date || s.examDate);
    const readiness = SHQ.readiness.compute(subjectId);
    const weak = weakModules(subjectId);
    const checklist = (exam.finalChecklist || []).slice().sort((a, b) => a.order - b.order);
    const ids = new Set(mods.map(m => m.id));
    const revDone = SHQ.state.revisions.filter(r => ids.has(r.moduleId) && r.completed).length;
    const revTotal = mods.length * 3;
    const moduleQuestions = mods.filter(m => (m.importantQuestions || '').trim());
    const studySessions = SHQ.state.sessions.filter(x => x.subjectId === subjectId);
    const studyMin = studySessions.reduce((a, x) => a + (x.minutes || 0), 0);

    let html = '<div class="hero exam-hero mb-2"><div>' +
      '<div class="row" style="gap:7px">' + SHQ.badge('Exam Mode', 'amber', 'sparkles') + '<span class="tiny muted bold" style="text-transform:uppercase;letter-spacing:.07em">Focused view · schedule untouched</span></div>' +
      '<h1 class="mt-1">' + SHQ.esc(s.name) + '</h1>' +
      '<div class="hero-sub">' + (s.code ? SHQ.esc(s.code) + ' · ' : '') + (exam.date || s.examDate ? SHQ.fmtDate(exam.date || s.examDate, 'long') : 'No exam date') + (exam.time || s.examTime ? ' · ' + SHQ.fmtTime(exam.time || s.examTime) : '') + (exam.venue || s.venue ? ' · ' + SHQ.esc(exam.venue || s.venue) : '') + '</div>' +
      '</div><div class="hero-side">' +
      '<div class="hero-stat"><div class="lbl">' + SHQ.icon('clock', 13) + 'Countdown</div><div class="val">' + (cd ? (cd.past ? 'Exam day passed' : cd.today ? 'Today' : cd.days + ' day' + (cd.days === 1 ? '' : 's')) : '—') + '</div></div>' +
      '<div class="hero-stat"><div class="lbl">' + SHQ.icon('target', 13) + 'Readiness</div><div class="val">' + (readiness.score == null ? '—' : readiness.score + '%') + '</div></div>' +
      '<div class="row"><button class="btn" id="em-exit">' + SHQ.icon('x', 15) + 'Exit Exam Mode</button><a class="btn" href="#/exams">Exam Centre</a></div>' +
      '</div></div>';

    html += '<div class="stat-row mb-2">' +
      '<div class="stat-card"><div class="stat-label">' + SHQ.icon('layers', 14) + 'Total modules</div><div class="stat-value">' + mods.length + '</div></div>' +
      '<div class="stat-card"><div class="stat-label">' + SHQ.icon('check', 14) + 'Completed modules</div><div class="stat-value">' + done + '</div>' + SHQ.progressBar(mods.length ? done / mods.length * 100 : 0) + '</div>' +
      '<div class="stat-card"><div class="stat-label">' + SHQ.icon('inbox', 14) + 'Pending modules</div><div class="stat-value">' + pending + '</div></div>' +
      '<div class="stat-card"><div class="stat-label">' + SHQ.icon('revision', 14) + 'Revision status</div><div class="stat-value">' + revDone + ' <span class="muted" style="font-size:.85rem;font-weight:500">/ ' + revTotal + ' stages</span></div>' + SHQ.progressBar(revTotal ? revDone / revTotal * 100 : 0) + '</div>' +
      '</div>';

    html += '<div class="detail-grid"><div class="stack">';
    html += '<div class="card"><div class="card-head"><h2>' + SHQ.icon('alert', 18) + 'Weak &amp; pending modules</h2><span class="muted small">' + weak.length + ' to strengthen</span></div>';
    if (!weak.length) html += '<div class="search-empty">' + (mods.length ? 'No weak modules. All modules are complete with good confidence.' : 'No modules configured yet. Open the subject to set the module count.') + '</div>';
    else {
      html += '<div class="stack-sm">';
      weak.forEach(m => {
        const chk = SHQ.get.checklistOf(m.id);
        const revDoneM = [1, 2, 3].filter(stg => { const r = SHQ.get.revisionOf(m.id, stg); return r && r.completed; }).length;
        html += '<a class="card-link" href="#/module/' + m.id + '"><div class="card" style="padding:10px 12px;display:flex;gap:10px;align-items:center;flex-wrap:wrap">' +
          '<div class="grow" style="min-width:160px"><div class="row-title">' + m.number + '. ' + SHQ.esc(m.title) + '</div>' +
          '<div class="row-meta">' + (m.status === 'completed' ? SHQ.badge('Complete', 'green') : SHQ.badge('Pending', 'grey')) +
          '<span>Checklist ' + chk.filter(c => c.done).length + '/' + chk.length + '</span>' +
          '<span>Revision ' + revDoneM + '/3</span>' +
          '<span>Difficulty ' + (m.difficulty || 3) + '/5</span>' +
          (m.confidence ? '<span>Confidence ' + m.confidence + '/5</span>' : '<span>Not rated</span>') +
          '</div></div>' + SHQ.icon('chevron-right', 16) + '</div></a>';
      });
      html += '</div>';
    }
    html += '</div>';

    html += '<div class="card"><div class="card-head"><h2>' + SHQ.icon('clipboard', 18) + 'Final revision checklist</h2></div>';
    html += '<div class="check-list">';
    if (!checklist.length) html += '<div class="search-empty">No checklist items. Add them from the Exam Centre preparation dashboard.</div>';
    checklist.forEach(c => {
      html += '<div class="check-row' + (c.done ? ' done' : '') + '"><input type="checkbox" id="emfc-' + c.id + '" data-em-fc="' + c.id + '"' + (c.done ? ' checked' : '') + '>' +
        '<label class="check-text" for="emfc-' + c.id + '">' + SHQ.esc(c.label) + '</label></div>';
    });
    html += '</div></div>';

    html += '<div class="card"><div class="card-head"><h2>' + SHQ.icon('book', 18) + 'Important questions</h2></div>';
    const iq = (exam.importantQuestions || '').trim();
    if (!iq && !moduleQuestions.length) html += '<div class="search-empty">No important questions saved yet. Add them from the Exam Centre preparation dashboard or inside each module.</div>';
    if (iq) html += '<div class="small break" style="white-space:pre-wrap">' + SHQ.esc(iq) + '</div>';
    if (moduleQuestions.length) {
      html += '<div class="section-title mt-2">From modules</div><div class="stack-sm">';
      moduleQuestions.forEach(m => {
        html += '<div><div class="small bold">Module ' + m.number + ' — ' + SHQ.esc(m.title) + '</div><div class="small muted break" style="white-space:pre-wrap">' + SHQ.esc(m.importantQuestions) + '</div></div>';
      });
      html += '</div>';
    }
    html += '</div>';
    html += '</div>';

    html += '<div class="stack">';
    html += '<div class="card"><div class="card-head"><h2>' + SHQ.icon('target', 18) + 'Readiness breakdown</h2></div>' + SHQ.readiness.breakdownHtml(readiness) + '</div>';
    html += '<div class="card"><div class="card-head"><h2>' + SHQ.icon('timer', 18) + 'Study time on this subject</h2></div>' +
      '<div class="kv"><span class="k">Recorded study time</span><span class="v">' + studyMin + ' min</span></div>' +
      '<div class="kv"><span class="k">Study sessions</span><span class="v">' + studySessions.length + '</span></div>' +
      '<div class="kv"><span class="k">Exam preparation status</span><span class="v">' + statusBadge(exam.status || 'not-started') + '</span></div>' +
      '<div class="row mt-2"><a class="btn btn-sm" href="#/subject/' + subjectId + '">Open subject</a><a class="btn btn-sm" href="#/revision">Revision Centre</a></div></div>';
    html += '</div></div>';
    view.innerHTML = html;

    view.querySelector('#em-exit').addEventListener('click', exitExamMode);
    view.querySelectorAll('[data-em-fc]').forEach(cb => cb.addEventListener('change', async () => {
      const ex = SHQ.get.examOf(subjectId);
      if (!ex) return;
      const list = (ex.finalChecklist || []).map(c => c.id === cb.dataset.emFc ? Object.assign({}, c, { done: cb.checked }) : c);
      await SHQ.db.put('exams', Object.assign({}, ex, { finalChecklist: list }));
      await SHQ.db.loadAll();
      SHQ.rerender();
    }));
    return true;
  }

  SHQ.exams = {
    render: render, renderExamMode: renderExamMode, openExamEdit: openExamEdit, openPrep: openPrep,
    activateExamMode: activateExamMode, exitExamMode: exitExamMode, nextExam: nextExam,
    sortedExams: sortedExams, weakModules: weakModules, statusBadge: statusBadge, STATUS_VALUES: STATUS_VALUES
  };
})();
