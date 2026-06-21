/**
 * 猎鹰量化系统 - 筛选引擎
 * 全市场扫描 → 7因子评分 → TOP10排序
 */
const factors = require('./factors');
const { getLocalKline, getLocalSnapshot, getLocalFundFlow } = require('./eastmoney');
const { query, queryOne, insertBatch, execute } = require('../db/database');
const config = require('../../config');

/**
 * 对单只股票进行评分
 */
async function scoreStock(code) {
  const snapshot = getLocalSnapshot(code);
  if (!snapshot) return null;

  const klines = getLocalKline(code, 120);
  const hasKline = klines && klines.length >= 20;

  const fundFlows = getLocalFundFlow(code, 60);
  const allSnapshots = query('SELECT code, name, pct_change, amount, main_inflow, turnover FROM snapshot_daily');

  // 风控过滤（一票否决）
  const filterResult = factors.calcFilterFactor(snapshot, klines);
  if (!filterResult.pass) return null;

  // 趋势因子：需要K线，无K线用快照涨跌幅推测
  const trendResult = hasKline
    ? factors.calcTrendFactor(klines)
    : (() => {
        const pct = snapshot.pct_change || 0;
        if (pct >= 5) return { score: 8, reason: '日涨幅>5%，趋势强劲', detail: {} };
        if (pct >= 2) return { score: 6, reason: '日涨幅>2%，偏多趋势', detail: {} };
        if (pct >= 0) return { score: 4, reason: '价格稳定', detail: {} };
        return { score: 2, reason: '日跌，趋势偏弱', detail: {} };
      })();

  // 量能因子：用快照中的volume_ratio和换手率
  const volumeResult = hasKline
    ? factors.calcVolumeFactor(klines)
    : (() => {
        const vr = snapshot.volume_ratio || 0;
        const to = snapshot.turnover || 0;
        if (vr >= 2 && to >= 3) return { score: 10, reason: '量比>2且换手率高', detail: {} };
        if (vr >= 1.5) return { score: 8, reason: '量比>1.5，放量', detail: {} };
        if (vr >= 1) return { score: 5, reason: '量比正常', detail: {} };
        return { score: 2, reason: '缩量', detail: {} };
      })();

  // 资金因子
  const moneyResult = factors.calcMoneyFactor(snapshot, fundFlows);

  // 波动率因子：需要K线，无K线用振幅估算
  const volResult = hasKline
    ? factors.calcVolatilityFactor(klines)
    : (() => {
        const amp = snapshot.amplitude || 0;
        if (amp >= 7 && amp <= 15) return { score: 8, reason: '振幅适中，短线机会', detail: {} };
        if (amp >= 4) return { score: 6, reason: '有一定波动', detail: {} };
        return { score: 3, reason: '波动偏小', detail: {} };
      })();

  // 形态因子：需要K线
  const patternResult = hasKline
    ? factors.calcPatternFactor(klines)
    : { score: 3, reason: '无K线，默认基础分', detail: {} };

  // RPS因子
  const rpsResult = factors.calcRPSFactor(code, snapshot, allSnapshots);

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

  // 不满足最低分
  if (totalScore < config.screen.minScore) return null;

  const trade = factors.calcTradeAdvice(snapshot, klines, totalScore);

  return {
    code,
    name: snapshot.name,
    totalScore: totalScore.toFixed(2),
    scores,
    snapshot,
    trade
  };
}

/**
 * 全市场扫描并返回TOP N
 */
async function runScreen(date) {
  const screenDate = date || new Date().toISOString().slice(0, 10);

  // 获取所有候选股票
  const allCodes = query('SELECT code, name, pct_change, turnover, amount FROM snapshot_daily');
  console.log(`[Screen] 开始扫描 ${allCodes.length} 只股票...`);

  const results = [];
  let processed = 0;

  for (const stock of allCodes) {
    try {
      const result = await scoreStock(stock.code);
      if (result) {
        results.push(result);
      }
      processed++;
      if (processed % 50 === 0) {
        console.log(`[Screen] 进度: ${processed}/${allCodes.length}, 入选: ${results.length}`);
      }
    } catch (err) {
      // 单只股票失败跳过
    }
  }

  // 按综合评分排序
  results.sort((a, b) => parseFloat(b.totalScore) - parseFloat(a.totalScore));

  // 取TOP N
  const topN = results.slice(0, config.screen.topN);

  // 保存结果到数据库
  const saveRows = topN.map((r, i) => ({
    screen_date: screenDate,
    rank: i + 1,
    code: r.code,
    name: r.name,
    total_score: parseFloat(r.totalScore),
    trend_score: r.scores.trend.score,
    trend_reason: r.scores.trend.reason || '',
    volume_score: r.scores.volume.score,
    volume_reason: r.scores.volume.reason || '',
    money_score: r.scores.money.score,
    money_reason: r.scores.money.reason || '',
    vol_score: r.scores.volatility.score,
    vol_reason: r.scores.volatility.reason || '',
    pattern_score: r.scores.pattern.score,
    pattern_reason: r.scores.pattern.reason || '',
    rps_score: r.scores.rps.score,
    rps_reason: r.scores.rps.reason || '',
    buy_price: parseFloat(r.trade.buyPrice),
    stop_loss: parseFloat(r.trade.stopLoss),
    stop_profit1: parseFloat(r.trade.stopProfit1),
    stop_profit2: parseFloat(r.trade.stopProfit2),
    stop_profit3: parseFloat(r.trade.stopProfit3),
    buy_reason: r.trade.buyReason
  }));

  if (saveRows.length > 0) {
    // 删除当天旧结果
    execute('DELETE FROM screen_results WHERE screen_date = ?', [screenDate]);
    insertBatch('screen_results', saveRows);
  }

  console.log(`[Screen] 筛选完成, TOP${topN.length}:`);
  topN.forEach((r, i) => {
    console.log(`  #${i + 1} ${r.code} ${r.name} 评分:${r.totalScore} 买入:${r.trade.buyPrice} 止损:${r.trade.stopLoss}`);
  });

  return {
    date: screenDate,
    total: allCodes.length,
    candidates: results.length,
    top10: topN.map((r, i) => ({
      rank: i + 1,
      code: r.code,
      name: r.name,
      close: r.snapshot.close,
      pctChange: r.snapshot.pct_change,
      totalScore: parseFloat(r.totalScore),
      scores: {
        trend: { score: r.scores.trend.score, reason: r.scores.trend.reason },
        volume: { score: r.scores.volume.score, reason: r.scores.volume.reason },
        money: { score: r.scores.money.score, reason: r.scores.money.reason },
        volatility: { score: r.scores.volatility.score, reason: r.scores.volatility.reason },
        pattern: { score: r.scores.pattern.score, reason: r.scores.pattern.reason },
        rps: { score: r.scores.rps.score, reason: r.scores.rps.reason }
      },
      trade: {
        buyPrice: r.trade.buyPrice,
        stopLoss: r.trade.stopLoss,
        stopProfit1: r.trade.stopProfit1,
        stopProfit2: r.trade.stopProfit2,
        stopProfit3: r.trade.stopProfit3,
        buyReason: r.trade.buyReason
      }
    }))
  };
}

module.exports = { scoreStock, runScreen };
