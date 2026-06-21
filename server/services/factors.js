/**
 * 猎鹰量化系统 - 7因子计算引擎
 * 每个因子返回 { score: 0-10, reason: string }
 */

const config = require('../../config');

/**
 * 计算移动平均线
 */
function calcMA(data, field, period) {
  if (data.length < period) return null;
  const slice = data.slice(-period);
  const sum = slice.reduce((s, d) => s + (d[field] || 0), 0);
  return sum / period;
}

/**
 * 因子1: 趋势强度 (权重25%)
 * MA5/20/60 多头排列 + 斜率评估
 */
function calcTrendFactor(klineData) {
  if (!klineData || klineData.length < 60) {
    return { score: 0, reason: '数据不足60日', detail: {} };
  }

  const closes = klineData.map(d => d.close);
  const ma5 = calcMA(klineData, 'close', 5);
  const ma20 = calcMA(klineData, 'close', 20);
  const ma60 = calcMA(klineData, 'close', 60);

  if (!ma5 || !ma20 || !ma60) {
    return { score: 0, reason: '均线数据不足', detail: { ma5, ma20, ma60 } };
  }

  // MA5相对5天前的斜率
  const ma5_5d = closes.slice(-10, -5).reduce((s, v) => s + v, 0) / 5;
  const ma5Slope = ma5_5d > 0 ? (ma5 - ma5_5d) / ma5_5d * 100 : 0;

  // MA20相对20天前
  const ma20_20d = closes.slice(-40, -20).reduce((s, v) => s + v, 0) / 20;
  const ma20Slope = ma20_20d > 0 ? (ma20 - ma20_20d) / ma20_20d * 100 : 0;

  // MA60相对60天前
  const ma60Start = closes.slice(0, Math.min(60, closes.length - 60));
  const ma60_60d = ma60Start.length > 0 ? ma60Start.reduce((s, v) => s + v, 0) / ma60Start.length : ma60;
  const ma60Slope = ma60_60d > 0 ? (ma60 - ma60_60d) / ma60_60d * 100 : 0;

  // 加权斜率
  const weightedSlope = 0.5 * ma5Slope + 0.3 * ma20Slope + 0.2 * ma60Slope;

  // 评分
  let score;
  if (weightedSlope >= 5) score = 10;
  else if (weightedSlope >= 3) score = 8;
  else if (weightedSlope >= 1) score = 6;
  else if (weightedSlope >= -1) score = 3;
  else if (weightedSlope >= -3) score = 0;
  else score = -5;

  // 均线排列加分
  const isBullishAlign = ma5 > ma20 && ma20 > ma60;
  if (isBullishAlign && score >= 3) score = Math.min(10, score + 1);

  let reason = '';
  if (score >= 8) reason = '强势多头排列，均线发散向上';
  else if (score >= 6) reason = '偏多趋势，均线系统向好';
  else if (score >= 3) reason = '横盘整理，方向不明';
  else reason = '空头趋势，均线系统偏弱';

  return {
    score: Math.max(0, score),
    reason,
    detail: {
      ma5: ma5.toFixed(2), ma20: ma20.toFixed(2), ma60: ma60.toFixed(2),
      ma5Slope: ma5Slope.toFixed(2), ma20Slope: ma20Slope.toFixed(2), ma60Slope: ma60Slope.toFixed(2),
      weightedSlope: weightedSlope.toFixed(2),
      isBullishAlign
    }
  };
}

/**
 * 因子2: 量能爆发 (权重20%)
 * 当日量比 = 今日成交量 / 20日均量
 */
