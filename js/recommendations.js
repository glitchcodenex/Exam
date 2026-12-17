/* STUDY//HQ — "What should I study now?" recommendation engine */
(function () {
  'use strict';
  const SHQ = window.SHQ;
  const d = SHQ.d;

  function examUrgency(subject) {
    if (!subject || !subject.examDate) return 12;
    const days = d.daysBetween(d.today(), subject.examDate);
    if (days < 0) return 6;
    return Math.max(12, 66 - days * 8);
  }

  function compute() {
    const sem = SHQ.get.activeSemester();
    if (!sem) return null;
    const subjects = SHQ.get.subjectsOf(sem.id, false);
    if (!subjects.length) {
      return { kind: 'setup', title: 'Create your first subject', why: 'There is no subject data yet. Add a subject with modules and an exam date so STUDY//HQ can recommend a useful next step.', action: 'subjects' };
    }
    const todayStr = d.today();
    const goal = Math.max(15, Number(SHQ.setting('dailyGoalMinutes')) || 60);
    const studiedToday = SHQ.get.activityFor(todayStr).minutes || 0;
    const remainingToday = Math.max(0, goal - studiedToday);
    const subjById = new Map(subjects.map(s => [s.id, s]));
    const modById = new Map(SHQ.state.modules.map(m => [m.id, m]));

    const tasks = SHQ.state.tasks.filter(t => subjById.has(t.subjectId) && t.status !== 'completed' && t.status !== 'cancelled');
    const openTaskModuleIds = new Set(tasks.filter(t => t.moduleId).map(t => t.moduleId));
    const candidates = [];
    const examReason = (s) => {
      if (!s.examDate) return null;
      const cd = SHQ.countdown(s.examDate);
      if (!cd || cd.past) return null;
      return 'the ' + s.name + ' exam is ' + cd.text.toLowerCase();
    };

    // 1. Scheduled / overdue tasks
    tasks.forEach(t => {
      const s = subjById.get(t.subjectId);
      const m = t.moduleId ? modById.get(t.moduleId) : null;
      let score = 22;
      const reasons = [];
      score += examUrgency(s);
      const er = examReason(s);
      if (er) reasons.push(er);
      const overdue = t.date < todayStr || t.status === 'missed';
      if (overdue) { score += 55; reasons.push('this task is overdue since ' + SHQ.fmtDate(t.date, 'short')); }
      else if (t.date === todayStr) { score += 42; reasons.push('it is scheduled for today'); }
      else {
        const dd = d.daysBetween(todayStr, t.date);
        score += Math.max(0, 16 - dd * 2);
        reasons.push('it is scheduled for ' + SHQ.fmtDate(t.date, 'short'));
      }
      if (t.priority === 'high') { score += 9; reasons.push('it has high priority'); }
      if (t.type === 'practice') score += 6;
      if (m) {
        const diff = Number(m.difficulty) || 3;
        if (diff >= 4) { score += diff * 2; reasons.push('the module is rated difficult'); }
        if (m.confidence && Number(m.confidence) <= 2) { score += (3 - Number(m.confidence)) * 6; reasons.push('your confidence in this module is low'); }
      }
      const dur = Number(t.duration) || 45;
      if (remainingToday > 0 && dur <= remainingToday) score += 6;
      else if (remainingToday === 0) score -= 4;
      if (!reasons.length) reasons.push('it is an open task in your planner');
      const typeLabel = { study: 'Scheduled study task', practice: 'Practice task', revision: 'Revision task', custom: 'Planned task' }[t.type] || 'Study task';
      candidates.push({
        score: score, kind: 'task', order: 0, activity: typeLabel, title: t.title, subject: s, module: m,
        taskId: t.id, moduleId: m ? m.id : null, duration: dur, reasons: reasons
      });
    });

    // 2. Pending modules without an open scheduled task
    subjects.forEach(s => {
      const mods = SHQ.get.modulesOf(s.id);
      mods.forEach(m => {
        if (m.status === 'completed') return;
        if (openTaskModuleIds.has(m.id)) return;
        const chk = SHQ.get.checklistOf(m.id);
        const chkDone = chk.filter(c => c.done).length;
        const diff = Number(m.difficulty) || 3;
        const reasons = [];
        let score = 20 + examUrgency(s);
        const er = examReason(s);
        if (er) reasons.push(er);
        if (diff >= 4) { score += diff * 3; reasons.push('the module is rated difficult'); }
        if (m.confidence && Number(m.confidence) <= 2) { score += (3 - Number(m.confidence)) * 7; reasons.push('your confidence in this module is low'); }
        if (chkDone > 0) { score += 6; reasons.push('you have already started its checklist (' + chkDone + '/' + chk.length + ')'); }
        if (!reasons.length) reasons.push('it is still pending in ' + s.name);
        candidates.push({
          score: score, kind: 'module', order: 1,
          activity: chkDone > 0 ? 'Continue learning this module' : 'Start learning this module',
          title: m.title, subject: s, module: m, moduleId: m.id,
          duration: diff >= 4 ? 60 : 45, reasons: reasons
        });
      });
    });

    // 3. Revision follow-ups that are due
    subjects.forEach(s => {
      const mods = SHQ.get.modulesOf(s.id);
      mods.forEach(m => {
        if (m.status !== 'completed') return;
        [1, 2, 3].forEach(stg => {
          const r = SHQ.get.revisionOf(m.id, stg);
          if (!r || !r.completed || !r.nextRevisionDate || r.nextRevisionDate > todayStr) return;
          const next = stg < 3 ? SHQ.get.revisionOf(m.id, stg + 1) : null;
          if (stg < 3 && next && next.completed) return;
          const nextStage = Math.min(3, stg + 1);
          let score = 24 + examUrgency(s) + 38;
          const reasons = ['a revision follow-up is due since ' + SHQ.fmtDate(r.nextRevisionDate, 'short')];
          const er = examReason(s);
          if (er) reasons.push(er);
          if (r.confidence && Number(r.confidence) <= 2) { score += 8; reasons.push('your revision confidence was low'); }
          candidates.push({
            score: score, kind: 'revision', order: 2,
            activity: SHQ.revision.stageLabel(nextStage) + ' (follow-up)', title: m.title,
            subject: s, module: m, moduleId: m.id, duration: 30, reasons: reasons
          });
        });
      });
    });

    if (!candidates.length) {
      return {
        kind: 'none', title: 'No pending work',
        why: 'Every module is complete, no tasks are open and no revision follow-ups are due. Add a practice or revision target to keep your preparation strong.',
        action: 'addTask'
      };
    }
    candidates.sort((a, b) => b.score - a.score || a.order - b.order);
    const top = candidates[0];
    top.reasonText = 'Recommended because ' + top.reasons.join(', ') + '.';
    return top;
  }

  function cardHtml(rec) {
    if (!rec) return '';
    if (rec.kind === 'setup') {
      return '<div class="card rec-card"><div class="card-head"><h2>' + SHQ.icon('sparkles', 18) + 'Your next move</h2></div>' +
        '<div class="rec-activity">' + SHQ.esc(rec.title) + '</div><p class="rec-reason mt-1">' + SHQ.esc(rec.why) + '</p>' +
        '<div class="row mt-2"><a class="btn btn-primary btn-sm" href="#/subjects">' + SHQ.icon('plus', 14) + 'Open Subjects</a></div></div>';
    }
    if (rec.kind === 'none') {
      return '<div class="card rec-card"><div class="card-head"><h2>' + SHQ.icon('sparkles', 18) + 'Your next move</h2></div>' +
        '<div class="rec-activity">' + SHQ.esc(rec.title) + '</div><p class="rec-reason mt-1">' + SHQ.esc(rec.why) + '</p>' +
        '<div class="row mt-2"><button class="btn btn-primary btn-sm" data-rec-action="add-task">' + SHQ.icon('plus', 14) + 'Add a study target</button></div></div>';
    }
    const s = rec.subject, m = rec.module;
    return '<div class="card rec-card"><div class="card-head"><h2>' + SHQ.icon('sparkles', 18) + 'Your next move</h2></div>' +
      '<div class="rec-activity">' + SHQ.esc(rec.activity) + '</div>' +
      '<div class="small muted mt-1">' + (s ? SHQ.esc(s.name) + (s.code ? ' · ' + SHQ.esc(s.code) : '') : '') + (m ? ' · Module ' + m.number + ' — ' + SHQ.esc(rec.title) : (rec.title ? ' · ' + SHQ.esc(rec.title) : '')) + '</div>' +
      '<p class="rec-reason mt-2">' + SHQ.esc(rec.reasonText) + '</p>' +
      '<div class="row mt-2">' +
      SHQ.badge(rec.duration + ' min suggested', 'green', 'clock') +
      (m ? SHQ.badge('Difficulty ' + (m.difficulty || 3) + '/5', 'grey') : '') +
      (m && m.confidence ? SHQ.badge('Confidence ' + m.confidence + '/5', m.confidence <= 2 ? 'red' : 'grey') : '') +
      '</div>' +
      '<div class="row mt-2">' +
      (rec.kind === 'task'
        ? '<button class="btn btn-primary btn-sm" data-rec-action="start-task">' + SHQ.icon('timer', 14) + 'Start timer</button><button class="btn btn-sm" data-rec-action="open-task">' + SHQ.icon('arrow-right', 14) + 'Open task</button>'
        : '<a class="btn btn-primary btn-sm" href="#/module/' + rec.moduleId + '">' + SHQ.icon('book', 14) + 'Open module</a><button class="btn btn-sm" data-rec-action="start-module">' + SHQ.icon('timer', 14) + 'Start timer</button>') +
      '</div></div>';
  }

  function bindCard(root, rec) {
    if (!root || !rec) return;
    root.querySelectorAll('[data-rec-action]').forEach(btn => btn.addEventListener('click', async () => {
      const action = btn.dataset.recAction;
      if (action === 'add-task') { SHQ.planner.openTaskForm({ date: d.today() }); return; }
      if (action === 'open-task') {
        const t = SHQ.get.taskOf(rec.taskId);
        if (!t) return;
        SHQ.planner.state.tab = 'daily';
        SHQ.planner.state.date = t.date;
        if (location.hash === '#/planner') SHQ.rerender(); else location.hash = '#/planner';
        return;
      }
      if (action === 'start-task') {
        const t = SHQ.get.taskOf(rec.taskId);
        if (!t) return;
        await SHQ.startTimer({ taskId: t.id, subjectId: t.subjectId, moduleId: t.moduleId || null, title: t.title });
        SHQ.rerender();
        return;
      }
      if (action === 'start-module') {
        const subjTitle = rec.subject ? (rec.subject.code || rec.subject.name) : '';
        await SHQ.startTimer({ moduleId: rec.moduleId, subjectId: rec.subject ? rec.subject.id : null, title: (subjTitle ? subjTitle + ' · ' : '') + (rec.module ? 'Module ' + rec.module.number + ' ' + rec.module.title : rec.title) });
        SHQ.rerender();
      }
    }));
  }

  SHQ.recommendations = { compute: compute, cardHtml: cardHtml, bindCard: bindCard };
})();
