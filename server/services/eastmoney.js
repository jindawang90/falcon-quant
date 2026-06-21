/**
 * 猎鹰量化系统 - 东方财富 API 数据获取模块
 * 纯 Node.js 实现，零 Python 依赖
 */

const config = require('../../config');
const { upsert, insertBatch, query, queryOne } = require('../db/database');

const EM = config.eastmoney;

// 通用请求函数（带重试）
async function fetchJSON(url, retries = 2) {
  for (let attempt = 0; attempt <= retries; attempt++) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    try {
      const response = await fetch(url, { signal: controller.signal });
      const text = await response.text();
      clearTimeout(timeout);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return JSON.parse(text);
    } catch (err) {
      clearTimeout(timeout);
      if (attempt < retries) {
        console.log(`[EM] 请求重试 ${attempt+1}/${retries}: ${url.substring(0,60)}...`);
        await new Promise(r => setTimeout(r, 1000));
        continue;
      }
      throw new Error(`请求失败: ${url.substring(0,80)} — ${err.message}`);
    }
  }
}

function buildURL(base, params) {
  const qs = Object.entries(params)
    .filter(([, v]) => v !== undefined && v !== null)
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
    .join('&');
  return `${base}?${qs}`;
}

/**
 * 获取全市场实时行情（主板，排除创业板/科创板）
 */
async function fetchAllStocks(market = 'all') {
  // fs=m:0+t:6,m:0+t:80 沪A + m:1+t:2,m:1+t:23 深A
  let fs = 'm:0+t:6,m:0+t:80,m:1+t:2,m:1+t:23';
  if (market === 'sh') fs = 'm:1+t:2,m:1+t:23';
  if (market === 'sz') fs = 'm:0+t:6,m:0+t:80';

  const url = buildURL(EM.spotApi, {
    pn: 1,
    pz: 5000,
    po: 1,
    np: 1,
    ut: 'bd1d9ddb04089700cf9c27f6f7426281',
    fltt: 2,
    invt: 2,
    fid: 'f3',
    fs: fs,
    fields: 'f2,f3,f4,f5,f6,f7,f8,f9,f10,f12,f14,f15,f16,f17,f18,f20,f21,f45,f62,f184,f66,f69,f72'
  });

  const data = await fetchJSON(url);
  if (!data || !data.data || !data.data.diff) {
    throw new Error('获取行情数据失败');
  }

  const stocks = [];
  for (const item of data.data.diff) {
    const code = item.f12;
    // 过滤创业板/科创板
    if (config.filters.excludePrefix.some(prefix => code.startsWith(prefix))) continue;
    // 过滤ST
    if (config.filters.excludeST && (item.f14 || '').includes('ST')) continue;

    stocks.push({
      code: code,
      name: item.f14 || '',
      close: item.f2 || 0,
      open: item.f17 || 0,
      high: item.f15 || 0,
      low: item.f16 || 0,
      pre_close: item.f18 || 0,
      pct_change: item.f3 || 0,
      volume: item.f5 || 0,
      amount: item.f6 || 0,
      turnover: item.f8 || 0,
      amplitude: item.f7 || 0,
      volume_ratio: item.f10 || 0,
      total_mv: item.f20 || 0,
      float_mv: item.f21 || 0,
      pe: item.f9 || 0,
      main_inflow: item.f62 || 0,
      updated_at: new Date().toISOString()
    });
  }

  console.log(`[EM] 获取行情数据: ${stocks.length} 只股票`);
  return stocks;
}

/**
 * 获取个股K线数据（腾讯财经API，更稳定）
 */
async function fetchKline(code, period = 'daily', count = 120) {
  const prefix = code.startsWith('6') ? 'sh' : 'sz';
  const symbol = `${prefix}${code}`;
  // 只支持日K，周K和分钟K暂不支持
  if (period !== 'daily') return [];

  try {
    const url = `https://web.ifzq.gtimg.cn/appstock/app/fqkline/get?param=${symbol},day,,,${count},qfq`;
    const resp = await fetch(url);
    const json = await resp.json();
    
    if (json.code !== 0 || !json.data || !json.data[symbol]) return [];
    
    const raw = json.data[symbol]['qfqday'] || json.data[symbol]['day'] || [];
    if (!raw.length) return [];

    const klines = [];
    for (const item of raw) {
      if (!Array.isArray(item) || item.length < 6) continue;
      klines.push({
        code,
        trade_date: item[0],
        open: parseFloat(item[1]) || 0,
        close: parseFloat(item[2]) || 0,
        high: parseFloat(item[3]) || 0,
        low: parseFloat(item[4]) || 0,
        volume: parseFloat(item[5]) || 0,
        amount: 0,
        amplitude: 0,
        pct_change: 0,
        turnover: 0
      });
    }
    return klines;
  } catch (err) {
    console.log(`[Kline] ${code} 获取失败: ${err.message}`);
    return [];
  }
}

