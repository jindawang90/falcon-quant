/**
 * 风控路由 - 使用实际风控模块
 */
const express = require('express');
const router = express.Router();
const { query, execute } = require('../db/database');
const { getDashboard } = require('../services/riskManager');

// 获取风控仪表盘数据
router.get('/dashboard', (req, res) => {
  try {
    const data = getDashboard();
    res.json({ success: true, data });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 获取黑名单
router.get('/blacklist', (req, res) => {
  try {
    const rows = query('SELECT * FROM blacklist ORDER BY add_date DESC');
    res.json({ success: true, data: rows });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 添加黑名单
router.post('/blacklist', (req, res) => {
  const { code, name, reason } = req.body;
  try {
    const now = new Date();
    const expire = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
    execute(
      'INSERT OR REPLACE INTO blacklist (code, name, reason, add_date, expire_date) VALUES (?,?,?,?,?)',
      [code, name, reason, now.toISOString().slice(0, 10), expire.toISOString().slice(0, 10)]
    );
    res.json({ success: true, message: '已加入黑名单' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 删除黑名单
router.delete('/blacklist/:code', (req, res) => {
  try {
    execute('DELETE FROM blacklist WHERE code = ?', [req.params.code]);
    res.json({ success: true, message: '已移除黑名单' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
