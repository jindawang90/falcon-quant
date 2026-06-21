/**
 * 猎鹰量化系统 - 风控管理模块
 */

const config = require('../../config');
const { query, queryOne, execute } = require('../db/database');

/**
 * 计算市场环境（牛/熊/震荡）
 * 简化版：基于上证指数在MA60的位置判断
 */
function calcMarketSentiment() {
  // 获取上证指数K线
  const klines = query(
    'SELECT * FROM kline_daily WHERE code = ? ORDER BY trade_date ASC LIMIT 120',
    ['000001']
  );

  if (!klines || klines.length < 60) {
    return { status: 'neutral', label: '震荡市', maxPosition: 0.60, maxStocks: 5 };
  }

  const ma60 = klines.slice(-60).reduce((s, d) => s + d.close, 0) / 60;
  const current = klines[klines.length - 1].close;

  const deviation = (current - ma60) / ma60;

  // 计算MA60斜率
  const ma60_20d = klines.slice(-80, -60).reduce((s, d) => s + d.close, 0) / 20;
  const slopeUp = ma60 > ma60_20d;

  if (deviation > 0.03 && slopeUp) {
    return { status: 'bull', label: '牛市', maxPosition: 0.80, maxStocks: 8 };
  } else if (deviation < -0.03 && !slopeUp) {
    return { status: 'bear', label: '熊市', maxPosition: 0.30, maxStocks: 3 };
  } else {
    return { status: 'neutral', label: '震荡市', maxPosition: 0.60, maxStocks: 5 };
  }
}

/**
 * 计算单票仓位
 */
function calcPositionSize(totalCapital, score, atr, close) {
  const baseRatio = config.risk.basePosition;

  let ratio = baseRatio;
  if (score >= 8.5) ratio = baseRatio * 1.2;
  else if (score >= 7.5) ratio = baseRatio;
  else ratio = baseRatio * 0.7;

  if (close > 0 && atr > 0) {
    const dailyVol = atr / close;
    if (dailyVol > 0.05) ratio *= 0.7;
  }

  ratio = Math.min(ratio, config.risk.maxSinglePosition);

  return {
    ratio: (ratio * 100).toFixed(1) + '%',
    amount: Math.round(totalCapital * ratio),
    maxShares: close > 0 ? Math.floor((totalCapital * ratio) / (close * 100)) * 100 : 0
  };
}

/**
 * 检查回撤熔断状态
 */
function checkDrawdown(tradeLog) {
  if (!tradeLog || tradeLog.length === 0) {
    return { triggered: false, level: 'normal' };
  }

  const today = new Date().toISOString().slice(0, 10);
  const thisWeekStart = getWeekStart();
  const thisMonthStart = today.slice(0, 7) + '-01';

  // 计算各周期盈亏
  const dailyTrades = tradeLog.filter(t => t.sell_date === today);
  const weeklyTrades = tradeLog.filter(t => t.sell_date >= thisWeekStart);
  const monthlyTrades = tradeLog.filter(t => t.sell_date >= thisMonthStart);
  const allTrades = tradeLog;

  const dailyPnl = dailyTrades.reduce((s, t) => s + (t.pnl || 0), 0);
  const weeklyPnl = weeklyTrades.reduce((s, t) => s + (t.pnl || 0), 0);
  const monthlyPnl = monthlyTrades.reduce((s, t) => s + (t.pnl || 0), 0);
  const totalPnl = allTrades.reduce((s, t) => s + (t.pnl || 0), 0);

  // 假设初始资金100000
  const capital = 100000;

  const dd = config.risk.maxDrawdown;
  let triggered = false;
  let level = 'normal';

  if (Math.abs(dailyPnl) / capital > dd.daily) { triggered = true; level = 'daily'; }
  else if (Math.abs(weeklyPnl) / capital > dd.weekly) { triggered = true; level = 'weekly'; }
  else if (Math.abs(monthlyPnl) / capital > dd.monthly) { triggered = true; level = 'monthly'; }

  return {
    triggered,
    level,
    drawdowns: {
      daily: { pnl: dailyPnl.toFixed(2), limit: (capital * dd.daily).toFixed(2), pct: (Math.abs(dailyPnl) / capital * 100).toFixed(2) },
      weekly: { pnl: weeklyPnl.toFixed(2), limit: (capital * dd.weekly).toFixed(2), pct: (Math.abs(weeklyPnl) / capital * 100).toFixed(2) },
      monthly: { pnl: monthlyPnl.toFixed(2), limit: (capital * dd.monthly).toFixed(2), pct: (Math.abs(monthlyPnl) / capital * 100).toFixed(2) }
    }
  };
}

function getWeekStart() {
  const now = new Date();
  const day = now.getDay();
  const diff = day === 0 ? 6 : day - 1;
  const monday = new Date(now.getTime() - diff * 86400000);
  return monday.toISOString().slice(0, 10);
}

/**
 * 获取完整风控仪表盘数据
 */
function getDashboard() {
  const positions = query("SELECT * FROM positions WHERE status='holding'");
  const closedTrades = query("SELECT * FROM positions WHERE status='sold' ORDER BY sell_date DESC LIMIT 100");
  const blacklist = query("SELECT * FROM blacklist WHERE expire_date >= date('now')");
  const sentiment = calcMarketSentiment();
  const drawdown = checkDrawdown(closedTrades);

  // 计算当前持仓总市值
  const totalPositionValue = positions.reduce((sum, p) => {
    const snap = queryOne('SELECT close FROM snapshot_daily WHERE code = ?', [p.code]);
    return sum + (snap ? snap.close * p.quantity : p.buy_price * p.quantity);
  }, 0);

  return {
    sentiment,
    drawdown,
    positions: {
      count: positions.length,
      list: positions,
      totalValue: totalPositionValue.toFixed(2)
    },
    blacklist: {
      count: blacklist.length,
      list: blacklist
    },
    closedTrades: {
      count: closedTrades.length,
      totalPnl: closedTrades.reduce((s, t) => s + (t.pnl || 0), 0).toFixed(2),
      winRate: closedTrades.length > 0
        ? (closedTrades.filter(t => (t.pnl || 0) > 0).length / closedTrades.length * 100).toFixed(1) + '%'
        : 'N/A'
    }
  };
}

module.exports = { calcMarketSentiment, calcPositionSize, checkDrawdown, getDashboard };
