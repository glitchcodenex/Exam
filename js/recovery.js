/* STUDY//HQ — Recovery Planner: propose a realistic schedule for missed tasks, apply only after approval */
(function () {
  'use strict';
  const SHQ = window.SHQ;
  const d = SHQ.d;
  let proposal = null;

  function clearProposal() { proposal = null; }
  function getProposal() { return proposal; }

  function getOverdue() {
    const todayStr = d.today();
    const sem = SHQ.get.activeSemester();
    if (!sem) return [];
    const subjIds = new Set(SHQ.get.subjectsOf(sem.id, true).map(s => s.id));
    const rank = SHQ.get.priorityRank;
    return SHQ.state.tasks
      .filter(t => subjIds.has(t.subjectId) && t.status !== 'completed' && t.status !== 'cancelled' && (t.status === 'missed' || t.date < todayStr))
      .sort((a, b) => {
        const sa = SHQ.get.subjectOf(a.subjectId), sb = SHQ.get.subjectOf(b.subjectId);
        const ea = sa && sa.examDate ? sa.examDate : '9999-12-31';
        const eb = sb && sb.examDate ? sb.examDate : '9999-12-31';
        return ea.localeCompare(eb) || rank(a.priority) - rank(b.priority) || a.date.localeCompare(b.date);
      });
  }

  function taskWindowEnd(subject, todayStr) {
    if (subject && subject.examDate) {
      const daysToExam = d.daysBetween(todayStr, subject.examDate);
      if (daysToExam < 0) return d.addDays(todayStr, 14);
      const lastDay = d.addDays(subject.examDate, -1);
      return lastDay < todayStr ? todayStr : lastDay;
    }
    return d.addDays(todayStr, 14);
  }

  function buildProposal() {
    const todayStr = d.today();
    const goal = Math.max(15, Number(SHQ.setting('dailyGoalMinutes')) || 60);
    const overdue = getOverdue();
    const overdueIds = new Set(overdue.map(t => t.id));
    const subjects = SHQ.get.subjectsOf(SHQ.get.activeSemester().id, true);

    // Existing workload on future days (completed and overdue tasks excluded)
    const planned = {};
    SHQ.state.tasks.forEach(t => {
      if (t.status === 'completed' || overdueIds.has(t.id)) return;
      planned[t.date] = (planned[t.date] || 0) + (Number(t.duration) || 0);
    });
    const used = Object.assign({}, planned);
    const addedByDay = {};

    let horizonEnd = todayStr;
    const entries = [];
    overdue.forEach(task => {
      const subject = SHQ.get.subjectOf(task.subjectId) || null;
      const dur = Math.max(5, Number(task.duration) || 60);
      const windowEnd = taskWindowEnd(subject, todayStr);
      if (windowEnd > horizonEnd) horizonEnd = windowEnd;
      let chosen = null;
      let overloaded = false;
      for (let day = todayStr; day <= windowEnd; day = d.addDays(day, 1)) {
        if ((used[day] || 0) + dur <= goal) { chosen = day; break; }
      }
      if (!chosen) {
        // No perfect fit: pick the day with the largest free capacity in the window (mark as overloaded)
        let bestDay = null, bestFree = 0;
        for (let day = todayStr; day <= windowEnd; day = d.addDays(day, 1)) {
          const free = goal - (used[day] || 0);
          if (free > bestFree) { bestFree = free; bestDay = day; }
        }
        if (bestDay) { chosen = bestDay; overloaded = true; }
      }
      if (chosen) {
        used[chosen] = (used[chosen] || 0) + dur;
        addedByDay[chosen] = (addedByDay[chosen] || 0) + dur;
        entries.push({
          taskId: task.id, title: task.title, subjectId: task.subjectId,
          subjectName: subject ? subject.name : '', examDate: subject ? (subject.examDate || '') : '',
          from: task.date, to: chosen, duration: dur, placed: true, overloaded: overloaded,
          priority: task.priority, type: task.type
        });
      } else {
        entries.push({
          taskId: task.id, title: task.title, subjectId: task.subjectId,
          subjectName: subject ? subject.name : '', examDate: subject ? (subject.examDate || '') : '',
          from: task.date, to: null, duration: dur, placed: false, overloaded: false,
          priority: task.priority, type: task.type
        });
      }
    });

    // Workload summary
    const days = [];
    let totalCapacity = 0;
    for (let day = todayStr; day <= horizonEnd; day = d.addDays(day, 1)) {
      const existing = planned[day] || 0;
      const added = addedByDay[day] || 0;
      const total = existing + added;
      const free = Math.max(0, goal - existing);
      totalCapacity += free;
      if (existing || added) days.push({ date: day, existing: existing, added: added, total: total, overloaded: total > goal });
    }
    const overloadedDays = days.filter(x => x.overloaded);
    const unplaced = entries.filter(e => !e.placed);
    return {
      createdAt: SHQ.nowISO(), goal: goal, entries: entries, days: days, horizonEnd: horizonEnd,
      totalPending: overdue.length, totalCapacity: totalCapacity,
      plannedMinutes: overdue.reduce((a, t) => a + Math.max(5, Number(t.duration) || 60), 0),
      unplacedCount: unplaced.length, overloadedDays: overloadedDays
    };
  }

  function proposalHtml(p) {
    let html = '';
    if (p.unplacedCount > 0 || p.overloadedDays.length > 0) {
      html += '<div class="info-box danger mb-2">' + SHQ.icon('alert', 16) + '<div><strong>Not enough study time before the deadlines.</strong> ' +
        'Pending tasks: <strong>' + p.totalPending + '</strong>. Available study capacity before the earliest deadlines: <strong>' + p.totalCapacity + ' min</strong>. ' +
        'Pending work: <strong>' + p.plannedMinutes + ' min</strong>. ' +
        'Unplaced tasks: <strong>' + p.unplacedCount + '</strong>. ' +
        'Overloaded days: <strong>' + p.overloadedDays.length + '</strong>. ' +
        'Adjust the proposed dates below, raise your daily study goal, or reduce scope. Unplaced tasks stay unchanged.</div></div>';
    } else {
      html += '<div class="info-box mb-2">' + SHQ.icon('check', 16) + '<div><strong>All ' + p.totalPending + ' pending task(s) fit within your ' + p.goal + ' min daily capacity.</strong> Review the dates below and apply when ready. Nothing changes until you approve.</div></div>';
    }
    html += '<div class="section-title">Proposed schedule</div><div class="stack-sm">';
    p.entries.forEach(e => {
      const cd = e.examDate ? SHQ.countdown(e.examDate) : null;
      html += '<div class="list-block"><div class="row-between" style="align-items:flex-start">' +
        '<div class="grow" style="min-width:180px"><div class="row-title">' + SHQ.esc(e.title) + '</div>' +
        '<div class="row-meta">' +
        (e.subjectName ? '<span class="tag"><span class="subj-dot" style="background:' + SHQ.esc(SHQ.subjectColor(SHQ.get.subjectOf(e.subjectId))) + '"></span>' + SHQ.esc(e.subjectName) + '</span>' : '') +
        '<span class="tag">' + SHQ.icon('clock', 12) + e.duration + ' min</span>' +
        (e.examDate ? '<span class="tag">Exam ' + SHQ.fmtDate(e.examDate, 'short') + (cd ? ' (' + cd.text + ')' : '') + '</span>' : '<span class="tag">No exam date</span>') +
        SHQ.priorityBadge(e.priority) +
        (e.overloaded ? ' <span class="badge badge-amber">Overloads day</span>' : '') +
        '</div>' +
        '<div class="small muted mt-1">Was: ' + SHQ.fmtDate(e.from) + ' → New: ' + (e.placed ? SHQ.fmtDate(e.to) : '<span class="danger-text">cannot fit</span>') + '</div></div>' +
        (e.placed ? '<div class="field" style="flex:none"><label class="tiny" for="prop-' + e.taskId + '">Adjust date</label><input class="input" id="prop-' + e.taskId + '" type="date" data-prop-date="' + e.taskId + '" min="' + d.today() + '" value="' + e.to + '"></div>' : SHQ.badge('Unplaced', 'red')) +
        '</div></div>';
    });
    html += '</div>';

    html += '<div class="section-title mt-3">Day-by-day workload (today → ' + SHQ.fmtDate(p.horizonEnd, 'medium') + ') · daily goal ' + p.goal + ' min</div>';
    if (!p.days.length) html += '<div class="search-empty">No scheduled workload in the recovery window.</div>';
    else {
      html += '<div style="overflow-x:auto"><table class="small" style="min-width:420px"><thead><tr>' +
        '<th style="text-align:left;padding:6px 8px;color:var(--muted);font-weight:600">Date</th>' +
        '<th style="text-align:right;padding:6px 8px;color:var(--muted);font-weight:600">Existing</th>' +
        '<th style="text-align:right;padding:6px 8px;color:var(--muted);font-weight:600">Added by plan</th>' +
        '<th style="text-align:right;padding:6px 8px;color:var(--muted);font-weight:600">Total / goal</th>' +
        '<th style="text-align:left;padding:6px 8px;color:var(--muted);font-weight:600">Status</th></tr></thead><tbody>';
      p.days.forEach(day => {
        html += '<tr style="border-top:1px solid var(--border)"><td style="padding:6px 8px" class="nowrap">' + SHQ.fmtDate(day.date, 'short') + (day.date === d.today() ? ' (today)' : '') + '</td>' +
          '<td style="padding:6px 8px;text-align:right" class="num">' + day.existing + ' min</td>' +
          '<td style="padding:6px 8px;text-align:right" class="num">' + day.added + ' min</td>' +
          '<td style="padding:6px 8px;text-align:right" class="num">' + day.total + ' / ' + p.goal + '</td>' +
          '<td style="padding:6px 8px">' + (day.overloaded ? SHQ.badge('Overloaded', 'red') : SHQ.badge('Fits', 'green')) + '</td></tr>';
      });
      html += '</tbody></table></div>';
      if (p.overloadedDays.length) {
        html += '<div class="warn-box mt-2">' + SHQ.icon('alert', 16) + '<div><strong>Schedule conflicts:</strong> ' + p.overloadedDays.map(x => SHQ.fmtDate(x.date, 'short') + ' (' + x.total + ' min)').join(', ') + ' exceed your daily capacity. You can still apply the plan, or adjust dates above first.</div></div>';
      }
    }
    const placeable = p.entries.filter(e => e.placed).length;
    html += '<div class="row-between mt-3"><span class="muted small">' + placeable + ' task(s) will be moved. ' + p.unplacedCount + ' task(s) cannot fit and will stay unchanged.</span>' +
      '<div class="row"><button class="btn" id="rec-discard">Discard proposal</button>' +
      '<button class="btn btn-primary" id="rec-apply"' + (placeable ? '' : ' disabled') + '>' + SHQ.icon('check', 15) + 'Approve &amp; apply plan</button></div></div>';
    return html;
  }

  async function render(body) {
    const sem = SHQ.get.activeSemester();
    if (!sem) {
      body.innerHTML = SHQ.emptyState('planner', 'No active semester', 'Create or activate a semester first.', '<a class="btn btn-primary" href="#/settings">Open Settings &amp; Data</a>');
      return;
    }
    const overdue = getOverdue();
    const goal = Math.max(15, Number(SHQ.setting('dailyGoalMinutes')) || 60);
    let html = '<div class="stack">';
    html += '<div class="card"><div class="card-head"><h2>' + SHQ.icon('refresh', 18) + 'Recovery Planner</h2></div>' +
      '<p class="card-sub">When planned study tasks are missed, this planner distributes the unfinished tasks across available days before each subject\'s examination. It respects your daily study capacity (' + goal + ' min), prioritises the earliest examination, flags conflicts, and <strong>never changes your planner until you approve the proposal</strong>.</p>' +
      '<div class="row mt-2"><button class="btn btn-primary" id="rec-generate">' + SHQ.icon('sparkles', 15) + (proposal ? 'Regenerate proposal' : 'Generate recovery plan') + '</button>' +
      '<span class="muted small">Missed or overdue tasks: <strong>' + overdue.length + '</strong></span></div></div>';

    if (!overdue.length && !proposal) {
      html += SHQ.emptyState('check', 'No missed targets', 'There are no overdue tasks right now. Keep going — your schedule is on track.');
      html += '</div>';
      body.innerHTML = html;
      return;
    }
    if (proposal) html += '<div class="card">' + proposalHtml(proposal) + '</div>';
    html += '</div>';
    body.innerHTML = html;

    const gen = body.querySelector('#rec-generate');
    gen.addEventListener('click', () => {
      proposal = buildProposal();
      render(body);
      SHQ.toast('Recovery proposal generated. Review it before applying.', 'success');
    });
    if (proposal) {
      body.querySelector('#rec-discard').addEventListener('click', () => { proposal = null; render(body); });
      const applyBtn = body.querySelector('#rec-apply');
      if (applyBtn) applyBtn.addEventListener('click', async () => {
        // Read (possibly manually adjusted) dates from inputs
        const updates = [];
        const todayStr = d.today();
        for (const e of proposal.entries) {
          if (!e.placed) continue;
          const input = body.querySelector('[data-prop-date="' + e.taskId + '"]');
          const newDate = input ? input.value : e.to;
          if (!newDate || !/^\d{4}-\d{2}-\d{2}$/.test(newDate)) { SHQ.toast('Enter a valid date for every placed task.', 'error'); return; }
          if (newDate < todayStr) { SHQ.toast('New dates cannot be in the past. Fix ' + SHQ.fmtDate(e.from) + ' task date.', 'error'); return; }
          const task = SHQ.get.taskOf(e.taskId);
          if (!task) continue;
          const hist = (task.history || []).concat([{ from: task.date, to: newDate, at: SHQ.nowISO(), reason: 'Recovery plan' }]);
          updates.push(Object.assign({}, task, {
            date: newDate,
            status: newDate === todayStr ? 'pending' : 'rescheduled',
            missedAt: null,
            history: hist
          }));
        }
        if (!updates.length) { SHQ.toast('There are no placeable tasks in this proposal.', 'error'); return; }
        const unplaced = proposal.unplacedCount;
        const ok = await SHQ.confirmDialog({
          title: 'Apply recovery plan?',
          message: '<strong>' + updates.length + '</strong> task(s) will be rescheduled. ' +
            (unplaced ? '<strong>' + unplaced + '</strong> task(s) cannot fit and will stay unchanged (still missed). ' : '') +
            'Existing task history is kept and no duplicate tasks are created.',
          confirmLabel: 'Apply plan', danger: false
        });
        if (!ok) return;
        applyBtn.disabled = true;
        try {
          await SHQ.db.commit({ put: updates.map(u => ({ store: 'tasks', obj: u })) });
          await SHQ.db.loadAll();
          proposal = null;
          SHQ.toast('Recovery plan applied: ' + updates.length + ' task(s) rescheduled' + (unplaced ? ', ' + unplaced + ' still pending.' : '.'), 'success');
          SHQ.updateChrome();
          render(body);
        } catch (err) {
          applyBtn.disabled = false;
          SHQ.toast('Could not apply the plan: ' + (err && err.message ? err.message : 'error'), 'error');
        }
      });
    }
  }

  SHQ.recovery = { render: render, clearProposal: clearProposal, getProposal: getProposal, buildProposal: buildProposal, getOverdue: getOverdue };
})();
