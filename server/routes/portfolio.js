/**
 * 持仓管理路由
 */
const express = require('express');
const router = express.Router();
const { query, upsert, execute } = require('../db/database');

// 获取持仓列表（含现价、盈亏）
router.get('/', (req, res) => {
  try {
    const rows = query(`
      SELECT p.*, s.close as current_price, s.pct_change
      FROM positions p
      LEFT JOIN snapshot_daily s ON p.code = s.code
      ORDER BY p.buy_date DESC
    `);
    // 计算盈亏百分比
    const enriched = rows.map(r => ({
      ...r,
      current_price: r.current_price || r.buy_price,
      pnl_pct: r.current_price ? ((r.current_price - r.buy_price) / r.buy_price * 100).toFixed(2) : null
    }));
    res.json({ success: true, data: enriched });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 添加持仓
router.post('/', (req, res) => {
  try {
    const { code, name, buy_date, buy_price, quantity, stop_loss, stop_profit } = req.body;
    upsert('positions', {
      code,
      name: name || code,
      buy_date,
      buy_price,
      quantity: quantity || 100,
      stop_loss: stop_loss || null,
      stop_profit: stop_profit || null,
      status: 'holding'
    });
    res.json({ success: true, message: '持仓已记录' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 平仓
router.put('/:id', (req, res) => {
  try {
    const { id } = req.params;
    const { sell_date, sell_price, pnl, pnl_pct } = req.body;
    execute(
      `UPDATE positions SET status='sold', sell_date=?, sell_price=?, pnl=?, pnl_pct=? WHERE id=?`,
      [sell_date, sell_price, pnl, pnl_pct, id]
    );
    res.json({ success: true, message: '已平仓' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
