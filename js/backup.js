/* STUDY//HQ — Settings & Data: backup export/import, reset, preferences, semester management */
(function () {
  'use strict';
  const SHQ = window.SHQ;
  const d = SHQ.d;
  const STORE_LABELS = {
    semesters: 'Semesters', subjects: 'Subjects', modules: 'Modules', tasks: 'Tasks', checklistItems: 'Checklist items',
    studySessions: 'Study sessions', revisions: 'Revisions', exams: 'Exams', resources: 'Resources',
    dailyActivity: 'Daily activity', settings: 'Settings'
  };

  /* ---------- export ---------- */
  async function exportBackup() {
    const data = await SHQ.db.dumpAll();
    const payload = { app: 'STUDY//HQ', schemaVersion: SHQ.SCHEMA_VERSION, exportedAt: SHQ.nowISO(), data: data };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const now = new Date();
    const name = 'study-hq-backup-' + d.dateStr(now) + '-' + d.pad(now.getHours()) + d.pad(now.getMinutes()) + '.json';
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    SHQ.toast('Backup exported: ' + name, 'success');
    return name;
  }

  /* ---------- validate ---------- */
  function validateBackup(obj) {
    const errors = [];
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return { ok: false, errors: ['The file is not a valid STUDY//HQ backup.'] };
    if (obj.app && obj.app !== 'STUDY//HQ') errors.push('This file was not exported by STUDY//HQ.');
    if (typeof obj.schemaVersion !== 'number' || !isFinite(obj.schemaVersion)) errors.push('Missing or invalid schema version.');
    else if (obj.schemaVersion > SHQ.SCHEMA_VERSION) errors.push('Backup schema version ' + obj.schemaVersion + ' is newer than this app supports (version ' + SHQ.SCHEMA_VERSION + '). Update the app first.');
    if (!obj.data || typeof obj.data !== 'object' || Array.isArray(obj.data)) {
      errors.push('Missing "data" section.');
      return { ok: false, errors: errors };
    }
    const normalized = {};
    SHQ.STORE_NAMES.forEach(name => {
      const arr = obj.data[name];
      if (arr === undefined || arr === null) { normalized[name] = []; return; }
      if (!Array.isArray(arr)) { errors.push('Store "' + (STORE_LABELS[name] || name) + '" is not a list.'); normalized[name] = []; return; }
      const keyPath = SHQ.STORE_DEFS[name].keyPath;
      const clean = [];
      arr.forEach((rec, i) => {
        if (!rec || typeof rec !== 'object' || Array.isArray(rec)) { errors.push((STORE_LABELS[name] || name) + ' item ' + (i + 1) + ' is not a record.'); return; }
        const k = rec[keyPath];
        if (typeof k !== 'string' || !k.trim()) { errors.push((STORE_LABELS[name] || name) + ' item ' + (i + 1) + ' is missing its "' + keyPath + '" key.'); return; }
        if (name === 'tasks' && (!rec.title || !rec.date || !rec.subjectId)) { errors.push('Task "' + k + '" is missing a required field (title, date or subject).'); return; }
        if (name === 'modules' && (rec.number == null || !rec.subjectId)) { errors.push('Module "' + k + '" is missing its subject or number.'); return; }
        clean.push(rec);
      });
      normalized[name] = clean;
    });
    if (errors.length) return { ok: false, errors: errors };
    // Ensure exactly one active semester setting makes sense after import; handled later
    return { ok: true, errors: [], data: normalized };
  }

  function applyImportPayload(data) {
    return new Promise((resolve, reject) => {
      SHQ.openModal({
        title: 'Import backup', wide: true,
        body: '<div class="modal-text" id="import-preview">Checking file…</div>',
        onOpen(el, close) {
          (async () => {
            const v = validateBackup(data);
            const preview = el.querySelector('#import-preview');
            if (!v.ok) {
              preview.innerHTML = '<div class="warn-box">' + SHQ.icon('alert', 16) + '<div><strong>The backup could not be imported.</strong><ul>' +
                v.errors.slice(0, 12).map(e => '<li>' + SHQ.esc(e) + '</li>').join('') + (v.errors.length > 12 ? '<li>… and ' + (v.errors.length - 12) + ' more error(s).</li>' : '') + '</ul></div></div>' +
                '<div class="modal-foot"><button class="btn" data-imp-close>Close</button></div>';
              preview.querySelector('[data-imp-close]').addEventListener('click', close);
              return;
            }
            let existing;
            try { existing = await SHQ.db.dumpAll(); } catch (e) { existing = {}; }
            let dupTotal = 0;
            let rows = '';
            SHQ.STORE_NAMES.forEach(name => {
              const keyPath = SHQ.STORE_DEFS[name].keyPath;
              const existSet = new Set((existing[name] || []).map(r => r[keyPath]));
              const dups = v.data[name].filter(r => existSet.has(r[keyPath])).length;
              dupTotal += dups;
              rows += '<tr style="border-top:1px solid var(--border)"><td style="padding:5px 8px">' + SHQ.esc(STORE_LABELS[name] || name) + '</td>' +
                '<td style="padding:5px 8px;text-align:right" class="num">' + v.data[name].length + '</td>' +
                '<td style="padding:5px 8px;text-align:right" class="num">' + (dups ? '<span class="danger-text">' + dups + '</span>' : '0') + '</td></tr>';
            });
            const mods = v.data.modules.filter(m => m.status === 'completed').length;
            preview.innerHTML =
              '<p>Backup exported: <strong>' + SHQ.esc(data.exportedAt || 'unknown time') + '</strong> · schema version ' + SHQ.esc(data.schemaVersion) + '</p>' +
              '<div style="overflow-x:auto;margin-top:10px"><table class="small" style="min-width:320px"><thead><tr>' +
              '<th style="text-align:left;padding:5px 8px;color:var(--muted)">Data type</th><th style="text-align:right;padding:5px 8px;color:var(--muted)">In backup</th><th style="text-align:right;padding:5px 8px;color:var(--muted)">Same ID exists</th>' +
              '</tr></thead><tbody>' + rows + '</tbody></table></div>' +
              (dupTotal ? '<div class="warn-box mt-2">' + SHQ.icon('alert', 16) + '<div><strong>' + dupTotal + ' record(s) have the same ID as data already in this browser.</strong> Merge will skip those existing records and keep your current versions. Replace will overwrite everything with the backup.</div></div>'
                : '<div class="info-box mt-2">' + SHQ.icon('info', 16) + '<div>No duplicate IDs detected. Merge will add all records from the backup.</div></div>') +
              '<div class="modal-foot" style="flex-wrap:wrap">' +
              '<button class="btn" data-imp-cancel>Cancel</button>' +
              '<button class="btn" data-imp-merge>' + SHQ.icon('layers', 14) + 'Merge (skip duplicates)</button>' +
              '<button class="btn btn-danger" data-imp-replace>' + SHQ.icon('alert', 14) + 'Replace all data</button>' +
              '</div>';
            el.querySelector('[data-imp-cancel]').addEventListener('click', close);
            let busy = false;
            el.querySelector('[data-imp-merge]').addEventListener('click', async () => {
              if (busy) return; busy = true;
              const btn = el.querySelector('[data-imp-merge]'); btn.disabled = true;
              try {
                const ops = { put: [] };
                let added = 0, skipped = 0;
                SHQ.STORE_NAMES.forEach(name => {
                  const keyPath = SHQ.STORE_DEFS[name].keyPath;
                  const existSet = new Set((existing[name] || []).map(r => r[keyPath]));
                  v.data[name].forEach(rec => {
                    if (existSet.has(rec[keyPath])) { skipped++; return; }
                    ops.put.push({ store: name, obj: rec }); added++;
                  });
                });
                if (ops.put.length) await SHQ.db.commit(ops);
                await SHQ.db.loadAll();
                await fixActiveSemester();
                close();
                SHQ.toast('Merge complete: ' + added + ' record(s) added, ' + skipped + ' existing record(s) kept.', 'success');
                SHQ.rerender();
              } catch (err) { busy = false; btn.disabled = false; SHQ.toast('Import failed: ' + (err && err.message ? err.message : 'error'), 'error'); }
            });
            el.querySelector('[data-imp-replace]').addEventListener('click', async () => {
              const ok = await SHQ.confirmDialog({
                title: 'Replace all current data?',
                message: 'This deletes <strong>all current STUDY//HQ data in this browser</strong> and replaces it with the backup. This cannot be undone. Export your current data first if unsure.',
                confirmLabel: 'Replace everything', danger: true
              });
              if (!ok) return;
              try {
                await SHQ.db.replaceAllData(v.data);
                await fixActiveSemester();
                SHQ.closeModal();
                SHQ.toast('Backup restored. All data replaced.', 'success');
                SHQ.rerender();
              } catch (err) { SHQ.toast('Import failed: ' + (err && err.message ? err.message : 'error'), 'error'); }
            });
          })().catch(err => { SHQ.toast('Could not read backup: ' + (err && err.message ? err.message : 'error'), 'error'); });
        },
        onClose() {}
      });
    });
  }

  async function fixActiveSemester() {
    const id = SHQ.setting('activeSemesterId');
    const exists = id && SHQ.state.semesters.some(s => s.id === id);
    if (!exists) {
      const next = SHQ.state.semesters.find(s => !s.archived) || null;
      await SHQ.setSetting('activeSemesterId', next ? next.id : null);
    }
    const modeId = SHQ.setting('examModeSubjectId');
    if (modeId && !SHQ.state.subjects.some(s => s.id === modeId && !s.archived)) await SHQ.setSetting('examModeSubjectId', null);
  }

  function readFileAsJson(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        try { resolve(JSON.parse(String(reader.result))); }
        catch (e) { reject(new Error('The file is not valid JSON.')); }
      };
      reader.onerror = () => reject(new Error('Could not read the file.'));
      reader.readAsText(file);
    });
  }

  /* ---------- Settings & Data view ---------- */
  function render(view) {
    const sem = SHQ.get.activeSemester();
    const sems = SHQ.state.semesters.slice().sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
    const themePref = SHQ.setting('theme') || 'system';
    const goal = SHQ.setting('dailyGoalMinutes');
    const auto = !!SHQ.setting('autoCompleteModules');

    let html = '<div class="page-head"><div><h1>Settings &amp; Data</h1><p class="page-sub">Preferences, semesters, backup and privacy. Everything stays in this browser.</p></div></div>';
    html += '<div class="detail-grid"><div class="stack">';

    // Preferences
    html += '<div class="card"><div class="card-head"><h2>' + SHQ.icon('settings', 18) + 'Preferences</h2></div>' +
      '<div class="stack">' +
      '<div class="field"><label for="set-theme">Theme</label><select class="input" id="set-theme">' +
      SHQ.options([{ value: 'system', label: 'Follow system' }, { value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }], themePref) + '</select></div>' +
      '<div class="field"><label for="set-goal">Daily study goal (minutes)</label><input class="input" id="set-goal" type="number" min="10" max="900" step="5" value="' + SHQ.esc(goal) + '">' +
      '<span class="hint">Used for daily target progress, streaks, heatmap levels and the Recovery Planner daily capacity. A day counts as active only when recorded study time reaches this goal.</span></div>' +
      '<label class="check-inline"><input type="checkbox" id="set-auto"' + (auto ? ' checked' : '') + '>Auto-complete modules when every checklist item is done</label>' +
      '<span class="hint muted" style="margin-top:-4px">Off by default. When off, a module is marked complete only when you mark it complete yourself.</span>' +
      '<div class="row"><button class="btn btn-primary" id="set-save">' + SHQ.icon('check', 15) + 'Save preferences</button></div>' +
      '</div></div>';

    // Semesters
    html += '<div class="card"><div class="card-head"><h2>' + SHQ.icon('calendar', 18) + 'Semesters</h2>' +
      '<div class="row"><button class="btn btn-sm" id="sem-new">' + SHQ.icon('plus', 14) + 'New semester</button>' +
      '<button class="btn btn-sm" id="sem-sample">' + SHQ.icon('sparkles', 14) + 'Load sample semester</button></div></div>';
    if (!sems.length) html += '<div class="search-empty">No semesters yet. Create one or load the sample Dec 2026 semester.</div>';
    else {
      html += '<div class="stack-sm">';
      sems.forEach(s => {
        const isActive = sem && sem.id === s.id;
        const subjCount = SHQ.state.subjects.filter(x => x.semesterId === s.id).length;
        html += '<div class="list-row"><div class="row-main"><div class="row-title">' + SHQ.esc(s.name) + ' ' +
          (isActive ? SHQ.badge('Active', 'green') : '') + (s.archived ? SHQ.badge('Archived', 'grey') : '') + '</div>' +
          '<div class="row-meta"><span>' + SHQ.fmtDate(s.startDate, 'medium') + ' → ' + SHQ.fmtDate(s.endDate, 'medium') + '</span><span>' + subjCount + ' subject(s)</span></div></div>' +
          '<div class="row" style="gap:4px">' +
          (!isActive ? '<button class="btn btn-sm" data-sem-activate="' + s.id + '">Make active</button>' : '') +
          '<button class="btn btn-sm" data-sem-toggle="' + s.id + '">' + (s.archived ? 'Restore' : 'Archive') + '</button>' +
          '<button class="icon-btn sm danger" data-sem-delete="' + s.id + '" title="Delete semester" aria-label="Delete semester ' + SHQ.esc(s.name) + '">' + SHQ.icon('trash', 15) + '</button>' +
          '</div></div>';
      });
      html += '</div>';
      html += '<p class="tiny muted mt-2">Archiving keeps all historical records. Deleting permanently removes the semester and all its subjects, modules, tasks, revisions and exams.</p>';
    }
    html += '</div>';

    // Backup
    html += '<div class="card"><div class="card-head"><h2>' + SHQ.icon('download', 18) + 'Backup &amp; restore (JSON)</h2></div>' +
      '<p class="card-sub">Export your entire semester — subjects, modules, tasks, revisions, exams, resources, settings and activity — into one JSON file. Import validates the file and asks before replacing or merging.</p>' +
      '<div class="row mt-2">' +
      '<button class="btn btn-primary" id="data-export">' + SHQ.icon('download', 15) + 'Export JSON backup</button>' +
      '<label class="btn" for="data-import-file" style="margin:0">' + SHQ.icon('upload', 15) + 'Import JSON backup<input type="file" id="data-import-file" accept="application/json,.json" class="sr-only"></label>' +
      '</div>' +
      '<div class="info-box neutral mt-2">' + SHQ.icon('alert', 16) + '<div>Browser storage can be cleared by you or by the operating system (for example when clearing site data, in private windows, or under storage pressure). Regular JSON backups are essential. Keep them somewhere safe.</div></div>' +
      '</div>';

    // PWA / offline
    html += '<div class="card"><div class="card-head"><h2>' + SHQ.icon('install', 18) + 'Install &amp; offline use</h2></div>' +
      '<p class="card-sub">STUDY//HQ is an installable Progressive Web App. After the first successful load, it works offline — including reading and writing your local database.</p>' +
      '<div class="row mt-2"><button class="btn" id="data-install">' + SHQ.icon('install', 15) + 'Install app</button>' +
      '<span class="badge badge-grey">' + (navigator.onLine ? 'Online' : 'Offline') + '</span></div>' +
      '<div class="detail-grid mt-2" style="grid-template-columns:1fr 1fr;gap:10px">' +
      '<div><div class="section-title">Android (Chrome)</div><p class="small muted">Open the app in Chrome → menu (⋮) → <strong>Install app</strong> or <strong>Add to Home screen</strong>. The app then opens from your home screen like a native app.</p></div>' +
      '<div><div class="section-title">Windows laptop (Chrome / Edge)</div><p class="small muted">Click the install icon (⊕ / monitor icon) in the address bar, or menu → <strong>Cast, save and share → Install page as app</strong>.</p></div>' +
      '</div>' +
      '<p class="tiny muted mt-2">Supported devices: Android phones, Android tablets and Windows laptops with Chrome or modern browsers.</p></div>';

    html += '</div>'; // end left column

    html += '<div class="stack">';
    html += '<div class="card"><div class="card-head"><h2>' + SHQ.icon('shield', 18) + 'Privacy</h2></div>' +
      '<div class="stack-sm small">' +
      '<div class="row" style="gap:8px;align-items:flex-start">' + SHQ.icon('check', 15) + '<span>No account or login required.</span></div>' +
      '<div class="row" style="gap:8px;align-items:flex-start">' + SHQ.icon('check', 15) + '<span>No backend or remote database. All academic data stays in this browser\'s IndexedDB.</span></div>' +
      '<div class="row" style="gap:8px;align-items:flex-start">' + SHQ.icon('check', 15) + '<span>No analytics or tracking service. No automatic upload of study records.</span></div>' +
      '<div class="row" style="gap:8px;align-items:flex-start">' + SHQ.icon('check', 15) + '<span>Works offline after the first load and asset caching.</span></div>' +
      '</div></div>';

    html += '<div class="card" style="border-color:var(--danger)"><div class="card-head"><h2 class="danger-text">' + SHQ.icon('alert', 18) + 'Reset app data</h2></div>' +
      '<p class="card-sub">Permanently clears every semester, subject, module, task, revision, exam, resource, activity record and setting from this browser.</p>' +
      '<div class="warn-box mt-2">' + SHQ.icon('alert', 16) + '<div>Clearing browser data or resetting the app removes your work. Export a JSON backup first. This action cannot be undone.</div></div>' +
      '<div class="row mt-2"><button class="btn btn-danger" id="data-reset">' + SHQ.icon('trash', 15) + 'Clear all data &amp; reset app</button></div></div>';

    html += '<div class="card"><div class="card-head"><h2>' + SHQ.icon('info', 18) + 'About</h2></div>' +
      '<div class="kv"><span class="k">App</span><span class="v">STUDY//HQ</span></div>' +
      '<div class="kv"><span class="k">Version</span><span class="v">1.0 (schema ' + SHQ.SCHEMA_VERSION + ')</span></div>' +
      '<div class="kv"><span class="k">Storage</span><span class="v">IndexedDB + localStorage-free settings</span></div>' +
      '<div class="kv"><span class="k">Records</span><span class="v">' + SHQ.state.subjects.length + ' subjects · ' + SHQ.state.modules.length + ' modules · ' + SHQ.state.tasks.length + ' tasks</span></div>' +
      '<p class="tiny muted mt-2">Plan intelligently. Study consistently. Revise strategically. Track everything.</p></div>';
    html += '</div></div>';

    view.innerHTML = html;

    /* bindings */
    view.querySelector('#set-save').addEventListener('click', async () => {
      const theme = view.querySelector('#set-theme').value;
      let g = parseInt(view.querySelector('#set-goal').value, 10);
      if (isNaN(g) || g < 10) { SHQ.toast('Daily goal must be at least 10 minutes.', 'error'); return; }
      if (g > 900) g = 900;
      const autoVal = view.querySelector('#set-auto').checked;
      await SHQ.setSetting('theme', theme);
      await SHQ.setSetting('dailyGoalMinutes', g);
      await SHQ.setSetting('autoCompleteModules', autoVal);
      if (SHQ.applyTheme) SHQ.applyTheme();
      SHQ.toast('Preferences saved.', 'success');
      SHQ.rerender();
    });

    view.querySelector('#sem-new').addEventListener('click', () => openSemesterForm());
    view.querySelector('#sem-sample').addEventListener('click', async () => {
      const ok = await SHQ.confirmDialog({
        title: 'Load sample semester?',
        message: 'This adds an editable sample semester with the Dec 2026 examination schedule (Environmental Science, GHRE, Probability &amp; Statistics, Optics &amp; Optical Fibers, Electronic Devices &amp; Systems, Job Readiness, Blockchain, Quantum Computing), module checklists and initial study targets. Your existing data is not touched.',
        confirmLabel: 'Load sample semester', danger: false
      });
      if (!ok) return;
      try {
        await SHQ.seedSampleSemester();
        SHQ.toast('Sample semester loaded and set as active. Everything is editable.', 'success');
        location.hash = '#/dashboard';
        SHQ.rerender();
      } catch (err) { SHQ.toast('Could not load sample semester: ' + (err && err.message ? err.message : 'error'), 'error'); }
    });
    view.querySelectorAll('[data-sem-activate]').forEach(b => b.addEventListener('click', async () => {
      const s = SHQ.state.semesters.find(x => x.id === b.dataset.semActivate);
      if (!s) return;
      if (s.archived) { await SHQ.db.put('semesters', Object.assign({}, s, { archived: false })); await SHQ.db.loadAll(); }
      await SHQ.setSetting('activeSemesterId', s.id);
      await SHQ.setSetting('examModeSubjectId', null);
      SHQ.toast('Active semester: ' + s.name, 'success');
      location.hash = '#/dashboard';
      SHQ.rerender();
    }));
    view.querySelectorAll('[data-sem-toggle]').forEach(b => b.addEventListener('click', async () => {
      const s = SHQ.state.semesters.find(x => x.id === b.dataset.semToggle);
      if (!s) return;
      const ok = await SHQ.confirmDialog({
        title: s.archived ? 'Restore semester?' : 'Archive semester?',
        message: s.archived ? 'Restore <strong>' + SHQ.esc(s.name) + '</strong> to your semester list?' : 'Archive <strong>' + SHQ.esc(s.name) + '</strong>? Historical records stay saved. You can start a new semester without losing them.',
        confirmLabel: s.archived ? 'Restore' : 'Archive', danger: false
      });
      if (!ok) return;
      await SHQ.db.put('semesters', Object.assign({}, s, { archived: !s.archived }));
      await SHQ.db.loadAll();
      if (s.archived) {
        // It was archived before, so it is restored now: make it active.
        await SHQ.setSetting('activeSemesterId', s.id);
        await SHQ.setSetting('examModeSubjectId', null);
        SHQ.toast('Semester restored and set active.', 'success');
      } else {
        // It was active before, so it is archived now.
        if (SHQ.setting('activeSemesterId') === s.id) {
          const next = SHQ.state.semesters.find(x => !x.archived) || null;
          await SHQ.setSetting('activeSemesterId', next ? next.id : null);
          await SHQ.setSetting('examModeSubjectId', null);
        }
        SHQ.toast('Semester archived. Historical records are kept.', 'success');
      }
      SHQ.rerender();
    }));
    view.querySelectorAll('[data-sem-delete]').forEach(b => b.addEventListener('click', async () => {
      const s = SHQ.state.semesters.find(x => x.id === b.dataset.semDelete);
      if (!s) return;
      const ok = await SHQ.confirmDialog({
        title: 'Delete semester?',
        message: 'This permanently deletes <strong>' + SHQ.esc(s.name) + '</strong> and every subject, module, task, revision, exam, resource and study session in it. This cannot be undone.',
        confirmLabel: 'Delete semester', danger: true
      });
      if (!ok) return;
      await SHQ.deleteSemesterCascade(s.id);
      SHQ.toast('Semester deleted.', 'success');
      SHQ.rerender();
    }));

    view.querySelector('#data-export').addEventListener('click', () => exportBackup().catch(err => SHQ.toast('Export failed: ' + (err && err.message ? err.message : 'error'), 'error')));
    view.querySelector('#data-import-file').addEventListener('change', async (e) => {
      const file = e.target.files && e.target.files[0];
      e.target.value = '';
      if (!file) return;
      if (file.size > 20 * 1024 * 1024) { SHQ.toast('That file is too large (over 20 MB).', 'error'); return; }
      try {
        const json = await readFileAsJson(file);
        applyImportPayload(json);
      } catch (err) { SHQ.toast('Import failed: ' + (err && err.message ? err.message : 'not valid JSON'), 'error'); }
    });
    view.querySelector('#data-install').addEventListener('click', () => { if (SHQ.promptInstall) SHQ.promptInstall(); });
    view.querySelector('#data-reset').addEventListener('click', async () => {
      const ok = await SHQ.confirmDialog({
        title: 'Clear all data and reset the app?',
        message: 'This permanently deletes <strong>everything</strong> stored in this browser: all semesters, subjects, modules, tasks, checklist items, revisions, exams, resources, study sessions, activity and settings. This cannot be undone. Export a backup first.',
        confirmLabel: 'Delete everything', danger: true
      });
      if (!ok) return;
      const sure = await SHQ.confirmDialog({
        title: 'Last confirmation', message: 'Are you absolutely sure? All study data will be lost from this browser.', confirmLabel: 'Yes, clear everything', danger: true
      });
      if (!sure) return;
      try {
        await SHQ.db.replaceAllData({});
        await SHQ.db.loadAll();
        SHQ.closeModal();
        SHQ.toast('All data cleared. Starting fresh.', 'success');
        location.hash = '#/setup';
        SHQ.rerender();
      } catch (err) { SHQ.toast('Reset failed: ' + (err && err.message ? err.message : 'error'), 'error'); }
    });
  }

  /* ---------- semester form modal ---------- */
  function openSemesterForm() {
    const todayStr = d.today();
    const body = '<form id="sem-form"><div class="form-grid">' +
      '<div class="field span-2"><label for="sm-name">Semester name *</label><input class="input" id="sm-name" name="name" required maxlength="120" placeholder="e.g. Semester 1 — Dec 2026"></div>' +
      '<div class="field"><label for="sm-start">Start date</label><input class="input" id="sm-start" name="startDate" type="date" value="' + todayStr + '"></div>' +
      '<div class="field"><label for="sm-end">End date</label><input class="input" id="sm-end" name="endDate" type="date" value="' + d.addDays(todayStr, 120) + '"></div>' +
      '<div class="field"><label for="sm-goal">Daily study goal (minutes)</label><input class="input" id="sm-goal" name="goal" type="number" min="10" max="900" step="5" value="' + SHQ.esc(SHQ.setting('dailyGoalMinutes')) + '"></div>' +
      '</div><p class="tiny muted mt-2">After creating the semester you can add subjects, module counts and exam dates — or load the sample Dec 2026 schedule from Settings.</p>' +
      '<div class="modal-foot"><button type="button" class="btn" data-modal-close>Cancel</button><button type="submit" class="btn btn-primary">Create semester</button></div></form>';
    SHQ.openModal({
      title: 'New semester', wide: true, body: body,
      onOpen(el) {
        const form = el.querySelector('#sem-form');
        let busy = false;
        form.addEventListener('submit', async (e) => {
          e.preventDefault();
          if (busy) return;
          const name = form.elements.name.value.trim();
          const startDate = form.elements.startDate.value || todayStr;
          const endDate = form.elements.endDate.value || d.addDays(startDate, 120);
          let goal = parseInt(form.elements.goal.value, 10);
          if (!name) { SHQ.toast('Enter a semester name.', 'error'); return; }
          if (endDate < startDate) { SHQ.toast('End date must be on or after the start date.', 'error'); return; }
          if (isNaN(goal) || goal < 10) goal = 120;
          const btn = form.querySelector('button[type="submit"]');
          busy = true; btn.disabled = true;
          try {
            const sem = { id: SHQ.uid('sem'), name: name, startDate: startDate, endDate: endDate, archived: false, createdAt: SHQ.nowISO() };
            await SHQ.db.commit({
              put: [{ store: 'semesters', obj: sem }, { store: 'settings', obj: { key: 'activeSemesterId', value: sem.id } }]
            });
            if (goal) { await SHQ.db.commit({ put: [{ store: 'settings', obj: { key: 'dailyGoalMinutes', value: goal } }] }); }
            await SHQ.db.loadAll();
            SHQ.closeModal();
            SHQ.toast('Semester created. Add your first subject next.', 'success');
            if (location.hash === '#/setup' || location.hash === '') location.hash = '#/subjects'; else SHQ.rerender();
          } catch (err) {
            busy = false; btn.disabled = false;
            SHQ.toast('Could not create semester: ' + (err && err.message ? err.message : 'error'), 'error');
          }
        });
      }
    });
  }

  SHQ.settings = { render: render, openSemesterForm: openSemesterForm, exportBackup: exportBackup, validateBackup: validateBackup, openImport: applyImportPayload };
  SHQ.backup = { exportBackup: exportBackup, validateBackup: validateBackup };
})();
