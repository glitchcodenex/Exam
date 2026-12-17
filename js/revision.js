/* STUDY//HQ — Revision Centre: three revision stages tracked separately from initial learning */
(function () {
  'use strict';
  const SHQ = window.SHQ;
  const d = SHQ.d;
  const STAGES = {
    1: { label: 'Revision 1', short: 'Revision 1', sub: 'Initial revision' },
    2: { label: 'Revision 2', short: 'Revision 2', sub: 'Reinforcement' },
    3: { label: 'Final Revision', short: 'Final revision', sub: 'Pre-exam review' }
  };
  const state = { filter: 'all' };
  function stageLabel(stage) { const s = STAGES[stage] || STAGES[1]; return s.label + ' — ' + s.sub; }
  function stageShort(stage) { const s = STAGES[stage] || STAGES[1]; return s.short; }

  function subjectsWithModules() {
    const sem = SHQ.get.activeSemester();
    if (!sem) return [];
    return SHQ.get.subjectsOf(sem.id, false).map(s => ({ subject: s, modules: SHQ.get.modulesOf(s.id) }));
  }

  function analyse() {
    const todayStr = d.today();
    const items = [];
    subjectsWithModules().forEach(({ subject, modules }) => {
      modules.forEach(m => {
        const stages = { 1: SHQ.get.revisionOf(m.id, 1), 2: SHQ.get.revisionOf(m.id, 2), 3: SHQ.get.revisionOf(m.id, 3) };
        let completedStages = 0, due = false, dueReasons = [], low = false, latestConf = null;
        [1, 2, 3].forEach(stg => {
          const r = stages[stg];
          if (r && r.completed) {
            completedStages++;
            if (r.confidence) latestConf = Number(r.confidence);
            if (r.confidence && Number(r.confidence) <= 2) low = true;
          }
          if (r && r.nextRevisionDate && r.nextRevisionDate <= todayStr) {
            const next = stg < 3 ? stages[stg + 1] : null;
            if (stg === 3 || !next || !next.completed) {
              due = true;
              dueReasons.push(stageShort(stg) + ' follow-up due ' + SHQ.fmtDate(r.nextRevisionDate, 'short'));
            }
          }
        });
        if (m.confidence && Number(m.confidence) <= 2) low = true;
        items.push({
          subject: subject, module: m, stages: stages, completedStages: completedStages,
          neverRevised: completedStages === 0, due: due, dueReasons: dueReasons,
          lowConfidence: low, allDone: completedStages === 3,
          confidence: latestConf != null ? latestConf : (m.confidence || null)
        });
      });
    });
    return items;
  }

  function subjectSummaryHtml(subjectId) {
    const mods = SHQ.get.modulesOf(subjectId);
    if (!mods.length) return '<div class="search-empty">No modules yet.</div>';
    const ids = new Set(mods.map(m => m.id));
    let html = '';
    [1, 2, 3].forEach(stg => {
      const done = SHQ.state.revisions.filter(r => ids.has(r.moduleId) && Number(r.stage) === stg && r.completed).length;
      html += '<div class="mt-1"><div class="progress-label"><span>' + stageLabel(stg) + '</span><b>' + done + ' / ' + mods.length + '</b></div>' + SHQ.progressBar(mods.length ? done / mods.length * 100 : 0) + '</div>';
    });
    html += '<div class="tiny muted mt-2"><a href="#/revision">Open Revision Centre ' + SHQ.icon('arrow-right', 12) + '</a></div>';
    return html;
  }

  /* ---------- revision form ---------- */
  function openForm(moduleId, stage, onSaved, opts) {
    opts = opts || {};
    const m = SHQ.get.moduleOf(moduleId);
    if (!m) return;
    const subject = SHQ.get.subjectOf(m.subjectId);
    const existing = SHQ.get.revisionOf(moduleId, stage);
    const r = existing || {};
    const completedDefault = opts.presetCompleted != null ? opts.presetCompleted : (existing ? !!existing.completed : true);
    const body = '<form id="rev-form"><p class="modal-text mb-2"><strong>' + SHQ.esc(m.title) + '</strong>' + (subject ? ' · ' + SHQ.esc(subject.name) : '') + '</p>' +
      '<div class="form-grid">' +
      '<div class="field"><label for="rv-stage">Revision stage</label><select class="input" id="rv-stage" name="stage"' + (existing ? ' disabled' : '') + '>' +
      [1, 2, 3].map(s => '<option value="' + s + '"' + (Number(stage) === s ? ' selected' : '') + '>' + stageLabel(s) + '</option>').join('') + '</select></div>' +
      '<div class="field"><label for="rv-conf">Confidence after revision</label><select class="input" id="rv-conf" name="confidence">' +
      SHQ.options([{ value: '', label: 'Not rated' }, { value: '1', label: '1 — Very low' }, { value: '2', label: '2 — Low' }, { value: '3', label: '3 — Okay' }, { value: '4', label: '4 — Good' }, { value: '5', label: '5 — Strong' }], r.confidence == null ? '' : String(r.confidence)) + '</select></div>' +
      '<div class="field"><label for="rv-date">Completion date</label><input class="input" id="rv-date" name="completionDate" type="date" value="' + SHQ.esc(r.completionDate || (completedDefault ? d.today() : '')) + '"></div>' +
      '<div class="field"><label for="rv-next">Next revision date</label><input class="input" id="rv-next" name="nextRevisionDate" type="date" value="' + SHQ.esc(r.nextRevisionDate || '') + '"></div>' +
      '<div class="field span-2"><label for="rv-doubts">Important doubts</label><textarea class="input" id="rv-doubts" name="doubts" placeholder="Topics or questions still unclear…">' + SHQ.esc(r.doubts || '') + '</textarea></div>' +
      '<div class="field span-2"><label for="rv-notes">Notes (optional)</label><textarea class="input" id="rv-notes" name="notes" placeholder="What you revised, what to focus on next…">' + SHQ.esc(r.notes || '') + '</textarea></div>' +
      '<div class="span-2"><label class="check-inline"><input type="checkbox" id="rv-done" name="completed"' + (completedDefault ? ' checked' : '') + '>Revision stage completed</label></div>' +
      '</div><div class="modal-foot"><button type="button" class="btn" data-cancel>Cancel</button><button type="submit" class="btn btn-primary">Save revision</button></div></form>';

    SHQ.openModal({
      title: existing ? 'Edit ' + stageShort(stage) : 'Record revision', wide: true, body: body,
      onOpen(el, close) {
        const form = el.querySelector('#rev-form');
        el.querySelector('[data-cancel]').addEventListener('click', close);
        let busy = false;
        form.addEventListener('submit', async (e) => {
          e.preventDefault();
          if (busy) return;
          const chosenStage = existing ? Number(stage) : Number(form.elements.stage.value || stage);
          let rec = existing || SHQ.get.revisionOf(moduleId, chosenStage);
          const wasCompleted = !!(rec && rec.completed);
          const completed = form.elements.completed.checked;
          const conf = form.elements.confidence.value;
          const newRec = Object.assign({ id: rec ? rec.id : SHQ.uid('rev'), moduleId: moduleId, stage: chosenStage }, rec || {}, {
            completed: completed,
            completionDate: completed ? (form.elements.completionDate.value || d.today()) : '',
            confidence: conf ? parseInt(conf, 10) : null,
            nextRevisionDate: form.elements.nextRevisionDate.value || '',
            doubts: form.elements.doubts.value.trim(),
            notes: form.elements.notes.value.trim(),
            updatedAt: SHQ.nowISO()
          });
          const btn = form.querySelector('button[type="submit"]');
          busy = true; btn.disabled = true;
          try {
            const ops = { put: [{ store: 'revisions', obj: newRec }] };
            if (completed && !wasCompleted) ops.activity = { date: d.today(), deltas: { revisionsCompleted: 1 } };
            else if (!completed && wasCompleted) ops.activity = { date: rec.completionDate || d.today(), deltas: { revisionsCompleted: -1 } };
            await SHQ.db.commit(ops);
            await SHQ.db.loadAll();
            close();
            SHQ.toast(completed ? 'Revision stage recorded.' : 'Revision saved.', 'success');
            if (onSaved) onSaved();
          } catch (err) {
            SHQ.toast('Could not save revision: ' + (err && err.message ? err.message : 'error'), 'error');
            busy = false; btn.disabled = false;
          }
        });
      }
    });
  }

  /* ---------- Revision Centre view ---------- */
  async function render(view) {
    const sem = SHQ.get.activeSemester();
    view.innerHTML = '<div class="page-head"><div><h1>Revision Centre</h1><p class="page-sub">' +
      (sem ? SHQ.esc(sem.name) + ' · Revision is tracked separately from initial learning.' : 'No active semester yet.') + '</p></div></div><div id="rev-body"></div>';
    const body = view.querySelector('#rev-body');
    if (!sem) {
      body.innerHTML = SHQ.emptyState('revision', 'No active semester', 'Create or activate a semester first.', '<a class="btn btn-primary" href="#/settings">Open Settings &amp; Data</a>');
      return;
    }
    renderBody(body);
  }

  function renderBody(body) {
    const items = analyse();
    const counts = {
      all: items.length,
      never: items.filter(i => i.neverRevised).length,
      due: items.filter(i => i.due).length,
      low: items.filter(i => i.lowConfidence).length,
      complete: items.filter(i => i.allDone).length
    };
    let html = '<div class="stat-row mb-2">' +
      '<div class="stat-card"><div class="stat-label">' + SHQ.icon('clock', 14) + 'Modules never revised</div><div class="stat-value">' + counts.never + '</div><div class="stat-sub">of ' + counts.all + ' modules</div></div>' +
      '<div class="stat-card"><div class="stat-label">' + SHQ.icon('alert', 14) + 'Revisions due</div><div class="stat-value">' + counts.due + '</div><div class="stat-sub">follow-up dates reached</div></div>' +
      '<div class="stat-card"><div class="stat-label">' + SHQ.icon('flag', 14) + 'Low confidence</div><div class="stat-value">' + counts.low + '</div><div class="stat-sub">rating 2 or lower</div></div>' +
      '<div class="stat-card"><div class="stat-label">' + SHQ.icon('check', 14) + 'All stages complete</div><div class="stat-value">' + counts.complete + '</div><div class="stat-sub">Revision 1, 2 &amp; final done</div></div>' +
      '</div>';

    html += '<div class="toolbar"><label class="check-inline" for="rev-filter">Show:</label><select class="input" id="rev-filter" style="width:auto">' +
      SHQ.options([
        { value: 'all', label: 'All modules (' + counts.all + ')' },
        { value: 'due', label: 'Revisions due (' + counts.due + ')' },
        { value: 'never', label: 'Never revised (' + counts.never + ')' },
        { value: 'low', label: 'Low confidence (' + counts.low + ')' },
        { value: 'complete', label: 'All stages completed (' + counts.complete + ')' }
      ], state.filter) + '</select>' +
      '<span class="muted small" style="margin-left:auto">Stage 1 = initial revision · Stage 2 = reinforcement · Final = pre-exam review</span></div>';

    const groups = subjectsWithModules();
    let shown = 0;
    groups.forEach(({ subject, modules }) => {
      const groupItems = items.filter(i => i.subject.id === subject.id && matchesFilter(i));
      if (!groupItems.length) return;
      shown += groupItems.length;
      html += '<div class="card mb-2" style="border-left:4px solid ' + SHQ.esc(SHQ.subjectColor(subject)) + '">' +
        '<div class="card-head"><h2>' + SHQ.esc(subject.name) + (subject.code ? ' <span class="muted small">' + SHQ.esc(subject.code) + '</span>' : '') + '</h2>' +
        '<span class="muted small">' + groupItems.length + ' module' + (groupItems.length === 1 ? '' : 's') + ' shown' + (subject.examDate ? ' · Exam ' + SHQ.fmtDate(subject.examDate, 'short') : '') + '</span></div>';
      groupItems.forEach(item => {
        const m = item.module;
        html += '<div class="list-block"><div class="row-between" style="align-items:flex-start">' +
          '<div class="grow" style="min-width:180px"><a class="row-title" href="#/module/' + m.id + '">' + m.number + '. ' + SHQ.esc(m.title) + '</a>' +
          '<div class="row-meta">' +
          (m.status === 'completed' ? SHQ.badge('Learning complete', 'green') : SHQ.badge('Learning pending', 'grey')) +
          (item.confidence ? '<span>Confidence ' + item.confidence + '/5</span>' : '<span>No confidence rating</span>') +
          (item.neverRevised ? SHQ.badge('Never revised', 'amber') : '') +
          (item.due ? SHQ.badge('Revision due', 'red') : '') +
          (item.lowConfidence ? SHQ.badge('Low confidence', 'red') : '') +
          (item.allDone ? SHQ.badge('All stages done', 'green') : '') +
          '</div>' +
          (item.dueReasons.length ? '<div class="tiny muted mt-1">' + SHQ.esc(item.dueReasons.join(' · ')) + '</div>' : '') +
          '</div></div>' +
          '<div class="grid grid-3 mt-2" style="gap:8px">' +
          [1, 2, 3].map(stg => {
            const r = item.stages[stg];
            const isDone = r && r.completed;
            return '<div class="day-card" style="padding:9px 10px">' +
              '<div class="row-between"><strong class="tiny" style="text-transform:uppercase;letter-spacing:.05em;color:var(--muted)">' + stageShort(stg) + '</strong>' +
              (isDone ? SHQ.badge('Done', 'green') : SHQ.badge('Not done', 'grey')) + '</div>' +
              '<div class="tiny muted" style="margin:3px 0 5px">' + STAGES[stg].sub + '</div>' +
              (isDone ? '<div class="small">' + (r.completionDate ? SHQ.fmtDate(r.completionDate, 'short') : 'Completed') + (r.confidence ? ' · Confidence ' + r.confidence + '/5' : '') + '</div>' : '') +
              (r && r.nextRevisionDate ? '<div class="tiny muted">Next: ' + SHQ.fmtDate(r.nextRevisionDate, 'short') + '</div>' : '') +
              (r && r.doubts ? '<div class="tiny muted break">Doubts: ' + SHQ.esc(r.doubts) + '</div>' : '') +
              '<div class="mt-1"><button class="btn btn-sm" data-rev-form="' + stg + '" data-mod="' + m.id + '">' + (isDone ? 'Edit' : 'Record') + '</button></div>' +
              '</div>';
          }).join('') +
          '</div></div>';
      });
      html += '</div>';
    });
    if (!shown) {
      html += SHQ.emptyState('revision', counts.all ? 'Nothing matches this filter' : 'No modules to revise yet',
        counts.all ? 'Try a different filter.' : 'Add subjects and modules first, then record revision stages here.',
        counts.all ? '<button class="btn btn-sm" id="rev-reset-filter">Show all modules</button>' : '<a class="btn btn-primary btn-sm" href="#/subjects">Go to Subjects</a>');
    }
    body.innerHTML = html;

    body.querySelector('#rev-filter').addEventListener('change', (e) => { state.filter = e.target.value; renderBody(body); });
    const reset = body.querySelector('#rev-reset-filter');
    if (reset) reset.addEventListener('click', () => { state.filter = 'all'; renderBody(body); });
    body.querySelectorAll('[data-rev-form]').forEach(b => b.addEventListener('click', () => {
      openForm(b.dataset.mod, Number(b.dataset.revForm), () => { renderBody(body); SHQ.updateChrome(); });
    }));
  }

  function matchesFilter(item) {
    if (state.filter === 'due') return item.due;
    if (state.filter === 'never') return item.neverRevised;
    if (state.filter === 'low') return item.lowConfidence;
    if (state.filter === 'complete') return item.allDone;
    return true;
  }

  SHQ.revision = {
    render: render, openForm: openForm, subjectSummaryHtml: subjectSummaryHtml,
    stageLabel: stageLabel, stageShort: stageShort, analyse: analyse, STAGES: STAGES
  };
})();
