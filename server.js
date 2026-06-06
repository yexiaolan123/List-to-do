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
  res.json({ success: true, data: { projects: db.PROJECTS, quadrants: db.QUADRANTS } });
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

// SPA fallback - 非 API 请求返回 index.html
app.use((req, res, next) => {
  if (req.path.startsWith('/api/')) return next();
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`📋 待办四象限服务已启动: http://localhost:${PORT}`);
});
