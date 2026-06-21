/**
 * 猎鹰量化系统 - 历史回测引擎
 */
const factors = require('./factors');
const { query } = require('../db/database');

/**
 * 单股回测
 * 在指定回溯期内，每日模拟打分并记录信号
 */
function backtestSingle(code, startDate, endDate) {
  const klines = query(
    'SELECT * FROM kline_daily WHERE code = ? AND trade_date >= ? AND trade_date <= ? ORDER BY trade_date ASC',
    [code, startDate, endDate]
  );

  if (!klines || klines.length < 60) {
    return { success: false, error: '回测数据不足' };
  }

  const allSnapshots = query('SELECT code, name, pct_change, amount, main_inflow, turnover FROM snapshot_daily');
  const trades = [];

  for (let i = 60; i < klines.length; i++) {
    const windowData = klines.slice(0, i + 1);
    const today = windowData[windowData.length - 1];

    // 模拟快照（用K线数据模拟）
    const mockSnapshot = {
      code,
      name: code,
      close: today.close,
      open: today.open,
      high: today.high,
      low: today.low,
      pre_close: windowData[windowData.length - 2]?.close || today.open,
      pct_change: today.pct_change || 0,
      volume: today.volume,
      amount: today.amount,
      turnover: today.turnover || 0,
      amplitude: today.amplitude || 0,
      volume_ratio: 0,
      total_mv: 0,
      float_mv: 0,
      pe: 0,
      main_inflow: 0
    };

    const trendResult = factors.calcTrendFactor(windowData);
    const volumeResult = factors.calcVolumeFactor(windowData);
    const moneyResult = factors.calcMoneyFactor(mockSnapshot, []);
    const volResult = factors.calcVolatilityFactor(windowData);
    const patternResult = factors.calcPatternFactor(windowData);
    const rpsResult = factors.calcRPSFactor(code, mockSnapshot, allSnapshots);
    const filterResult = factors.calcFilterFactor(mockSnapshot, windowData);

    if (!filterResult.pass) continue;

    const scores = {
      trend: trendResult,
      volume: volumeResult,
      money: moneyResult,
      volatility: volResult,
      pattern: patternResult,
      rps: rpsResult,
      filter: filterResult
    };

    const totalScore = factors.calcTotalScore(scores);

    if (totalScore >= 6.5) {
      // 模拟买入
      const buyPrice = today.close;
      let sellPrice = null;
      let sellDate = null;
      let pnlPct = null;
      let reason = '';

      // 模拟后续走势，寻找卖点
      for (let j = i + 1; j < Math.min(i + 10, klines.length); j++) {
        const future = klines[j];
        const pctFromBuy = (future.close - buyPrice) / buyPrice;

        // 止盈T+1: +3%
        if (j - i === 1 && pctFromBuy >= 0.03) {
          sellPrice = future.close;
          sellDate = future.trade_date;
          reason = 'T+1止盈(+3%)';
          break;
        }
        // 止盈T+3: +5%
        if (j - i <= 3 && pctFromBuy >= 0.05) {
          sellPrice = future.close;
          sellDate = future.trade_date;
          reason = 'T+3止盈(+5%)';
          break;
        }
        // 止盈T+5: +8%
        if (j - i <= 5 && pctFromBuy >= 0.08) {
          sellPrice = future.close;
          sellDate = future.trade_date;
          reason = 'T+5止盈(+8%)';
          break;
        }
        // 硬止损 -5%
        if (pctFromBuy <= -0.05) {
          sellPrice = future.close;
          sellDate = future.trade_date;
          reason = '硬止损(-5%)';
          break;
        }
        // 跌破MA10止损
        const ma10 = factors.calcMA(windowData.slice(0, j + 1), 'close', 10);
        if (ma10 && future.low < ma10) {
          sellPrice = future.close;
          sellDate = future.trade_date;
          reason = '跌破MA10止损';
          break;
        }
      }

      if (sellPrice) {
        pnlPct = ((sellPrice - buyPrice) / buyPrice * 100);
      }

      trades.push({
        date: today.trade_date,
        signal: 'BUY',
        buyPrice: buyPrice.toFixed(2),
        sellPrice: sellPrice ? sellPrice.toFixed(2) : null,
        sellDate,
        pnlPct: pnlPct ? pnlPct.toFixed(2) : null,
        reason: reason || '持仓中',
        totalScore: totalScore.toFixed(2)
      });

      // 跳到卖出后继续
      if (sellDate) {
        const sellIdx = klines.findIndex(k => k.trade_date === sellDate);
        if (sellIdx > i) i = sellIdx;
      }
    }
  }

  // 统计
  const closedTrades = trades.filter(t => t.sellPrice);
  const winTrades = closedTrades.filter(t => parseFloat(t.pnlPct) > 0);

  return {
    success: true,
    code,
    period: { start: startDate, end: endDate },
    stats: {
      totalSignals: trades.length,
      closedTrades: closedTrades.length,
      winTrades: winTrades.length,
      winRate: closedTrades.length > 0 ? (winTrades.length / closedTrades.length * 100).toFixed(1) + '%' : 'N/A',
      avgPnl: closedTrades.length > 0
        ? (closedTrades.reduce((s, t) => s + parseFloat(t.pnlPct), 0) / closedTrades.length).toFixed(2) + '%'
        : 'N/A',
      totalPnl: closedTrades.length > 0
        ? closedTrades.reduce((s, t) => s + parseFloat(t.pnlPct), 0).toFixed(2) + '%'
        : 'N/A',
      maxWin: closedTrades.length > 0
        ? Math.max(...closedTrades.map(t => parseFloat(t.pnlPct))).toFixed(2) + '%'
        : 'N/A',
      maxLoss: closedTrades.length > 0
        ? Math.min(...closedTrades.map(t => parseFloat(t.pnlPct))).toFixed(2) + '%'
        : 'N/A'
    },
    trades: trades.slice(-20) // 返回最近20条交易记录
  };
}

module.exports = { backtestSingle };
