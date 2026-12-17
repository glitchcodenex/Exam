/* STUDY//HQ — readiness score (transparent, component-based) */
(function () {
  'use strict';
  const SHQ = window.SHQ;
  const WEIGHTS = { modules: 0.40, revisions: 0.30, practice: 0.20, confidence: 0.10 };

  function compute(subjectId) {
    const mods = SHQ.get.modulesOf(subjectId);
    const ids = new Set(mods.map(m => m.id));
    const total = mods.length;
    const done = mods.filter(m => m.status === 'completed').length;
    const revDone = SHQ.state.revisions.filter(r => ids.has(r.moduleId) && r.completed).length;
    const revTotal = total * 3;
    const practice = SHQ.state.tasks.filter(t => t.subjectId === subjectId && t.type === 'practice');
    const pracDone = practice.filter(t => t.status === 'completed').length;
    const rated = mods.filter(m => Number(m.confidence) >= 1 && Number(m.confidence) <= 5);
    const avgConf = rated.length ? rated.reduce((a, m) => a + Number(m.confidence), 0) / rated.length : 0;

    const components = {
      modules: {
        key: 'modules', label: 'Module completion', weight: WEIGHTS.modules,
        available: total > 0,
        value: total > 0 ? (done / total) * 100 : 0,
        detail: total > 0 ? done + ' of ' + total + ' modules marked complete' : 'No modules in this subject yet',
        missingText: 'Add modules to the subject.'
      },
      revisions: {
        key: 'revisions', label: 'Revision completion', weight: WEIGHTS.revisions,
        available: total > 0,
        value: total > 0 ? Math.min(100, (revDone / revTotal) * 100) : 0,
        detail: revDone + ' of ' + revTotal + ' revision stages complete',
        missingText: 'No modules to revise yet.'
      },
      practice: {
        key: 'practice', label: 'Practice completion', weight: WEIGHTS.practice,
        available: practice.length > 0,
        value: practice.length ? (pracDone / practice.length) * 100 : 0,
        detail: practice.length ? pracDone + ' of ' + practice.length + ' practice tasks complete' : 'No practice tasks recorded',
        missingText: 'No practice tasks recorded. Add practice tasks in a module or in the planner.'
      },
      confidence: {
        key: 'confidence', label: 'Confidence rating', weight: WEIGHTS.confidence,
        available: rated.length > 0,
        value: rated.length ? (avgConf / 5) * 100 : 0,
        detail: rated.length ? 'Average ' + avgConf.toFixed(1) + ' of 5 across ' + rated.length + ' rated module(s)' : 'No confidence ratings entered',
        missingText: 'No confidence ratings entered. Set a confidence rating in each module.'
      }
    };

    let weightSum = 0, weighted = 0;
    const missing = [];
    Object.keys(components).forEach(k => {
      const c = components[k];
      if (c.available) { weightSum += c.weight; weighted += c.weight * c.value; }
      else missing.push(c);
    });
    const hasData = weightSum > 0;
    const score = hasData ? Math.round(weighted / weightSum) : null;
    return { score: score, hasData: hasData, complete: missing.length === 0, missing: missing, weightSum: weightSum, components: components };
  }

  function breakdownHtml(r, opts) {
    opts = opts || {};
    let html = '';
    if (!r.hasData) {
      html += '<div class="warn-box">' + SHQ.icon('alert', 16) + '<div><strong>Incomplete data.</strong> Not enough recorded data to calculate a readiness score yet.</div></div>';
    } else {
      if (opts.showScore !== false) {
        html += '<div class="row-between mb-2"><span class="muted small">Readiness score</span><span class="score-mid num">' + r.score + '<span class="muted small"> / 100</span></span></div>';
      }
      Object.keys(r.components).forEach(k => {
        const c = r.components[k];
        html += '<div class="component-row">' +
          '<div class="component-top"><span>' + SHQ.esc(c.label) + ' <span class="muted">· ' + Math.round(c.weight * 100) + '% weight</span></span>' +
          '<span class="val">' + (c.available ? Math.round(c.value) + '%' : 'No data') + '</span></div>' +
          SHQ.progressBar(c.available ? c.value : 0) +
          '<div class="tiny muted mt-1">' + SHQ.esc(c.detail) + '</div></div>';
      });
      html += '<p class="tiny muted mt-2">Readiness = 0.40 × Module completion + 0.30 × Revision completion + 0.20 × Practice completion + 0.10 × Confidence. It is a preparation indicator, not a mark prediction.</p>';
      if (r.missing.length) {
        html += '<div class="warn-box mt-2">' + SHQ.icon('alert', 16) + '<div><strong>Incomplete data warning:</strong> ' +
          r.missing.map(c => SHQ.esc(c.missingText)).join(' ') +
          ' The score uses only recorded components and re-balances their weights (' + Math.round(r.weightSum * 100) + '% of the total).</div></div>';
      }
    }
    return html;
  }

  SHQ.readiness = { compute: compute, breakdownHtml: breakdownHtml, WEIGHTS: WEIGHTS };
})();
