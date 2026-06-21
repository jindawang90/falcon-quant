/**
 * 自选股路由
 */
const express = require('express');
const router = express.Router();
const { query, upsert, execute } = require('../db/database');

// 获取自选列表（含实时行情）
router.get('/', (req, res) => {
  try {
    const rows = query(`
      SELECT w.*, s.close, s.pct_change, s.volume, s.amount, s.turnover, s.main_inflow
      FROM watchlist w
      LEFT JOIN snapshot_daily s ON w.code = s.code
      ORDER BY w.add_date DESC
    `);
    res.json({ success: true, data: rows });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 添加自选
router.post('/', (req, res) => {
  try {
    const { code, name, notes } = req.body;
    upsert('watchlist', {
      code,
      name: name || code,
      add_date: new Date().toISOString().slice(0, 10),
      notes: notes || ''
    });
    res.json({ success: true, message: '已添加自选' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 删除自选
router.delete('/:code', (req, res) => {
  try {
    execute('DELETE FROM watchlist WHERE code = ?', [req.params.code]);
    res.json({ success: true, message: '已移除自选' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
