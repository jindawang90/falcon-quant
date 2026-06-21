/**
 * 筛选/推荐路由 - 使用实际筛选引擎
 */
const express = require('express');
const router = express.Router();
const { query, queryOne } = require('../db/database');
const { runScreen } = require('../services/screener');
const { fullRefresh } = require('../services/eastmoney');
const { backtestSingle } = require('../services/backtest');

// 获取TOP10筛选结果
router.get('/top10', async (req, res) => {
  try {
    const { date, refresh } = req.query;
    const screenDate = date || new Date().toISOString().slice(0, 10);

    // 如果强制刷新或当天无数据
    if (refresh === '1') {
      res.json({ success: true, message: '正在刷新数据，请稍候再查询', refreshing: true });
      // 异步刷新
      fullRefresh().then(() => {
        runScreen(screenDate).then(() => {
          console.log('[Screen] 自动刷新+筛选完成');
        });
      }).catch(err => console.error('[Screen] 刷新失败:', err));
      return;
    }

    // 先查缓存
    let rows = query(
      'SELECT * FROM screen_results WHERE screen_date = ? ORDER BY rank ASC',
      [screenDate]
    );

    // 如果无缓存，执行实时筛选
    if (!rows || rows.length === 0) {
      const result = await runScreen(screenDate);
      return res.json({ success: true, data: result.top10 || [], date: screenDate, message: '实时筛选完成', mode: 'sector' });
    }

    // 缓存结果添加 scores + 行情数据供前端使用
    const enriched = rows.map(r => {
      const snap = queryOne('SELECT close, pct_change, amount FROM snapshot_daily WHERE code = ?', [r.code]);
      return {
        ...r,
        close: snap ? snap.close : 0,
        pctChange: snap ? snap.pct_change : 0,
        amount: snap ? snap.amount : 0,
        totalScore: r.total_score,
        buy_reason: r.buy_reason,
        trade: {
          buyPrice: r.buy_price,
          stopLoss: r.stop_loss,
          stopProfit1: r.stop_profit1,
          stopProfit2: r.stop_profit2,
          stopProfit3: r.stop_profit3,
          buyReason: r.buy_reason
        },
        scores: {
          trend: { score: r.trend_score || 0, reason: r.trend_reason || '综合评估' },
          volume: { score: r.volume_score || 0, reason: r.volume_reason || '综合评估' },
          money: { score: r.money_score || 0, reason: r.money_reason || '综合评估' },
          volatility: { score: r.vol_score || 0, reason: r.vol_reason || '综合评估' },
          pattern: { score: r.pattern_score || 0, reason: r.pattern_reason || '综合评估' },
          rps: { score: r.rps_score || 0, reason: r.rps_reason || '综合评估' }
        }
      };
    });

    res.json({ success: true, data: enriched, date: screenDate, mode: 'sector' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 获取个股详细评分
router.get('/detail/:code', (req, res) => {
  try {
    const { code } = req.params;
    const { date } = req.query;
    const screenDate = date || new Date().toISOString().slice(0, 10);
    const row = queryOne(
      'SELECT * FROM screen_results WHERE screen_date = ? AND code = ?',
      [screenDate, code]
    );
    if (!row) {
      return res.json({ success: false, error: '该股票当天未入选TOP10' });
    }
    res.json({ success: true, data: row });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 运行筛选（带进度反馈）
router.post('/run', async (req, res) => {
  try {
    const result = await runScreen();
    res.json({ success: true, data: result });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 强制刷新行情数据（热门板块模式）
router.post('/refresh', async (req, res) => {
  try {
    res.json({ success: true, message: '热门板块数据刷新已启动，约1-3分钟...', mode: 'sector' });
    const info = await fullRefresh();
    const result = await runScreen();
    console.log('[Screen] 刷新+筛选完成, 板块:', (info && info.sectors) ? info.sectors.join(', ') : '全市场');
  } catch (err) {
    console.error('[Screen] 刷新失败:', err);
  }
});

// 刷新进度查询
router.get('/refresh-status', (req, res) => {
  const { getRefreshStatus } = require('../services/eastmoney');
  res.json({ success: true, data: getRefreshStatus() });
});

// 历史回测
router.get('/backtest/:code', async (req, res) => {
  try {
    const { code } = req.params;
    const { start, end } = req.query;
    const startDate = start || '2025-06-01';
    const endDate = end || new Date().toISOString().slice(0, 10);
    const result = backtestSingle(code, startDate, endDate);
    res.json({ success: true, data: result });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 市场环境评估
router.get('/sentiment', (req, res) => {
  try {
    const { calcMarketSentiment } = require('../services/riskManager');
    const sentiment = calcMarketSentiment();
    res.json({ success: true, data: sentiment });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