function calcVolumeFactor(klineData) {
  if (!klineData || klineData.length < 21) {
    return { score: 0, reason: '数据不足' };
  }

  const today = klineData[klineData.length - 1];
  const prev20 = klineData.slice(-21, -1);
  const avgVol20 = prev20.reduce((s, d) => s + (d.volume || 0), 0) / 20;

  if (avgVol20 === 0) return { score: 0, reason: '无成交数据' };

  const volRatio = today.volume / avgVol20;

  let score;
  if (volRatio >= 3.0) score = 10;
  else if (volRatio >= 2.0) score = 8;
  else if (volRatio >= 1.5) score = 6;
  else if (volRatio >= 1.0) score = 4;
  else if (volRatio >= 0.5) score = 2;
  else score = 0;

  let reason;
  if (score >= 10) reason = '巨量突破，资金大幅介入';
  else if (score >= 8) reason = '显著放量，市场关注度高';
  else if (score >= 6) reason = '温和放量，量能配合较好';
  else if (score >= 4) reason = '成交量正常水平';
  else reason = '缩量状态，动能不足';

  return {
    score,
    reason,
    detail: {
      todayVolume: today.volume,
      avgVol20: avgVol20.toFixed(0),
      volRatio: volRatio.toFixed(2)
    }
  };
}

/**
 * 因子3: 资金流向 (权重18%)
 * 基于 snapshot 中的主力净流入数据
 */
function calcMoneyFactor(snapshot, fundFlowData) {
  if (!snapshot) return { score: 0, reason: '无快照数据' };

  const amount = snapshot.amount || 0;
  const mainInflow = snapshot.main_inflow || 0;

  if (amount === 0) return { score: 0, reason: '无成交额数据' };

  const inflowRatio = mainInflow / amount * 100;

  let score;
  if (inflowRatio >= 10) score = 10;
  else if (inflowRatio >= 5) score = 8;
  else if (inflowRatio >= 2) score = 6;
  else if (inflowRatio >= 0) score = 4;
  else if (inflowRatio >= -2) score = 2;
  else score = 0;

  // 从资金流向表获取更详细数据
  let netInflow5d = 0;
  if (fundFlowData && fundFlowData.length > 0) {
    const recent5 = fundFlowData.slice(-5);
    netInflow5d = recent5.reduce((s, f) => s + (f.main_net_inflow || 0), 0);
  }

  let reason;
  if (score >= 8) reason = '主力大幅流入，资金面强势';
  else if (score >= 6) reason = '主力持续净流入';
  else if (score >= 4) reason = '主力小幅流入';
  else reason = '主力资金流出，谨慎对待';

  return {
    score,
    reason,
    detail: {
      mainInflow: mainInflow.toFixed(0),
      amount: amount.toFixed(0),
      inflowRatio: inflowRatio.toFixed(2),
      netInflow5d: netInflow5d.toFixed(0)
    }
  };
}

/**
 * 因子4: 波动率适应 (权重12%)
 * ATR(10) / ATR(30)
 */
function calcVolatilityFactor(klineData) {
  if (!klineData || klineData.length < 30) {
    return { score: 0, reason: '数据不足' };
  }

  function calcATR(data, period) {
    if (data.length < period + 1) return 0;
    let trSum = 0;
    const slice = data.slice(-period - 1);
    for (let i = 1; i < slice.length; i++) {
      const h = slice[i].high || slice[i].close;
      const l = slice[i].low || slice[i].close;
      const pc = slice[i - 1].close;
      const tr = Math.max(h - l, Math.abs(h - pc), Math.abs(l - pc));
      trSum += tr;
    }
    return trSum / period;
  }

  const atr10 = calcATR(klineData, 10);
  const atr30 = calcATR(klineData, 30);

  if (atr30 === 0) return { score: 0, reason: '波动率计算异常' };

  const volRatio = atr10 / atr30;

  let score;
  if (volRatio >= 1.3 && volRatio <= 1.8) score = 10;
  else if (volRatio >= 1.1 && volRatio < 1.3) score = 8;
  else if (volRatio >= 0.9 && volRatio < 1.1) score = 5;
  else if (volRatio >= 0.7 && volRatio < 0.9) score = 3;
  else if (volRatio > 1.8) score = 0;
  else score = 0;

  let reason;
  if (score >= 10) reason = '波动放大，短线交易良机';
  else if (score >= 8) reason = '波动率抬升，关注短线机会';
  else if (score >= 5) reason = '波动率平稳';
  else reason = '波动率不适宜短线交易';

  return {
    score,
    reason,
    detail: { atr10: atr10.toFixed(3), atr30: atr30.toFixed(3), ratio: volRatio.toFixed(3) }
  };
}