/**
 * 获取个股资金流向
 */
async function fetchFundFlow(code, count = 60) {
  const market = code.startsWith('6') ? 1 : 0;
  const secid = `${market}.${code}`;

  const url = buildURL(EM.fundFlowApi, {
    secid,
    fields1: 'f1,f2,f3,f7',
    fields2: 'f51,f52,f53,f54,f55,f56,f57,f58,f59,f60,f61',
    lmt: count,
    klt: 1
  });

  try {
    const data = await fetchJSON(url);
    if (!data || !data.data || !data.data.klines) return [];

    const flows = [];
    for (const line of data.data.klines) {
      const parts = line.split(',');
      if (parts.length < 6) continue;
      flows.push({
        code,
        trade_date: parts[0].replace(/-/g, '-'),
        main_net_inflow: parseFloat(parts[1]) || 0,
        super_large_inflow: parseFloat(parts[3]) || 0,
        large_inflow: parseFloat(parts[5]) || 0,
        mid_inflow: parseFloat(parts[7]) || 0,
        small_inflow: parseFloat(parts[9]) || 0
      });
    }
    return flows;
  } catch (err) {
    return [];
  }
}

/**
 * 保存行情快照到数据库
 */
function saveSpotData(stocks) {
  if (stocks.length === 0) return;
  insertBatch('snapshot_daily', stocks);
  console.log(`[DB] 保存行情快照: ${stocks.length} 条`);
}

/**
 * 保存K线数据
 */
function saveKlineData(klines) {
  if (klines.length === 0) return;
  insertBatch('kline_daily', klines);
}

/**
 * 保存资金流向
 */
function saveFundFlowData(flows) {
  if (flows.length === 0) return;
  insertBatch('fund_flow', flows);
}

/**
 * 刷新状态追踪
 */
let refreshStatus = { running: false, progress: '', step: 0, totalSteps: 0 };
function getRefreshStatus() { return refreshStatus; }

/**
 * 获取热门板块（按涨幅排序前N个概念板块）
 */
async function fetchHotSectors(count = 5) {
  const url = buildURL(EM.spotApi, {
    pn: 1, pz: count, po: 1, np: 1,
    ut: 'bd1d9ddb04089700cf9c27f6f7426281',
    fltt: 2, invt: 2, fid: 'f3',
    fs: 'm:90+t:3',
    fields: 'f2,f3,f4,f12,f14,f104,f105,f128'
  });

  const data = await fetchJSON(url);
  if (!data || !data.data || !data.data.diff) {
    // 退回用概念板块
    const url2 = buildURL(EM.spotApi, {
      pn: 1, pz: count, po: 1, np: 1,
      ut: 'bd1d9ddb04089700cf9c27f6f7426281',
      fltt: 2, invt: 2, fid: 'f3',
      fs: 'm:90+t:2',
      fields: 'f2,f3,f4,f12,f14,f104,f105,f128'
    });
    const data2 = await fetchJSON(url2);
    if (!data2 || !data2.data || !data2.data.diff) return [];
    return data2.data.diff.map(s => ({
      code: s.f12, name: s.f14, pct: s.f3,
      upCount: s.f104, downCount: s.f105, leadStock: s.f128
    }));
  }

  return data.data.diff.map(s => ({
    code: s.f12, name: s.f14, pct: s.f3,
    upCount: s.f104, downCount: s.f105, leadStock: s.f128
  }));
}

/**
 * 获取板块成分股
 */
