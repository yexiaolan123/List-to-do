const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');

const DB_PATH = path.join(__dirname, 'todos.db');
const RULES_PATH = path.join(__dirname, 'rules.json');
const PROJECTS_PATH = path.join(__dirname, 'projects.json');

let db;

function getDb() {
  if (!db) {
    db = new Database(DB_PATH);
    db.pragma('journal_mode = WAL');
    db.pragma('foreign_keys = ON');
    initSchema();
    seedIfEmpty();
  }
  return db;
}

function initSchema() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS tasks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      content TEXT NOT NULL,
      project TEXT NOT NULL DEFAULT 'other',
      quadrant TEXT NOT NULL DEFAULT 'q4',
      due_date TEXT DEFAULT NULL,
      remark TEXT DEFAULT '',
      done INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now','localtime')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
    )
  `);
  // 兼容旧数据库：如果 remark 列不存在则添加
  const cols = db.prepare("PRAGMA table_info(tasks)").all().map(c => c.name);
  if (!cols.includes('remark')) {
    db.exec("ALTER TABLE tasks ADD COLUMN remark TEXT DEFAULT ''");
  }
}

// 项目颜色配置（默认值，可被 projects.json 覆盖）
const DEFAULT_PROJECTS = {
  kangyang:  { name: '康养ERP切换',    color: '#ef4444' },
  fico:      { name: 'FICO方案审核',   color: '#f97316' },
  caiwu:     { name: '财务共享/档案',  color: '#eab308' },
  lingdao:   { name: '领导临时安排',   color: '#3b82f6' },
  lunwen:    { name: '审计硕士论文',   color: '#8b5cf6' },
  xuangu:    { name: 'A股选股器',      color: '#14b8a6' },
  other:     { name: '其他',           color: '#94a3b8' },
};

// 运行时项目配置缓存
let _projects = null;

function getProjects() {
  if (_projects) return _projects;
  try {
    if (fs.existsSync(PROJECTS_PATH)) {
      _projects = JSON.parse(fs.readFileSync(PROJECTS_PATH, 'utf-8'));
    } else {
      _projects = { ...DEFAULT_PROJECTS };
    }
  } catch (e) {
    _projects = { ...DEFAULT_PROJECTS };
  }
  return _projects;
}

function saveProjects(projects) {
  _projects = projects;
  fs.writeFileSync(PROJECTS_PATH, JSON.stringify(projects, null, 2), 'utf-8');
}

function addProject(key, name, color) {
  const projects = getProjects();
  projects[key] = { name, color };
  saveProjects(projects);
  return projects;
}

function updateProject(oldKey, newKey, name, color) {
  const projects = getProjects();
  if (oldKey !== newKey) {
    delete projects[oldKey];
  }
  projects[newKey] = { name, color };
  saveProjects(projects);
  return projects;
}

function deleteProject(key) {
  const projects = getProjects();
  delete projects[key];
  saveProjects(projects);
  return projects;
}

// 兼容：导出 getter
const PROJECTS = new Proxy({}, {
  get(_, prop) { return getProjects()[prop]; },
  ownKeys() { return Object.keys(getProjects()); },
  getOwnPropertyDescriptor(_, prop) { return { configurable: true, enumerable: true, value: getProjects()[prop] }; }
});

const QUADRANTS = {
  q1: { name: '重要·紧急',     color: '#ef4444', emoji: '🔴' },
  q2: { name: '重要·不紧急',   color: '#eab308', emoji: '🟡' },
  q3: { name: '紧急·不重要',   color: '#f97316', emoji: '🟠' },
  q4: { name: '不紧急·不重要', color: '#94a3b8', emoji: '⚪' },
};

function seedIfEmpty() {
  const count = db.prepare('SELECT COUNT(*) as cnt FROM tasks').get();
  if (count.cnt === 0) {
    const samples = [
      { content: '完成康养ERP需求文档评审', project: 'kangyang', quadrant: 'q1', due_date: '2026-06-08' },
      { content: '制定Q3季度OKR目标', project: 'kangyang', quadrant: 'q2', due_date: '2026-06-15' },
      { content: '回复财务部关于FICO方案的邮件', project: 'fico', quadrant: 'q1', due_date: '2026-06-07' },
      { content: '准备FICO方案汇报PPT', project: 'fico', quadrant: 'q2', due_date: '2026-06-20' },
      { content: '财务共享中心流程梳理', project: 'caiwu', quadrant: 'q2', due_date: '2026-06-18' },
      { content: '电子档案归档方案确认', project: 'caiwu', quadrant: 'q1', due_date: '2026-06-06' },
      { content: '领导要求整理上周会议纪要', project: 'lingdao', quadrant: 'q3', due_date: '2026-06-06' },
      { content: '预约下周一领导汇报时间', project: 'lingdao', quadrant: 'q1', due_date: '2026-06-09' },
      { content: '论文第三章文献综述撰写', project: 'lunwen', quadrant: 'q2', due_date: '2026-07-01' },
      { content: '导师反馈修改论文大纲', project: 'lunwen', quadrant: 'q1', due_date: '2026-06-10' },
      { content: '优化选股器多因子评分模型', project: 'xuangu', quadrant: 'q2', due_date: '2026-06-25' },
      { content: '修复回测模块日期选择Bug', project: 'xuangu', quadrant: 'q3', due_date: '2026-06-08' },
      { content: '整理工位桌面文件', project: 'other', quadrant: 'q4', due_date: null },
    ];
    const insert = db.prepare('INSERT INTO tasks (content, project, quadrant, due_date) VALUES (?, ?, ?, ?)');
    const insertMany = db.transaction((items) => {
      for (const item of items) {
        insert.run(item.content, item.project, item.quadrant, item.due_date);
      }
    });
    insertMany(samples);
  }
}

// === 数据操作 ===

function getAllTasks() {
  const db = getDb();
  return db.prepare('SELECT * FROM tasks ORDER BY created_at DESC').all();
}

function addTask(content, project, quadrant, dueDate) {
  const db = getDb();
  const result = db.prepare(
    'INSERT INTO tasks (content, project, quadrant, due_date) VALUES (?, ?, ?, ?)'
  ).run(content, project, quadrant, dueDate || null);
  return db.prepare('SELECT * FROM tasks WHERE id = ?').get(result.lastInsertRowid);
}

function toggleTask(id) {
  const db = getDb();
  const task = db.prepare('SELECT done FROM tasks WHERE id = ?').get(id);
  if (!task) return null;
  const newDone = task.done ? 0 : 1;
  db.prepare(
    "UPDATE tasks SET done = ?, updated_at = datetime('now','localtime') WHERE id = ?"
  ).run(newDone, id);
  return db.prepare('SELECT * FROM tasks WHERE id = ?').get(id);
}

function updateTask(id, fields) {
  const db = getDb();
  const task = db.prepare('SELECT * FROM tasks WHERE id = ?').get(id);
  if (!task) return null;
  const content = fields.content !== undefined ? fields.content : task.content;
  const project = fields.project !== undefined ? fields.project : task.project;
  const quadrant = fields.quadrant !== undefined ? fields.quadrant : task.quadrant;
  const dueDate = fields.due_date !== undefined ? fields.due_date : task.due_date;
  const remark = fields.remark !== undefined ? fields.remark : task.remark;
  db.prepare(
    "UPDATE tasks SET content=?, project=?, quadrant=?, due_date=?, remark=?, updated_at=datetime('now','localtime') WHERE id=?"
  ).run(content, project, quadrant, dueDate, remark, id);
  return db.prepare('SELECT * FROM tasks WHERE id = ?').get(id);
}

function deleteTask(id) {
  const db = getDb();
  db.prepare('DELETE FROM tasks WHERE id = ?').run(id);
  return { success: true };
}

function reclassifyTasks() {
  // 对未完成任务按关键词规则重新归类（仅重新归类项目，不改象限）
  const db = getDb();
  const pendingTasks = db.prepare('SELECT * FROM tasks WHERE done = 0').all();

  const updateStmt = db.prepare(
    "UPDATE tasks SET project=?, updated_at=datetime('now','localtime') WHERE id=?"
  );

  const reclassify = db.transaction(() => {
    for (const task of pendingTasks) {
      const matchedProject = detectProject(task.content);
      if (matchedProject !== task.project) {
        updateStmt.run(matchedProject, task.id);
      }
    }
  });

  reclassify();
  return getAllTasks();
}

function getStats() {
  const db = getDb();
  const all = db.prepare('SELECT * FROM tasks').all();

  const today = new Date().toISOString().slice(0, 10);
  const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);

  const total = all.length;
  const done = all.filter(t => t.done).length;
  const pending = total - done;

  // 逾期：未完成且截止日期早于今天
  const overdue = all.filter(t => !t.done && t.due_date && t.due_date < today).length;
  // 今天到期
  const todayDue = all.filter(t => !t.done && t.due_date === today).length;

  // 按象限统计
  const byQuadrant = {};
  for (const qk of Object.keys(QUADRANTS)) {
    const qTasks = all.filter(t => t.quadrant === qk);
    byQuadrant[qk] = {
      total: qTasks.length,
      done: qTasks.filter(t => t.done).length,
    };
  }

  // 按项目统计
  const byProject = {};
  for (const pk of Object.keys(PROJECTS)) {
    const pTasks = all.filter(t => t.project === pk);
    byProject[pk] = {
      total: pTasks.length,
      done: pTasks.filter(t => t.done).length,
    };
  }

  return { total, done, pending, overdue, todayDue, byQuadrant, byProject };
}

// 默认关键词规则
const DEFAULT_RULES = [
  { keywords: ['康养', 'ERP', '切换'], project: 'kangyang' },
  { keywords: ['FICO', '方案', '审核', '审批'], project: 'fico' },
  { keywords: ['财务', '共享', '档案', '报销'], project: 'caiwu' },
  { keywords: ['领导', '汇报', '会议纪要', '安排'], project: 'lingdao' },
  { keywords: ['论文', '导师', '文献', '答辩'], project: 'lunwen' },
  { keywords: ['选股', '回测', '因子', 'A股', '股票'], project: 'xuangu' },
];

// 默认象限关键词
const DEFAULT_QUADRANT_RULES = {
  urgent: ['紧急', '截止', '马上', '立刻', '立即', '今天', '明天', 'deadline', '逾期', '催促', '临时', '尽快', '快速'],
  important: ['重要', '关键', '核心', '必须', '需求', '评审', '汇报', '规划', '计划', '目标', 'OKR', '方案', '设计', '优化', '论文', '文献'],
};

// 从文件加载规则，不存在则创建默认
function loadRules() {
  try {
    if (fs.existsSync(RULES_PATH)) {
      const data = JSON.parse(fs.readFileSync(RULES_PATH, 'utf-8'));
      return {
        projectRules: data.projectRules || DEFAULT_RULES,
        quadrantRules: data.quadrantRules || DEFAULT_QUADRANT_RULES,
      };
    }
  } catch (e) { /* fall through */ }
  return { projectRules: DEFAULT_RULES, quadrantRules: DEFAULT_QUADRANT_RULES };
}

function saveRules(rules) {
  fs.writeFileSync(RULES_PATH, JSON.stringify(rules, null, 2), 'utf-8');
}

// 运行时规则缓存
let cachedRules = null;
function getRules() {
  if (!cachedRules) cachedRules = loadRules();
  return cachedRules;
}
function reloadRules() {
  cachedRules = loadRules();
  return cachedRules;
}

function detectProject(content) {
  const { projectRules } = getRules();
  for (const rule of projectRules) {
    if (rule.keywords.some(kw => content.includes(kw))) {
      return rule.project;
    }
  }
  return 'other';
}

function detectQuadrant(content) {
  const { quadrantRules } = getRules();
  const urgentPattern = new RegExp(quadrantRules.urgent.join('|'));
  const importantPattern = new RegExp(quadrantRules.important.join('|'));

  const hasUrgent = urgentPattern.test(content);
  const hasImportant = importantPattern.test(content);

  if (hasUrgent && hasImportant) return 'q1';
  if (hasUrgent && !hasImportant) return 'q3';
  if (!hasUrgent && hasImportant) return 'q2';
  return 'q4';
}

function batchImport(lines) {
  const db = getDb();
  const insert = db.prepare('INSERT INTO tasks (content, project, quadrant, due_date) VALUES (?, ?, ?, ?)');
  const importTx = db.transaction((items) => {
    for (const item of items) {
      if (item.content.trim()) {
        // 自动识别项目和象限，手动指定的优先
        const project = item.project || detectProject(item.content);
        const quadrant = item.quadrant || detectQuadrant(item.content);
        insert.run(item.content.trim(), project, quadrant, item.due_date || null);
      }
    }
  });
  importTx(lines);
  return { imported: lines.filter(l => l.content.trim()).length };
}

module.exports = {
  getAllTasks,
  addTask,
  toggleTask,
  updateTask,
  deleteTask,
  reclassifyTasks,
  getStats,
  batchImport,
  detectProject,
  detectQuadrant,
  getRules,
  saveRules,
  reloadRules,
  getProjects,
  saveProjects,
  addProject,
  updateProject,
  deleteProject,
  PROJECTS,
  QUADRANTS,
};
