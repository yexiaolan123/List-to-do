const express = require('express');
const path = require('path');
const db = require('./db');

const app = express();
const PORT = process.env.PORT || 3456;

app.use(express.json({ limit: '10mb' }));
app.use(express.static(path.join(__dirname, 'public')));

// === API 路由 ===

// 获取所有任务
app.get('/api/tasks', (req, res) => {
  try {
    const tasks = db.getAllTasks();
    res.json({ success: true, data: tasks });
  } catch (e) {
    res.status(500).json({ success: false, error: e.message });
  }
});

// 获取统计
app.get('/api/stats', (req, res) => {
  try {
    const stats = db.getStats();
    res.json({ success: true, data: stats });
  } catch (e) {
    res.status(500).json({ success: false, error: e.message });
  }
});

// 获取项目/象限配置
app.get('/api/config', (req, res) => {
  res.json({ success: true, data: { projects: db.getProjects(), quadrants: db.QUADRANTS } });
});

// 添加任务
app.post('/api/tasks', (req, res) => {
  try {
    const { content, project, quadrant, due_date } = req.body;
    if (!content || !content.trim()) {
      return res.status(400).json({ success: false, error: '任务内容不能为空' });
    }
    const task = db.addTask(
      content.trim(),
      project || 'other',
      quadrant || 'q4',
      due_date || null
    );
    res.json({ success: true, data: task });
  } catch (e) {
    res.status(500).json({ success: false, error: e.message });
  }
});

// 批量导入
app.post('/api/tasks/batch', (req, res) => {
  try {
    const { items } = req.body;
    if (!items || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ success: false, error: '导入数据不能为空' });
    }
    const result = db.batchImport(items);
    res.json({ success: true, data: result });
  } catch (e) {
    res.status(500).json({ success: false, error: e.message });
  }
});

// 切换完成状态
app.patch('/api/tasks/:id/toggle', (req, res) => {
  try {
    const task = db.toggleTask(Number(req.params.id));
    if (!task) {
      return res.status(404).json({ success: false, error: '任务不存在' });
    }
    res.json({ success: true, data: task });
  } catch (e) {
    res.status(500).json({ success: false, error: e.message });
  }
});

// 更新任务
app.put('/api/tasks/:id', (req, res) => {
  try {
    const task = db.updateTask(Number(req.params.id), req.body);
    if (!task) {
      return res.status(404).json({ success: false, error: '任务不存在' });
    }
    res.json({ success: true, data: task });
  } catch (e) {
    res.status(500).json({ success: false, error: e.message });
  }
});

// 删除任务
app.delete('/api/tasks/:id', (req, res) => {
  try {
    db.deleteTask(Number(req.params.id));
    res.json({ success: true });
  } catch (e) {
    res.status(500).json({ success: false, error: e.message });
  }
});

// 重新归类
app.post('/api/tasks/reclassify', (req, res) => {
  try {
    const tasks = db.reclassifyTasks();
    res.json({ success: true, data: tasks });
  } catch (e) {
    res.status(500).json({ success: false, error: e.message });
  }
});

// === 规则配置 API ===

// 获取关键词规则
app.get('/api/rules', (req, res) => {
  try {
    const rules = db.getRules();
    res.json({ success: true, data: rules });
  } catch (e) {
    res.status(500).json({ success: false, error: e.message });
  }
});

// 保存关键词规则
app.put('/api/rules', (req, res) => {
  try {
    const { projectRules, quadrantRules } = req.body;
    if (!projectRules || !quadrantRules) {
      return res.status(400).json({ success: false, error: 'projectRules 和 quadrantRules 不能为空' });
    }
    db.saveRules({ projectRules, quadrantRules });
    db.reloadRules();
    res.json({ success: true, data: db.getRules() });
  } catch (e) {
    res.status(500).json({ success: false, error: e.message });
  }
});

// 重置规则为默认值
app.post('/api/rules/reset', (req, res) => {
  try {
    const fs = require('fs');
    const RULES_PATH = require('path').join(__dirname, 'rules.json');
    if (fs.existsSync(RULES_PATH)) fs.unlinkSync(RULES_PATH);
    db.reloadRules();
    res.json({ success: true, data: db.getRules() });
  } catch (e) {
    res.status(500).json({ success: false, error: e.message });
  }
});

// === 项目配置 API ===

// 获取项目配置
app.get('/api/projects', (req, res) => {
  try {
    res.json({ success: true, data: db.getProjects() });
  } catch (e) {
    res.status(500).json({ success: false, error: e.message });
  }
});

// 保存项目配置（全量）
app.put('/api/projects', (req, res) => {
  try {
    const projects = req.body;
    if (!projects || typeof projects !== 'object') {
      return res.status(400).json({ success: false, error: '项目配置格式错误' });
    }
    db.saveProjects(projects);
    res.json({ success: true, data: db.getProjects() });
  } catch (e) {
    res.status(500).json({ success: false, error: e.message });
  }
});

// 新增项目
app.post('/api/projects', (req, res) => {
  try {
    const { key, name, color } = req.body;
    if (!key || !name || !color) {
      return res.status(400).json({ success: false, error: 'key、name、color 不能为空' });
    }
    const projects = db.addProject(key, name, color);
    res.json({ success: true, data: projects });
  } catch (e) {
    res.status(500).json({ success: false, error: e.message });
  }
});

// 更新项目
app.put('/api/projects/:key', (req, res) => {
  try {
    const oldKey = req.params.key;
    const { key, name, color } = req.body;
    if (!key || !name || !color) {
      return res.status(400).json({ success: false, error: 'key、name、color 不能为空' });
    }
    const projects = db.updateProject(oldKey, key, name, color);
    res.json({ success: true, data: projects });
  } catch (e) {
    res.status(500).json({ success: false, error: e.message });
  }
});