/**
 * 因子5: 形态突破 (权重10%)
 * 检测: 平台突破、均线金叉
 */
function calcPatternFactor(klineData) {
  if (!klineData || klineData.length < 21) {
    return { score: 0, reason: '数据不足' };
  }

  let patterns = [];
  let score = 0;

  const today = klineData[klineData.length - 1];
  const yesterday = klineData[klineData.length - 2];

  // 1. 检测20日平台突破: 今日收盘 > 过去20日（不含今日）最高价
  const prev20High = Math.max(...klineData.slice(-21, -1).map(d => d.high || d.close));
  const volRatio = today.volume / (klineData.slice(-21, -1).reduce((s, d) => s + d.volume, 0) / 20);

  if (today.close > prev20High && volRatio >= 1.5) {
    patterns.push('20日平台突破');
    score += 6;
  } else if (today.close > prev20High * 0.98 && volRatio >= 1.3) {
    patterns.push('接近突破20日高点');
    score += 3;
  }

  // 2. 检测5日平台突破: 突破5日最高价
  const prev5High = Math.max(...klineData.slice(-6, -1).map(d => d.high || d.close));
  if (today.close > prev5High && volRatio >= 1.2) {
    patterns.push('5日平台突破');
    score += 3;
  }

  // 3. 检测MA5上穿MA20金叉
  const ma5Today = calcMA(klineData, 'close', 5);
  const ma20Today = calcMA(klineData, 'close', 20);
  const ma5Yest = calcMA(klineData.slice(0, -1), 'close', 5);
  const ma20Yest = calcMA(klineData.slice(0, -1), 'close', 20);

  if (ma5Yest && ma20Yest && ma5Today && ma20Today) {
    if (ma5Yest <= ma20Yest && ma5Today > ma20Today) {
      patterns.push('MA5上穿MA20金叉');
      score += 4;
    }
  }

  // 4. 检测阳包阴
  if (yesterday && yesterday.pct_change < 0 && today.pct_change > 0 &&
      today.close > yesterday.open && today.open < yesterday.close) {
    patterns.push('阳包阴反转');
    score += 2;
  }

  score = Math.min(10, score);

  let reason = patterns.length > 0 ? patterns.join(' + ') : '无明显突破形态';

  return {
    score,
    reason,
    detail: { patterns, prev20High: prev20High.toFixed(2), prev5High: prev5High.toFixed(2) }
  };
}

/**
 * 因子6: 相对强弱RPS (权重10%)
 * 基于全市场涨幅排名
 */
function calcRPSFactor(code, snapshot, allSnapshots) {
  if (!snapshot || !allSnapshots || allSnapshots.length === 0) {
    return { score: 0, reason: '无对比数据' };
  }

  const total = allSnapshots.length;

  // 按涨跌幅排序
  const sorted = [...allSnapshots].sort((a, b) => (b.pct_change || 0) - (a.pct_change || 0));
  const rank = sorted.findIndex(s => s.code === code) + 1;

  if (rank === 0) return { score: 0, reason: '未在排名中找到' };

  const rps = (1 - rank / total) * 100;

  let score;
  if (rps >= 90) score = 10;
  else if (rps >= 80) score = 8;
  else if (rps >= 70) score = 6;
  else if (rps >= 60) score = 4;
  else if (rps >= 50) score = 2;
  else score = 0;

  let reason;
  if (score >= 8) reason = `全市场前${(100 - rps).toFixed(0)}%，强势股`;
  else if (score >= 6) reason = '相对强势，跑赢多数股票';
  else if (score >= 4) reason = '中等偏上';
  else reason = '相对弱势，排名靠后';

  return {
    score,
    reason,
    detail: { rank, total, rps: rps.toFixed(1), percentile: (100 - rps).toFixed(1) }
  };
}

/**
 * 因子7: 风控过滤 (一票否决制)
 */
