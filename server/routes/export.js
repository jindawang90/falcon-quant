/**
 * 导出路由 - CSV/Excel 导出
 */
const express = require('express');
const router = express.Router();
const { query } = require('../db/database');

// 导出CSV
router.get('/csv', (req, res) => {
  try {
    const { date } = req.query;
    const screenDate = date || new Date().toISOString().slice(0, 10);
    const rows = query(
      'SELECT * FROM screen_results WHERE screen_date = ? ORDER BY rank ASC',
      [screenDate]
    );

    const headers = ['排名', '代码', '名称', '综合评分', '趋势', '量能', '资金', '波动率', '形态', 'RPS', '建议买入价', '止损价', '止盈T+1', '止盈T+3', '止盈T+5', '买入理由'];
    let csv = '\uFEFF' + headers.join(',') + '\n';

    for (const r of rows) {
      csv += [
        r.rank, r.code, r.name, r.total_score, r.trend_score, r.volume_score,
        r.money_score, r.vol_score, r.pattern_score, r.rps_score,
        r.buy_price, r.stop_loss, r.stop_profit1, r.stop_profit2, r.stop_profit3,
        `"${(r.buy_reason || '').replace(/"/g, '""')}"`
      ].join(',') + '\n';
    }

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename=falcon_top10_${screenDate}.csv`);
    res.send(csv);
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 导出Excel（预留，需SheetJS支持）
router.get('/excel', (req, res) => {
  res.json({ success: false, error: 'Excel导出需要浏览器端SheetJS处理，请在前端使用导出按钮' });
});

module.exports = router;