async function fetchSectorStocks(sectorCode) {
  // 板块代码格式: BKxxxx (东方财富)
  const url = buildURL(EM.spotApi, {
    pn: 1, pz: 500, po: 1, np: 1,
    ut: 'bd1d9ddb04089700cf9c27f6f7426281',
    fltt: 2, invt: 2, fid: 'f3',
    fs: `b:${sectorCode}+f:!50`,
    fields: 'f2,f3,f4,f5,f6,f7,f8,f9,f10,f12,f14,f15,f16,f17,f18,f20,f21,f45,f62,f184'
  });

  const data = await fetchJSON(url);
  if (!data || !data.data || !data.data.diff) return [];

  return data.data.diff.map(item => ({
    code: item.f12, name: item.f14 || '',
    close: item.f2 || 0, open: item.f17 || 0, high: item.f15 || 0, low: item.f16 || 0,
    pre_close: item.f18 || 0, pct_change: item.f3 || 0,
    volume: item.f5 || 0, amount: item.f6 || 0,
    turnover: item.f8 || 0, amplitude: item.f7 || 0,
    volume_ratio: item.f10 || 0,
    total_mv: item.f20 || 0, float_mv: item.f21 || 0,
    pe: item.f9 || 0, main_inflow: item.f62 || 0,
    updated_at: new Date().toISOString()
  }));
}

/**
 * 从腾讯API获取实时行情（批量）
 */
async function fetchTencentQuotes(codes) {
  if (!codes || codes.length === 0) return [];
  
  // 腾讯API format: qt.gtimg.cn/q=sh600519,sz000001
  const symbols = codes.map(c => (c.startsWith('6') ? 'sh' : 'sz') + c).join(',');
  const url = `https://qt.gtimg.cn/q=${symbols}`;
  
  try {
    const resp = await fetch(url);
    const buffer = await resp.arrayBuffer();
    const iconv = require('iconv-lite');
    const text = iconv.decode(Buffer.from(buffer), 'gbk');
    const stocks = [];
    // Parse: v_sh600519="1~name~code~price~..."
    const re = /v_s[hz](\d+)="([^"]*)"/g;
    let match;
    while ((match = re.exec(text)) !== null) {
      const code = match[1];
      const fields = match[2].split('~');
      if (fields.length < 40) continue;
      
      const price = parseFloat(fields[3]) || 0;
      if (price <= 0) continue; // 停牌或退市
      
      stocks.push({
        code,
        name: fields[1] || code,
        close: price,
        open: parseFloat(fields[5]) || 0,
        high: parseFloat(fields[33]) || 0,
        low: parseFloat(fields[34]) || 0,
        pre_close: parseFloat(fields[4]) || 0,
        pct_change: parseFloat(fields[32]) || 0,
        volume: parseFloat(fields[6]) || 0,
        amount: parseFloat(fields[37]) || 0,
        turnover: parseFloat(fields[38]) || 0,
        amplitude: parseFloat(fields[43]) || 0,
        volume_ratio: parseFloat(fields[49]) || 0,
        total_mv: parseFloat(fields[45]) || 0,
        float_mv: parseFloat(fields[44]) || 0,
        pe: parseFloat(fields[39]) || 0,
        main_inflow: parseFloat(fields[57]) || 0,
        updated_at: new Date().toISOString()
      });
    }
    return stocks;
  } catch (err) {
    console.log('[Tencent] 行情获取失败:', err.message);
    return [];
  }
}

/**
 * 腾讯API模式数据刷新（从候选股列表，全部走腾讯API）
 */
