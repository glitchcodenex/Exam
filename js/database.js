/* STUDY//HQ — IndexedDB database layer (local-first, no backend) */
(function () {
  'use strict';
  const SHQ = window.SHQ = window.SHQ || {};

  const DB_NAME = 'studyhq-db';
  const DB_VERSION = 1;
  const STORE_DEFS = {
    semesters: { keyPath: 'id' },
    subjects: { keyPath: 'id', indexes: ['semesterId'] },
    modules: { keyPath: 'id', indexes: ['subjectId'] },
    tasks: { keyPath: 'id', indexes: ['date', 'subjectId', 'moduleId'] },
    checklistItems: { keyPath: 'id', indexes: ['moduleId'] },
    studySessions: { keyPath: 'id', indexes: ['date', 'moduleId', 'taskId'] },
    revisions: { keyPath: 'id', indexes: ['moduleId'] },
    exams: { keyPath: 'id', indexes: ['subjectId'] },
    resources: { keyPath: 'id', indexes: ['subjectId', 'moduleId'] },
    dailyActivity: { keyPath: 'date' },
    settings: { keyPath: 'key' }
  };
  const STORE_NAMES = Object.keys(STORE_DEFS);
  SHQ.STORE_DEFS = STORE_DEFS;
  SHQ.STORE_NAMES = STORE_NAMES;
  SHQ.SCHEMA_VERSION = 1;
  SHQ.defaults = {
    dailyGoalMinutes: 120,
    autoCompleteModules: false,
    theme: 'system',
    activeSemesterId: null,
    examModeSubjectId: null
  };

  const DEFAULT_CHECKLIST = [
    'Read the complete module',
    'Understand the concepts',
    'Prepare descriptive answers',
    'Practise numerical problems, where applicable',
    'Review important questions',
    'Complete self-revision'
  ];
  const FINAL_CHECKLIST = [
    'Revise important questions',
    'Review weak modules',
    'Solve a previous year paper or sample paper',
    'Final glance at formulae, diagrams and notes'
  ];
  SHQ.DEFAULT_CHECKLIST = DEFAULT_CHECKLIST;

  /* ---------- dates ---------- */
  function pad(n) { return String(n).padStart(2, '0'); }
  function dateStr(d) {
    d = d || new Date();
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }
  function parseDate(s) {
    const p = String(s || '').split('-').map(Number);
    return new Date(p[0] || 1970, (p[1] || 1) - 1, p[2] || 1);
  }
  function addDays(s, n) {
    const d = parseDate(s);
    d.setDate(d.getDate() + n);
    return dateStr(d);
  }
  function today() { return dateStr(new Date()); }
  function daysBetween(a, b) {
    return Math.round((parseDate(b).getTime() - parseDate(a).getTime()) / 86400000);
  }
  SHQ.d = { pad, dateStr, parseDate, addDays, today, daysBetween };

  function uid(prefix) {
    return (prefix || 'id') + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }
  SHQ.uid = uid;
  function nowISO() { return new Date().toISOString(); }
  SHQ.nowISO = nowISO;

  /* ---------- low level ---------- */
  let dbPromise = null;
  function open() {
    if (dbPromise) return dbPromise;
    if (!('indexedDB' in window)) {
      return Promise.reject(new Error('IndexedDB is not available in this browser. STUDY//HQ needs it to store your data locally.'));
    }
    dbPromise = new Promise((resolve, reject) => {
      const r = indexedDB.open(DB_NAME, DB_VERSION);
      r.onupgradeneeded = () => {
        const db = r.result;
        STORE_NAMES.forEach(name => {
          if (db.objectStoreNames.contains(name)) return;
          const def = STORE_DEFS[name];
          const store = db.createObjectStore(name, { keyPath: def.keyPath });
          (def.indexes || []).forEach(idx => store.createIndex(idx, idx, { unique: false }));
        });
      };
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error || new Error('Could not open local database.'));
      r.onblocked = () => reject(new Error('The database is blocked by another tab. Close other STUDY//HQ tabs and try again.'));
    });
    return dbPromise;
  }
  function req(r) {
    return new Promise((res, rej) => {
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
  }
  function txDone(tx) {
    return new Promise((res, rej) => {
      tx.oncomplete = () => res();
      tx.onerror = () => rej(tx.error || new Error('Database transaction failed.'));
      tx.onabort = () => rej(tx.error || new Error('Database transaction was aborted.'));
    });
  }
  async function get(store, id) {
    const db = await open();
    return req(db.transaction(store).objectStore(store).get(id));
  }
  async function all(store) {
    const db = await open();
    return req(db.transaction(store).objectStore(store).getAll());
  }
  async function getAllBy(store, index, value) {
    const db = await open();
    return req(db.transaction(store).objectStore(store).index(index).getAll(value));
  }
  async function put(store, obj) {
    await commit({ put: [{ store, obj }] });
    return obj;
  }
  async function del(store, id) {
    await commit({ del: [{ store, id }] });
  }

  /* One transaction for related updates. ops = { put:[{store,obj}], del:[{store,id}], activity:{date,deltas} } */
  async function commit(ops) {
    const db = await open();
    const stores = new Set();
    (ops.put || []).forEach(p => stores.add(p.store));
    (ops.del || []).forEach(d => stores.add(d.store));
    if (ops.activity) stores.add('dailyActivity');
    if (!stores.size) return;
    const tx = db.transaction([...stores], 'readwrite');
    (ops.put || []).forEach(p => tx.objectStore(p.store).put(p.obj));
    (ops.del || []).forEach(d => tx.objectStore(d.store).delete(d.id));
    if (ops.activity) {
      const { date, deltas } = ops.activity;
      const store = tx.objectStore('dailyActivity');
      const getReq = store.get(date);
      getReq.onsuccess = () => {
        const rec = Object.assign(
          { date, minutes: 0, sessions: 0, tasksCompleted: 0, modulesCompleted: 0, revisionsCompleted: 0 },
          getReq.result || {}
        );
        Object.keys(deltas).forEach(k => { rec[k] = Math.max(0, (rec[k] || 0) + deltas[k]); });
        store.put(rec);
      };
    }
    await txDone(tx);
  }

  /* ---------- state ---------- */
  function emptyState() {
    return {
      semesters: [], subjects: [], modules: [], tasks: [], checklistItems: [],
      sessions: [], revisions: [], exams: [], resources: [], activity: {}, settings: {}
    };
  }
  SHQ.state = emptyState();

  async function loadAll() {
    const data = {};
    await Promise.all(STORE_NAMES.map(async name => { data[name] = await all(name); }));
    const settings = {};
    data.settings.forEach(s => { settings[s.key] = s.value; });
    const activity = {};
    data.dailyActivity.forEach(a => { activity[a.date] = a; });
    SHQ.state = {
      semesters: data.semesters,
      subjects: data.subjects,
      modules: data.modules,
      tasks: data.tasks,
      checklistItems: data.checklistItems,
      sessions: data.studySessions,
      revisions: data.revisions,
      exams: data.exams,
      resources: data.resources,
      activity: activity,
      settings: settings
    };
    return SHQ.state;
  }

  function setting(key) {
    const v = SHQ.state && SHQ.state.settings[key];
    return v === undefined || v === null ? SHQ.defaults[key] : v;
  }
  async function setSetting(key, value) {
    await put('settings', { key, value });
    SHQ.state.settings[key] = value;
  }

  /* ---------- getters ---------- */
  function activeSemester() {
    const id = setting('activeSemesterId');
    const list = SHQ.state.semesters;
    const found = list.find(x => x.id === id);
    if (found) return found;
    if (!id) return null;
    return list.find(x => !x.archived) || null;
  }
  function subjectsOf(semesterId, includeArchived) {
    return SHQ.state.subjects
      .filter(s => s.semesterId === semesterId && (includeArchived || !s.archived))
      .sort((a, b) => (a.examDate || '9999-12-31').localeCompare(b.examDate || '9999-12-31') || a.name.localeCompare(b.name));
  }
  function modulesOf(subjectId) {
    return SHQ.state.modules.filter(m => m.subjectId === subjectId).sort((a, b) => a.number - b.number);
  }
  function checklistOf(moduleId) {
    return SHQ.state.checklistItems.filter(c => c.moduleId === moduleId).sort((a, b) => a.order - b.order);
  }
  function revisionOf(moduleId, stage) {
    return SHQ.state.revisions.find(r => r.moduleId === moduleId && Number(r.stage) === Number(stage)) || null;
  }
  function examOf(subjectId) {
    return SHQ.state.exams.find(e => e.subjectId === subjectId) || null;
  }
  function subjectOf(id) { return SHQ.state.subjects.find(s => s.id === id) || null; }
  function moduleOf(id) { return SHQ.state.modules.find(m => m.id === id) || null; }
  function taskOf(id) { return SHQ.state.tasks.find(t => t.id === id) || null; }
  function resourcesOf(subjectId, moduleId) {
    return SHQ.state.resources.filter(r => r.subjectId === subjectId && (moduleId ? r.moduleId === moduleId : true));
  }
  function priorityRank(p) { return p === 'high' ? 0 : p === 'low' ? 2 : 1; }
  function tasksOn(date) {
    return SHQ.state.tasks.filter(t => t.date === date).sort((a, b) => priorityRank(a.priority) - priorityRank(b.priority) || (a.createdAt || '').localeCompare(b.createdAt || ''));
  }
  function activityFor(date) {
    return SHQ.state.activity[date] || { date: date, minutes: 0, sessions: 0, tasksCompleted: 0, modulesCompleted: 0, revisionsCompleted: 0 };
  }
  SHQ.get = {
    activeSemester, subjectsOf, modulesOf, checklistOf, revisionOf, examOf,
    subjectOf, moduleOf, taskOf, resourcesOf, tasksOn, activityFor, priorityRank
  };

  /* ---------- cascades ---------- */
  function collectSubjectOps(subjectId, ops) {
    const s = SHQ.state;
    const mods = s.modules.filter(m => m.subjectId === subjectId);
    const modIds = new Set(mods.map(m => m.id));
    ops.del.push({ store: 'subjects', id: subjectId });
    mods.forEach(m => ops.del.push({ store: 'modules', id: m.id }));
    s.checklistItems.filter(c => modIds.has(c.moduleId)).forEach(c => ops.del.push({ store: 'checklistItems', id: c.id }));
    s.tasks.filter(t => t.subjectId === subjectId || modIds.has(t.moduleId)).forEach(t => ops.del.push({ store: 'tasks', id: t.id }));
    s.revisions.filter(r => modIds.has(r.moduleId)).forEach(r => ops.del.push({ store: 'revisions', id: r.id }));
    s.exams.filter(e => e.subjectId === subjectId).forEach(e => ops.del.push({ store: 'exams', id: e.id }));
    s.resources.filter(r => r.subjectId === subjectId || modIds.has(r.moduleId)).forEach(r => ops.del.push({ store: 'resources', id: r.id }));
    s.sessions.filter(x => x.subjectId === subjectId || modIds.has(x.moduleId)).forEach(x => ops.del.push({ store: 'studySessions', id: x.id }));
  }
  async function deleteSubjectCascade(subjectId) {
    const ops = { del: [] };
    collectSubjectOps(subjectId, ops);
    await commit(ops);
    await loadAll();
  }
  async function deleteModuleCascade(moduleId) {
    const s = SHQ.state;
    const m = moduleOf(moduleId);
    const ops = { del: [{ store: 'modules', id: moduleId }] };
    s.checklistItems.filter(c => c.moduleId === moduleId).forEach(c => ops.del.push({ store: 'checklistItems', id: c.id }));
    s.tasks.filter(t => t.moduleId === moduleId).forEach(t => ops.del.push({ store: 'tasks', id: t.id }));
    s.revisions.filter(r => r.moduleId === moduleId).forEach(r => ops.del.push({ store: 'revisions', id: r.id }));
    s.resources.filter(r => r.moduleId === moduleId).forEach(r => ops.del.push({ store: 'resources', id: r.id }));
    s.sessions.filter(x => x.moduleId === moduleId).forEach(x => ops.del.push({ store: 'studySessions', id: x.id }));
    await commit(ops);
    if (m) {
      const subj = subjectOf(m.subjectId);
      if (subj) await put('subjects', Object.assign({}, subj, { moduleCount: Math.max(0, (subj.moduleCount || 1) - 1) }));
    }
    await loadAll();
  }
  async function deleteSemesterCascade(semesterId) {
    const s = SHQ.state;
    const ops = { del: [{ store: 'semesters', id: semesterId }] };
    s.subjects.filter(x => x.semesterId === semesterId).forEach(sub => collectSubjectOps(sub.id, ops));
    await commit(ops);
    if (setting('activeSemesterId') === semesterId) {
      const next = SHQ.state.semesters.find(x => x.id !== semesterId && !x.archived);
      await setSetting('activeSemesterId', next ? next.id : null);
    }
    await loadAll();
  }

  /* ---------- task helpers ---------- */
  async function markMissedTasks() {
    const t = today();
    const due = SHQ.state.tasks.filter(x => (x.status === 'pending' || x.status === 'in_progress' || x.status === 'rescheduled') && x.date < t);
    if (!due.length) return 0;
    await commit({ put: due.map(x => ({ store: 'tasks', obj: Object.assign({}, x, { status: 'missed', missedAt: nowISO() }) })) });
    await loadAll();
    return due.length;
  }

  /* ---------- record builders ---------- */
  function buildModule(subjectId, number, extra) {
    return Object.assign({
      id: uid('mod'),
      subjectId: subjectId,
      number: number,
      title: 'Module ' + number,
      description: '',
      status: 'pending',
      difficulty: 3,
      confidence: null,
      notes: '',
      importantQuestions: '',
      lastStudied: null,
      completedAt: null,
      createdAt: nowISO()
    }, extra || {});
  }
  function buildChecklist(moduleId) {
    return DEFAULT_CHECKLIST.map((label, i) => ({
      id: uid('chk'), moduleId: moduleId, label: label, done: false, order: i
    }));
  }
  function buildExam(subjectId, data) {
    return Object.assign({
      id: uid('exam'),
      subjectId: subjectId,
      date: '',
      time: '',
      venue: '',
      syllabus: '',
      status: 'not-started',
      importantQuestions: '',
      finalChecklist: FINAL_CHECKLIST.map((label, i) => ({ id: uid('fc'), label: label, done: false, order: i })),
      createdAt: nowISO()
    }, data || {});
  }
  function buildSubjectRecords(input) {
    // input: semesterId, name, code, moduleCount, prepTarget, examDate, examTime, venue, priority, color, notes
    const subjectId = uid('sub');
    const count = Math.max(0, parseInt(input.moduleCount, 10) || 0);
    const subject = {
      id: subjectId,
      semesterId: input.semesterId,
      name: input.name,
      code: input.code || '',
      moduleCount: count,
      prepTarget: Math.max(0, Math.min(count, parseInt(input.prepTarget, 10) || count)),
      examDate: input.examDate || '',
      examTime: input.examTime || '',
      venue: input.venue || '',
      priority: input.priority || 'medium',
      color: input.color || '#3f7d5c',
      notes: input.notes || '',
      archived: false,
      createdAt: nowISO()
    };
    const puts = [{ store: 'subjects', obj: subject }];
    for (let n = 1; n <= count; n++) {
      const m = buildModule(subjectId, n);
      puts.push({ store: 'modules', obj: m });
      buildChecklist(m.id).forEach(c => puts.push({ store: 'checklistItems', obj: c }));
    }
    if (input.examDate) {
      const exam = buildExam(subjectId, { date: input.examDate, time: input.examTime || '', venue: input.venue || '' });
      puts.push({ store: 'exams', obj: exam });
    }
    return { subject, puts };
  }

  /* ---------- sample semester (optional, editable, never forced) ---------- */
  async function seedSampleSemester() {
    const semId = uid('sem');
    const puts = [];
    const semester = {
      id: semId, name: 'Semester 1 — Dec 2026', startDate: '2026-12-01', endDate: '2027-01-15',
      archived: false, createdAt: nowISO(), sample: true
    };
    puts.push({ store: 'semesters', obj: semester });
    const rows = [
      ['Environmental Science', 'CUTM1674', 5, '2026-12-21', 5],
      ['Gender, Human Rights & Ethics', 'CUTM1014', 3, '2026-12-22', 3],
      ['Probability & Statistics', 'CUTM1005', 7, '2026-12-23', 6],
      ['Optics and Optical Fibers', 'CUTM1007', 7, '2026-12-24', 6],
      ['Electronic Devices & Systems', 'CUTM1046', 7, '2026-12-26', 6],
      ['Job Readiness', 'CUTM0001', 0, '2026-12-28', 0],
      ['Introduction to Blockchain', 'CUBD1091', 0, '2026-12-29', 0],
      ['Introduction to Quantum Computing', 'CUTM3079', 0, '2026-12-30', 0]
    ];
    const colors = ['#3f7d5c', '#4f6f9f', '#8a5a9e', '#a06a3b', '#3b7d8a', '#9a5b5b', '#5d7a3a', '#6b6f9c'];
    const startDay = today();
    const goal = Math.max(15, Number(setting('dailyGoalMinutes')) || 120);
    const sampleDuration = 30;
    const load = {};
    SHQ.state.tasks.forEach(t => {
      if (t.status !== 'completed' && t.status !== 'cancelled') load[t.date] = (load[t.date] || 0) + (Number(t.duration) || 0);
    });
    function pickDay(examDate) {
      const candidates = [];
      let day = startDay;
      while (day < examDate) { candidates.push(day); day = addDays(day, 1); }
      if (!candidates.length) candidates.push(startDay);
      let best = null, bestLoad = Infinity;
      for (let i = 0; i < candidates.length; i++) {
        const used = load[candidates[i]] || 0;
        if (used + sampleDuration <= goal) return candidates[i];
        if (used < bestLoad) { bestLoad = used; best = candidates[i]; }
      }
      return best;
    }
    rows.forEach((row, idx) => {
      const built = buildSubjectRecords({
        semesterId: semId, name: row[0], code: row[1], moduleCount: row[2],
        prepTarget: row[4], examDate: row[3], examTime: '', venue: '',
        priority: idx < 5 ? 'high' : 'medium', color: colors[idx % colors.length],
        notes: row[2] === 0 ? 'Module count not set yet. Edit this subject to configure modules.' : ''
      });
      built.puts.forEach(p => puts.push(p));
      const prep = row[4];
      if (prep > 0) {
        for (let n = 1; n <= prep; n++) {
          const assignDay = pickDay(row[3]);
          load[assignDay] = (load[assignDay] || 0) + sampleDuration;
          puts.push({
            store: 'tasks',
            obj: {
              id: uid('task'), subjectId: built.subject.id, moduleId: null, title: 'Study ' + row[0] + ' — Module ' + n,
              description: 'Initial learning target', date: assignDay, duration: sampleDuration,
              priority: n <= 2 ? 'high' : 'medium', status: 'pending', type: 'study',
              createdAt: nowISO(), completedAt: null, history: []
            }
          });
        }
      }
    });
    // link tasks to module IDs (module number parsed from title)
    const mods = puts.filter(p => p.store === 'modules').map(p => p.obj);
    puts.filter(p => p.store === 'tasks').forEach(p => {
      const m = /Module (\d+)$/.exec(p.obj.title);
      if (m) {
        const mod = mods.find(x => x.subjectId === p.obj.subjectId && x.number === Number(m[1]));
        if (mod) p.obj.moduleId = mod.id;
      }
    });
    puts.push({ store: 'settings', obj: { key: 'activeSemesterId', value: semId } });
    await commit({ put: puts });
    await loadAll();
    return semester;
  }

  /* ---------- raw import / export helpers ---------- */
  async function dumpAll() {
    const data = {};
    await Promise.all(STORE_NAMES.map(async name => { data[name] = await all(name); }));
    return data;
  }
  async function replaceAllData(data) {
    const db = await open();
    const tx = db.transaction(STORE_NAMES, 'readwrite');
    STORE_NAMES.forEach(name => {
      tx.objectStore(name).clear();
      (data[name] || []).forEach(rec => tx.objectStore(name).put(rec));
    });
    await txDone(tx);
    await loadAll();
  }

  Object.assign(SHQ, {
    db: { open, get, all, getAllBy, put, del, commit, loadAll, replaceAllData, dumpAll, markMissedTasks },
    setting, setSetting,
    deleteSubjectCascade, deleteModuleCascade, deleteSemesterCascade,
    buildModule, buildChecklist, buildExam, buildSubjectRecords, seedSampleSemester
  });
})();