// 删除项目
app.delete('/api/projects/:key', (req, res) => {
  try {
    const key = req.params.key;
    if (key === 'other') {
      return res.status(400).json({ success: false, error: '默认项目"其他"不能删除' });
    }
    const projects = db.deleteProject(key);
    res.json({ success: true, data: projects });
  } catch (e) {
    res.status(500).json({ success: false, error: e.message });
  }
});

// === 导出 API ===
app.get('/api/export', (req, res) => {
  try {
    const format = req.query.format || 'csv';
    const status = req.query.status || 'all'; // all, pending, done
    let allTasks = db.getAllTasks();

    // 按状态过滤
    if (status === 'pending') allTasks = allTasks.filter(t => !t.done);
    else if (status === 'done') allTasks = allTasks.filter(t => t.done);

    const projects = db.getProjects();
    const quadrants = db.QUADRANTS;

    if (format === 'csv') {
      const BOM = '\uFEFF';
      const header = 'ID,内容,项目,项目名称,象限,象限名称,截止日期,备注,状态,创建时间,更新时间';
      const rows = allTasks.map(t => {
        const pName = (projects[t.project] || {}).name || t.project;
        const qInfo = quadrants[t.quadrant] || {};
        const qName = qInfo.emoji ? `${qInfo.emoji} ${qInfo.name}` : t.quadrant;
        const statusText = t.done ? '已完成' : '进行中';
        return [
          t.id,
          `"${String(t.content).replace(/"/g, '""')}"`,
          t.project,
          `"${pName.replace(/"/g, '""')}"`,
          t.quadrant,
          `"${qName.replace(/"/g, '""')}"`,
          t.due_date || '',
          `"${String(t.remark || '').replace(/"/g, '""')}"`,
          statusText,
          t.created_at,
          t.updated_at
        ].join(',');
      }).join('\n');
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename=todos_export_${new Date().toISOString().slice(0,10)}.csv`);
      res.send(BOM + header + '\n' + rows);
    } else if (format === 'json') {
      const exportData = allTasks.map(t => ({
        id: t.id,
        content: t.content,
        project_key: t.project,
        project_name: (projects[t.project] || {}).name || t.project,
        quadrant_key: t.quadrant,
        quadrant_name: ((quadrants[t.quadrant] || {}).emoji || '') + ' ' + ((quadrants[t.quadrant] || {}).name || t.quadrant),
        due_date: t.due_date || '',
        remark: t.remark || '',
        status: t.done ? '已完成' : '进行中',
        created_at: t.created_at,
        updated_at: t.updated_at
      }));
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename=todos_export_${new Date().toISOString().slice(0,10)}.json`);
      res.json({ success: true, data: exportData, exported_at: new Date().toISOString(), total: exportData.length });
    } else if (format === 'markdown') {
      const pending = allTasks.filter(t => !t.done);
      const done = allTasks.filter(t => t.done);
      let md = `# 📋 待办四象限导出\n\n导出时间：${new Date().toLocaleString('zh-CN')}\n\n`;
      md += `---\n\n## 📌 进行中（${pending.length} 条）\n\n`;
      if (pending.length === 0) {
        md += '_暂无进行中的待办_\n\n';
      } else {
        // 按象限分组
        for (const [qk, qInfo] of Object.entries(quadrants)) {
          const qTasks = pending.filter(t => t.quadrant === qk);
          if (qTasks.length === 0) continue;
          md += `### ${qInfo.emoji} ${qInfo.name}\n\n`;
          for (const t of qTasks) {
            const pName = (projects[t.project] || {}).name || t.project;
            md += `- [ ] ${t.content}  \`${pName}\``;
            if (t.due_date) md += `  📅 ${t.due_date}`;
            if (t.remark) md += `  📝 ${t.remark}`;
            md += '\n';
          }
          md += '\n';
        }
      }
      md += `---\n\n## ✅ 已完成（${done.length} 条）\n\n`;
      if (done.length === 0) {
        md += '_暂无已完成的待办_\n\n';
      } else {
        for (const t of done) {
          const pName = (projects[t.project] || {}).name || t.project;
          md += `- [x] ~~${t.content}~~  \`${pName}\``;
          if (t.due_date) md += `  📅 ${t.due_date}`;
          md += '\n';
        }
        md += '\n';
      }
      res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename=todos_export_${new Date().toISOString().slice(0,10)}.md`);
      res.send(md);
    } else {
      res.status(400).json({ success: false, error: '不支持的导出格式，支持 csv/json/markdown' });
    }
  } catch (e) {
    res.status(500).json({ success: false, error: e.message });
  }
});

// === 搜索 API ===
app.get('/api/search', (req, res) => {
  try {
    const q = (req.query.q || '').trim();
    if (!q) return res.json({ success: true, data: [] });
    const allTasks = db.getAllTasks();
    const lower = q.toLowerCase();
    const results = allTasks.filter(t =>
      t.content.toLowerCase().includes(lower) ||
      (t.remark && t.remark.toLowerCase().includes(lower)) ||
      (t.due_date && t.due_date.includes(q)) ||
      (db.getProjects()[t.project] && db.getProjects()[t.project].name.toLowerCase().includes(lower))
    );
    res.json({ success: true, data: results });
  } catch (e) {
    res.status(500).json({ success: false, error: e.message });
  }
});

// SPA fallback - 非 API 请求返回 index.html
app.use((req, res, next) => {
  if (req.path.startsWith('/api/')) return next();
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`📋 待办四象限服务已启动: http://localhost:${PORT}`);
});