function calcFilterFactor(snapshot, klineData) {
  const filters = config.filters;

  const reasons = [];

  // 检查创业板/科创板（已在上层过滤，这里做二次确认）
  if (filters.excludePrefix.some(p => (snapshot.code || '').startsWith(p))) {
    return { score: -100, reason: '排除创业板/科创板', pass: false };
  }

  // 检查ST
  if (filters.excludeST && (snapshot.name || '').includes('ST')) {
    return { score: -100, reason: '排除ST股票', pass: false };
  }

  // 检查成交额（日均）
  if (klineData && klineData.length >= 20) {
    const avgAmount20 = klineData.slice(-20).reduce((s, d) => s + (d.amount || 0), 0) / 20;
    // amount=0表示K线数据源不提供成交额，改用快照amount（已经是万元单位）
    const amount = avgAmount20 > 0 ? avgAmount20 : (snapshot.amount || 0) * 10000;
    if (amount < filters.minDailyAmount * 10000) {
      return { score: -100, reason: `日均成交额不足 ${filters.minDailyAmount}万元`, pass: false };
    }
  }

  // 检查换手率（当日）
  const turnover = snapshot.turnover || 0;
  if (turnover > filters.maxTurnover) {
    return { score: -100, reason: `换手率过高 ${turnover.toFixed(1)}%`, pass: false };
  }

  // 检查当日涨停
  if (snapshot.pct_change >= 9.8 && snapshot.high === snapshot.low) {
    return { score: -100, reason: '一字涨停无买入机会', pass: false };
  }

  return { score: 10, reason: '风控检查通过', pass: true };
}

/**
 * 计算综合评分
 */
function calcTotalScore(scores) {
  const w = config.screen.weights;
  return (
    w.trend * (scores.trend?.score || 0) +
    w.volume * (scores.volume?.score || 0) +
    w.money * (scores.money?.score || 0) +
    w.volatility * (scores.volatility?.score || 0) +
    w.pattern * (scores.pattern?.score || 0) +
    w.rps * (scores.rps?.score || 0) +
    w.filter * (scores.filter?.score || 0)
  );
}

/**
 * 生成买卖建议
 */
function calcTradeAdvice(snapshot, klineData, totalScore) {
  if (!snapshot || !klineData || klineData.length < 5) {
    return { buyPrice: 0, stopLoss: 0, stopProfit1: 0, stopProfit2: 0, stopProfit3: 0, buyReason: '' };
  }

  const close = snapshot.close;
  const ma5 = calcMA(klineData, 'close', 5) || close;
  const ma10 = calcMA(klineData, 'close', 10) || close;

  // 买入价: 回踩MA5买入（偏保守）
  let buyPrice = Math.min(ma5, close * 1.005);
  let buyReason = '';

  if (totalScore >= 8) {
    buyPrice = close; // 高评分：当前价即可介入
    buyReason = '高确定性标的，建议竞价后直接参与';
  } else if (totalScore >= 7) {
    buyPrice = close;
    buyReason = '中高确定性，建议回调至MA5附近买入';
  } else {
    buyPrice = ma5;
    buyReason = '建议等待回调至MA5附近介入';
  }

  // 止损价: 硬止损5%，或MA10
  const hardStop = close * (1 + config.risk.hardStopLoss);
  const techStop = ma10;
  const stopLoss = Math.max(hardStop, techStop);

  // 止盈价
  const sp = config.risk.stopProfit;
  const stopProfit1 = close * (1 + sp[0][1]);  // T+1: +3%
  const stopProfit2 = close * (1 + sp[1][1]);  // T+2~3: +5%
  const stopProfit3 = close * (1 + sp[2][1]);  // T+4~5: +8%

  return {
    buyPrice: buyPrice.toFixed(2),
    stopLoss: stopLoss.toFixed(2),
    stopProfit1: stopProfit1.toFixed(2),
    stopProfit2: stopProfit2.toFixed(2),
    stopProfit3: stopProfit3.toFixed(2),
    buyReason
  };
}

module.exports = {
  calcMA,
  calcTrendFactor,
  calcVolumeFactor,
  calcMoneyFactor,
  calcVolatilityFactor,
  calcPatternFactor,
  calcRPSFactor,
  calcFilterFactor,
  calcTotalScore,
  calcTradeAdvice
};
