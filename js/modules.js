/* STUDY//HQ — module detail: checklist, learning, confidence, links, revisions */
(function () {
  'use strict';
  const SHQ = window.SHQ;
  const d = SHQ.d;

  async function setModuleComplete(moduleId, completed) {
    const m = SHQ.get.moduleOf(moduleId);
    if (!m) return;
    if ((m.status === 'completed') === completed) return;
    const updated = Object.assign({}, m, {
      status: completed ? 'completed' : 'pending',
      completedAt: completed ? SHQ.nowISO() : null
    });
    const ops = {
      put: [{ store: 'modules', obj: updated }],
      activity: { date: d.today(), deltas: { modulesCompleted: completed ? 1 : -1 } }
    };
    await SHQ.db.commit(ops);
    await SHQ.db.loadAll();
    SHQ.toast(completed ? 'Module marked complete for initial learning.' : 'Module reopened for learning.', 'success');
  }

  async function render(view, moduleId) {
    const m = SHQ.get.moduleOf(moduleId);
    if (!m) {
      view.innerHTML = '<div class="page-head"><div><h1>Module not found</h1></div></div>' + SHQ.emptyState('layers', 'Module not found', 'It may have been deleted.', '<a class="btn btn-primary" href="#/subjects">Back to subjects</a>');
      return;
    }
    const subject = SHQ.get.subjectOf(m.subjectId);
    const checklist = SHQ.get.checklistOf(m.id);
    const doneCount = checklist.filter(c => c.done).length;
    const moduleTasks = SHQ.state.tasks.filter(t => t.moduleId === m.id).sort((a, b) => a.date.localeCompare(b.date));
    const practiceTasks = moduleTasks.filter(t => t.type === 'practice');
    const links = SHQ.state.resources.filter(r => r.moduleId === m.id);
    const driveLinks = links.filter(r => r.type === 'drive');
    const pdfLinks = links.filter(r => r.type === 'pdf');
    const revisions = [1, 2, 3].map(stage => ({ stage: stage, rec: SHQ.get.revisionOf(m.id, stage) }));
    const completed = m.status === 'completed';

    let html = '<a class="back-link" href="#/subject/' + m.subjectId + '">' + SHQ.icon('chevron-left', 15) + SHQ.esc(subject ? subject.name : 'Subject') + '</a>' +
      '<div class="page-head"><div>' +
      '<div class="row" style="gap:8px"><span class="subj-dot" style="background:' + SHQ.esc(SHQ.subjectColor(subject)) + ';width:12px;height:12px"></span><h1>Module ' + m.number + ' · ' + SHQ.esc(m.title) + '</h1>' +
      (completed ? SHQ.badge('Completed', 'green', 'check') : SHQ.badge('Pending', 'grey')) + '</div>' +
      '<p class="page-sub">' + (subject ? SHQ.esc(subject.name) + (subject.code ? ' · ' + SHQ.esc(subject.code) : '') : '') +
      ' · Last studied: ' + (m.lastStudied ? SHQ.fmtDate(m.lastStudied) : 'never') +
      (m.completedAt ? ' · Completed ' + SHQ.fmtDate(d.dateStr(new Date(m.completedAt))) : '') + '</p></div>' +
      '<div class="page-actions">' +
      '<button class="btn" id="mod-timer">' + SHQ.icon('timer', 15) + 'Start study timer</button>' +
      '<button class="btn ' + (completed ? '' : 'btn-primary') + '" id="mod-toggle">' + (completed ? SHQ.icon('refresh', 15) + 'Reopen module' : SHQ.icon('check', 15) + 'Mark module complete') + '</button>' +
      '</div></div>';

    html += '<div class="detail-grid"><div class="stack">';

    // Learning checklist
    html += '<div class="card"><div class="card-head"><h2>' + SHQ.icon('clipboard', 18) + 'Learning checklist</h2><span class="muted small">' + doneCount + ' / ' + checklist.length + ' done</span></div>' +
      SHQ.progressBar(checklist.length ? doneCount / checklist.length * 100 : 0) +
      '<div class="check-list mt-2">';
    if (!checklist.length) html += '<div class="search-empty">No checklist items. Add one below.</div>';
    checklist.forEach(c => {
      html += '<div class="check-row' + (c.done ? ' done' : '') + '">' +
        '<input type="checkbox" id="chk-' + c.id + '" data-chk="' + c.id + '"' + (c.done ? ' checked' : '') + '>' +
        '<label class="check-text" for="chk-' + c.id + '">' + SHQ.esc(c.label) + '</label>' +
        '<button class="icon-btn sm danger" data-chk-del="' + c.id + '" aria-label="Remove checklist item ' + SHQ.esc(c.label) + '" title="Remove item">' + SHQ.icon('x', 14) + '</button></div>';
    });
    html += '</div><form class="checklist-add" id="chk-add-form"><input class="input" name="label" maxlength="160" placeholder="Add a checklist item…" aria-label="New checklist item"><button class="btn btn-sm" type="submit">' + SHQ.icon('plus', 14) + 'Add</button></form>' +
      '<p class="tiny muted mt-2">' + (SHQ.setting('autoCompleteModules')
        ? 'Auto-completion is ON in Settings: when every item is done, the module is marked complete automatically.'
        : 'Checklist items are learning steps. A module is marked complete only when you mark it complete yourself.') + '</p></div>';

    // Module details form
    html += '<div class="card"><div class="card-head"><h2>' + SHQ.icon('book', 18) + 'Module details</h2></div>' +
      '<form id="mod-details-form" class="form-grid">' +
      '<div class="field span-2"><label for="md-title">Module title</label><input class="input" id="md-title" name="title" maxlength="160" value="' + SHQ.esc(m.title) + '"></div>' +
      '<div class="field span-2"><label for="md-desc">Description / syllabus</label><textarea class="input" id="md-desc" name="description" placeholder="Topics covered in this module…">' + SHQ.esc(m.description || '') + '</textarea></div>' +
      '<div class="field"><label for="md-diff">Difficulty (1 easy – 5 hard)</label><select class="input" id="md-diff" name="difficulty">' +
      [1, 2, 3, 4, 5].map(n => '<option value="' + n + '"' + (Number(m.difficulty || 3) === n ? ' selected' : '') + '>' + n + (n === 1 ? ' — Easy' : n === 5 ? ' — Very hard' : '') + '</option>').join('') + '</select></div>' +
      '<div class="field"><label for="md-conf">Confidence (1 low – 5 high)</label><select class="input" id="md-conf" name="confidence">' +
      SHQ.options([{ value: '', label: 'Not rated yet' }, { value: '1', label: '1 — Very low' }, { value: '2', label: '2 — Low' }, { value: '3', label: '3 — Okay' }, { value: '4', label: '4 — Good' }, { value: '5', label: '5 — Strong' }], m.confidence == null ? '' : String(m.confidence)) + '</select></div>' +
      '<div class="field span-2"><label for="md-notes">Personal notes</label><textarea class="input" id="md-notes" name="notes" placeholder="Your own notes, formulae, reminders…">' + SHQ.esc(m.notes || '') + '</textarea></div>' +
      '<div class="field span-2"><label for="md-iq">Important questions</label><textarea class="input" id="md-iq" name="importantQuestions" placeholder="One question per line, or any format you like.">' + SHQ.esc(m.importantQuestions || '') + '</textarea></div>' +
      '<div class="span-2 row" style="justify-content:flex-end"><button class="btn btn-primary" type="submit">' + SHQ.icon('check', 15) + 'Save module details</button></div>' +
      '</form></div>';

    // Tasks for this module
    html += '<div class="card"><div class="card-head"><h2>' + SHQ.icon('planner', 18) + 'Study &amp; practice tasks</h2>' +
      '<div class="row" style="gap:6px"><button class="btn btn-sm" id="mod-add-practice">' + SHQ.icon('plus', 14) + 'Practice task</button>' +
      '<button class="btn btn-sm" id="mod-add-study">' + SHQ.icon('plus', 14) + 'Study task</button></div></div>';
    if (!moduleTasks.length) html += '<div class="search-empty">No tasks for this module yet. Practice tasks count toward the readiness score.</div>';
    else html += '<div id="mod-task-list" class="stack-sm"></div>';
    html += '<p class="tiny muted mt-2">' + (practiceTasks.length ? practiceTasks.filter(t => t.status === 'completed').length + ' of ' + practiceTasks.length + ' practice task(s) complete.' : 'No practice tasks recorded for this module yet.') + '</p></div>';

    // Revision history
    html += '<div class="card"><div class="card-head"><h2>' + SHQ.icon('revision', 18) + 'Revision history</h2></div>';
    const recs = revisions.filter(x => x.rec);
    if (!recs.length) html += '<div class="search-empty">No revisions recorded yet.</div>';
    else {
      html += '<div class="stack-sm">';
      recs.forEach(({ stage, rec }) => {
        const label = SHQ.revision.stageLabel(stage);
        html += '<div class="list-block"><div class="row-between"><div class="row" style="gap:6px"><strong class="small">' + label + '</strong>' +
          (rec.completed ? SHQ.badge('Done ' + (rec.completionDate ? SHQ.fmtDate(rec.completionDate) : ''), 'green') : SHQ.badge('In progress', 'blue')) + '</div>' +
          '<button class="btn btn-sm btn-ghost" data-rev-edit="' + stage + '">' + SHQ.icon('edit', 13) + 'Edit</button></div>' +
          '<div class="row-meta mt-1">' +
          (rec.confidence ? '<span>Confidence ' + rec.confidence + '/5</span>' : '') +
          (rec.nextRevisionDate ? '<span>Next revision: ' + SHQ.fmtDate(rec.nextRevisionDate) + '</span>' : '') +
          '</div>' +
          (rec.doubts ? '<div class="small mt-1"><span class="muted">Doubts:</span> ' + SHQ.esc(rec.doubts) + '</div>' : '') +
          (rec.notes ? '<div class="small mt-1"><span class="muted">Notes:</span> ' + SHQ.esc(rec.notes) + '</div>' : '') +
          '</div>';
      });
      html += '</div>';
    }
    html += '<div class="row mt-2">' + [1, 2, 3].map(stg => {
      const exists = SHQ.get.revisionOf(m.id, stg);
      return '<button class="btn btn-sm" data-rev-edit="' + stg + '">' + (exists ? 'Edit ' : 'Record ') + SHQ.revision.stageShort(stg) + '</button>';
    }).join('') + '</div></div>';

    html += '</div>'; // end left stack

    // right column
    html += '<div class="stack">';
    html += '<div class="card"><div class="card-head"><h2>' + SHQ.icon('target', 18) + 'At a glance</h2></div>' +
      '<div class="kv"><span class="k">Completion</span><span class="v">' + (completed ? SHQ.badge('Complete', 'green', 'check') : SHQ.badge('Pending', 'grey')) + '</span></div>' +
      '<div class="kv"><span class="k">Checklist</span><span class="v">' + doneCount + ' / ' + checklist.length + '</span></div>' +
      '<div class="kv"><span class="k">Difficulty</span><span class="v">' + (Number(m.difficulty) || 3) + ' / 5</span></div>' +
      '<div class="kv"><span class="k">Confidence</span><span class="v">' + (m.confidence ? m.confidence + ' / 5' : 'Not rated') + '</span></div>' +
      '<div class="kv"><span class="k">Last studied</span><span class="v">' + (m.lastStudied ? SHQ.fmtDate(m.lastStudied) : 'Never') + '</span></div>' +
      '<div class="kv"><span class="k">Sessions logged</span><span class="v">' + SHQ.state.sessions.filter(x => x.moduleId === m.id).length + '</span></div>' +
      '<div class="kv"><span class="k">Study time</span><span class="v">' + SHQ.state.sessions.filter(x => x.moduleId === m.id).reduce((a, x) => a + (x.minutes || 0), 0) + ' min</span></div>' +
      '</div>';

    html += '<div class="card"><div class="card-head"><h2>' + SHQ.icon('link', 18) + 'Google Drive links</h2></div>';
    if (!driveLinks.length) html += '<div class="search-empty">No Drive links yet.</div>';
    else driveLinks.forEach(r => { html += linkRowHtml(r); });
    html += linkFormHtml('drive') + '</div>';

    html += '<div class="card"><div class="card-head"><h2>' + SHQ.icon('book', 18) + 'Reference PDFs</h2></div>';
    if (!pdfLinks.length) html += '<div class="search-empty">No PDF links yet.</div>';
    else pdfLinks.forEach(r => { html += linkRowHtml(r); });
    html += linkFormHtml('pdf') + '</div>';

    html += '</div></div>';
    view.innerHTML = html;

    /* ---------- bind ---------- */
    view.querySelector('#mod-timer').addEventListener('click', () => {
      SHQ.startTimer({ moduleId: m.id, subjectId: m.subjectId, title: (subject ? (subject.code || subject.name) + ' · ' : '') + 'Module ' + m.number + ' ' + m.title });
    });
    view.querySelector('#mod-toggle').addEventListener('click', async () => {
      const btn = view.querySelector('#mod-toggle');
      btn.disabled = true;
      try {
        await setModuleComplete(m.id, !completed);
        SHQ.rerender();
      } catch (err) { btn.disabled = false; SHQ.toast('Could not update module.', 'error'); }
    });

    // checklist toggle
    view.querySelectorAll('[data-chk]').forEach(cb => cb.addEventListener('change', async () => {
      const item = SHQ.state.checklistItems.find(c => c.id === cb.dataset.chk);
      if (!item) return;
      const updated = Object.assign({}, item, { done: cb.checked });
      let autoMsg = false;
      const ops = { put: [{ store: 'checklistItems', obj: updated }] };
      if (cb.checked && SHQ.setting('autoCompleteModules') && m.status !== 'completed') {
        const all = SHQ.get.checklistOf(m.id).map(c => c.id === item.id ? updated : c);
        if (all.length && all.every(c => c.done)) {
          ops.put.push({ store: 'modules', obj: Object.assign({}, m, { status: 'completed', completedAt: SHQ.nowISO() }) });
          ops.activity = { date: d.today(), deltas: { modulesCompleted: 1 } };
          autoMsg = true;
        }
      }
      await SHQ.db.commit(ops);
      await SHQ.db.loadAll();
      if (autoMsg) SHQ.toast('All checklist items done — module auto-completed.', 'success');
      SHQ.rerender();
    }));
    view.querySelectorAll('[data-chk-del]').forEach(b => b.addEventListener('click', async () => {
      const item = SHQ.state.checklistItems.find(c => c.id === b.dataset.chkDel);
      if (!item) return;
      const ok = await SHQ.confirmDialog({ title: 'Remove checklist item?', message: 'Remove "<strong>' + SHQ.esc(item.label) + '</strong>" from this module checklist?', confirmLabel: 'Remove', danger: true });
      if (!ok) return;
      await SHQ.db.del('checklistItems', item.id);
      await SHQ.db.loadAll();
      SHQ.rerender();
    }));
    const addChk = view.querySelector('#chk-add-form');
    addChk.addEventListener('submit', async (e) => {
      e.preventDefault();
      const label = addChk.elements.label.value.trim();
      if (!label) { SHQ.toast('Enter a checklist item first.', 'error'); return; }
      const items = SHQ.get.checklistOf(m.id);
      const order = items.length ? Math.max.apply(null, items.map(c => c.order || 0)) + 1 : 0;
      await SHQ.db.put('checklistItems', { id: SHQ.uid('chk'), moduleId: m.id, label: label, done: false, order: order });
      await SHQ.db.loadAll();
      SHQ.rerender();
    });

    // details save
    const detailsForm = view.querySelector('#mod-details-form');
    detailsForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const title = detailsForm.elements.title.value.trim();
      if (!title) { SHQ.toast('Module title cannot be empty.', 'error'); return; }
      const confRaw = detailsForm.elements.confidence.value;
      const updated = Object.assign({}, m, {
        title: title,
        description: detailsForm.elements.description.value.trim(),
        difficulty: parseInt(detailsForm.elements.difficulty.value, 10) || 3,
        confidence: confRaw ? parseInt(confRaw, 10) : null,
        notes: detailsForm.elements.notes.value,
        importantQuestions: detailsForm.elements.importantQuestions.value
      });
      const btn = detailsForm.querySelector('button[type="submit"]');
      btn.disabled = true;
      try {
        await SHQ.db.put('modules', updated);
        await SHQ.db.loadAll();
        SHQ.toast('Module details saved.', 'success');
        SHQ.rerender();
      } catch (err) { btn.disabled = false; SHQ.toast('Could not save module details.', 'error'); }
    });

    // tasks
    const taskList = view.querySelector('#mod-task-list');
    if (taskList) {
      taskList.innerHTML = moduleTasks.map(t => SHQ.planner.taskRowHtml(t)).join('');
      SHQ.planner.bindTaskList(taskList, { onChange: () => SHQ.rerender() });
    }
    view.querySelector('#mod-add-practice').addEventListener('click', () => SHQ.planner.openTaskForm({ subjectId: m.subjectId, moduleId: m.id, type: 'practice', title: 'Practice: Module ' + m.number + ' ' + m.title }));
    view.querySelector('#mod-add-study').addEventListener('click', () => SHQ.planner.openTaskForm({ subjectId: m.subjectId, moduleId: m.id, type: 'study', title: 'Study Module ' + m.number + ' ' + m.title }));

    // revision buttons
    view.querySelectorAll('[data-rev-edit]').forEach(b => b.addEventListener('click', () => {
      SHQ.revision.openForm(m.id, Number(b.dataset.revEdit), () => SHQ.rerender());
    }));

    // resource deletion within module
    view.querySelectorAll('[data-del-res]').forEach(b => b.addEventListener('click', async () => {
      const r = SHQ.state.resources.find(x => x.id === b.dataset.delRes);
      if (!r) return;
      const ok = await SHQ.confirmDialog({ title: 'Remove link?', message: 'Remove <strong>' + SHQ.esc(r.title || r.url) + '</strong>?', confirmLabel: 'Remove', danger: true });
      if (!ok) return;
      await SHQ.db.del('resources', r.id);
      await SHQ.db.loadAll();
      SHQ.rerender();
    }));

    // link add forms
    view.querySelectorAll('[data-link-form]').forEach(form => form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const type = form.dataset.linkForm;
      const url = form.elements.url.value.trim();
      const title = form.elements.label ? form.elements.label.value.trim() : '';
      const ok = await SHQ.subjects.addResource({ subjectId: m.subjectId, moduleId: m.id, title: title || (type === 'drive' ? 'Google Drive link' : 'Reference PDF'), url: url, type: type });
      if (ok) { SHQ.toast((type === 'drive' ? 'Drive link' : 'PDF link') + ' added.', 'success'); SHQ.rerender(); }
    }));
  }

  function linkRowHtml(r) {
    return '<div class="link-item">' + SHQ.icon('link', 15) +
      '<a href="' + SHQ.esc(r.url) + '" target="_blank" rel="noopener noreferrer" title="' + SHQ.esc(r.url) + '">' + SHQ.esc(r.title || r.url) + '</a>' +
      '<button class="icon-btn sm danger" data-del-res="' + r.id + '" aria-label="Remove link ' + SHQ.esc(r.title || r.url) + '" title="Remove">' + SHQ.icon('trash', 14) + '</button></div>';
  }
  function linkFormHtml(type) {
    const label = type === 'drive' ? 'Drive link' : 'PDF link';
    return '<form class="inline-form mt-2" data-link-form="' + type + '">' +
      '<div class="field"><label for="ln-' + type + '">Label</label><input class="input" id="ln-' + type + '" name="label" maxlength="120" placeholder="' + label + ' title"></div>' +
      '<div class="field"><label for="lu-' + type + '">URL</label><input class="input" id="lu-' + type + '" name="url" type="url" required placeholder="https://…"></div>' +
      '<button class="btn btn-sm" type="submit">' + SHQ.icon('plus', 14) + 'Add</button></form>';
  }

  SHQ.modules = { render: render, setModuleComplete: setModuleComplete };
})();
