/**
 * 股票数据路由 - 行情/K线/详情
 */
const express = require('express');
const router = express.Router();
const { query, queryOne } = require('../db/database');

// 获取全市场股票列表
router.get('/list', (req, res) => {
  try {
    const rows = query('SELECT * FROM snapshot_daily ORDER BY pct_change DESC');
    res.json({ success: true, data: rows, total: rows.length });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 获取个股K线数据
router.get('/kline/:code', (req, res) => {
  try {
    const { code } = req.params;
    const { period = 'daily', limit = 120 } = req.query;
    const rows = query(
      'SELECT * FROM kline_daily WHERE code = ? ORDER BY trade_date DESC LIMIT ?',
      [code, parseInt(limit)]
    );
    res.json({ success: true, data: rows.reverse() });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 获取个股详情（行情+资金+财务）
router.get('/detail/:code', (req, res) => {
  try {
    const { code } = req.params;
    const snapshot = queryOne('SELECT * FROM snapshot_daily WHERE code = ?', [code]);
    const fundFlow = query(
      'SELECT * FROM fund_flow WHERE code = ? ORDER BY trade_date DESC LIMIT 5',
      [code]
    );
    res.json({ success: true, data: { snapshot, fundFlow } });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