async function fullRefresh(progressCallback) {
  refreshStatus = { running: true, progress: '读取候选股列表...', step: 0, totalSteps: 4 };
  const log = (msg, step) => {
    console.log(`[Refresh] ${msg}`);
    refreshStatus.progress = msg;
    if (step !== undefined) refreshStatus.step = step;
    if (progressCallback) progressCallback(msg);
  };

  try {
    // Step 1: 读取候选股列表
    const fs = require('fs');
    const path = require('path');
    let candidateCodes = [];
    try {
      const candidateFile = path.join(__dirname, '../../data/candidates.json');
      const raw = JSON.parse(fs.readFileSync(candidateFile, 'utf-8'));
      candidateCodes = raw.filter(c => {
        const s = String(c);
        for (const p of config.filters.excludePrefix) {
          if (s.startsWith(p)) return false;
        }
        return true;
      });
      log(`读取候选股: ${candidateCodes.length} 只`, 1);
    } catch(e) {
      log('候选股列表读取失败，尝试全市场...', 1);
      try {
        const allStocks = await fetchAllStocks();
        if (allStocks && allStocks.length > 0) {
          saveSpotData(allStocks);
          log(`全市场行情: ${allStocks.length} 只`, 2);
          candidateCodes = allStocks.map(s => s.code);
        }
      } catch(e2) {
        log('全市场API也不可用', 1);
      }
    }

    if (candidateCodes.length === 0) {
      log('无候选股数据，请确保网络正常后重试');
      refreshStatus.running = false;
      return { sectors: ['无数据'], stockCount: 0 };
    }

    // Step 2: 从腾讯获取行情（分批，每批50只）
    refreshStatus.totalSteps = 3 + Math.ceil(candidateCodes.length / 50);
    const allStocks = [];
    for (let i = 0; i < candidateCodes.length; i += 50) {
      const batch = candidateCodes.slice(i, i + 50);
      const quotes = await fetchTencentQuotes(batch);
      for (const q of quotes) {
        if (!config.filters.excludePrefix.some(p => q.code.startsWith(p))) {
          allStocks.push(q);
        }
      }
      if (Math.floor(i / 50) % 3 === 0) {
        log(`行情: ${Math.min(i+50, candidateCodes.length)}/${candidateCodes.length}`, 2);
      }
      await new Promise(r => setTimeout(r, 200));
    }
    saveSpotData(allStocks);
    log(`行情快照: ${allStocks.length} 只`, 2);

    // Step 3: 获取K线（腾讯API，稳定）
    const klineLimit = Math.min(allStocks.length, config.screen.maxKlineStocks || 300);
    log(`正在获取 ${klineLimit} 只股票K线...`, 3);
    let klineCount = 0, klineErrors = 0;
    for (let i = 0; i < klineLimit; i++) {
      try {
        const klines = await fetchKline(allStocks[i].code, 'daily', 120);
        saveKlineData(klines);
        klineCount += klines.length;
        if ((i+1) % 30 === 0) log(`K线: ${i+1}/${klineLimit}`, 3);
        await new Promise(r => setTimeout(r, 80));
      } catch(err) {
        klineErrors++;
      }
    }
    log(`K线完成: ${klineCount}条, 失败${klineErrors}只`, 4);

    refreshStatus = { running: false, progress: '完成', step: 99, totalSteps: 99 };
    return { sectors: ['候选股池'], stockCount: allStocks.length };
  } catch (err) {
    refreshStatus.running = false;
    log(`刷新失败: ${err.message}`);
    throw err;
  }
}

/**
 * 全市场模式（回退方案）
 */
async function fullMarketRefresh(logFunc) {
  const log = logFunc || console.log;
  try {
    const stocks = await fetchAllStocks();
    saveSpotData(stocks);
    log(`全市场行情: ${stocks.length} 只`);

    const activeStocks = stocks.sort((a, b) => (b.amount || 0) - (a.amount || 0)).slice(0, 500);
    let klineCount = 0;
    for (let i = 0; i < activeStocks.length; i++) {
      try {
        const klines = await fetchKline(activeStocks[i].code, 'daily', 120);
        saveKlineData(klines);
        klineCount += klines.length;
        if ((i+1) % 50 === 0) log(`K线: ${i+1}/${activeStocks.length}`);
        await new Promise(r => setTimeout(r, 80));
      } catch(e) {}
    }
    log(`全市场K线完成: ${klineCount} 条`);
    return { sectors: ['全市场'], stockCount: stocks.length };
  } catch(e) {
    log(`全市场模式也失败了: ${e.message}，使用现有数据`);
    // 如果两个模式都失败，用DB里已有的数据
    const existingSnaps = query('SELECT COUNT(*) as cnt FROM snapshot_daily');
    log(`数据库中现有 ${existingSnaps[0]?.cnt || 0} 条行情数据`);
    return { sectors: ['现有数据'], stockCount: existingSnaps[0]?.cnt || 0 };
  }
}

/**
 * 获取本地缓存的K线数据（带日期格式化）
 */
function getLocalKline(code, limit = 120) {
  return query(
    'SELECT * FROM kline_daily WHERE code = ? ORDER BY trade_date ASC LIMIT ?',
    [code, limit]
  );
}

/**
 * 获取本地快照
 */
function getLocalSnapshot(code) {
  return queryOne('SELECT * FROM snapshot_daily WHERE code = ?', [code]);
}

/**
 * 获取本地资金流向
 */
function getLocalFundFlow(code, limit = 60) {
  return query(
    'SELECT * FROM fund_flow WHERE code = ? ORDER BY trade_date ASC LIMIT ?',
    [code, limit]
  );
}

module.exports = {
  fetchAllStocks,
  fetchKline,
  fetchFundFlow,
  fetchHotSectors,
  fetchSectorStocks,
  saveSpotData,
  saveKlineData,
  saveFundFlowData,
  fullRefresh,
  getRefreshStatus,
  getLocalKline,
  getLocalSnapshot,
  getLocalFundFlow
};
