/**
 * 猎鹰量化系统 - 全局配置
 */
module.exports = {
  // 服务器配置
  server: {
    port: 3456,
    host: '0.0.0.0'
  },

  // 东方财富 API 配置
  eastmoney: {
    // 全市场实时行情
    spotApi: 'https://push2.eastmoney.com/api/qt/clist/get',
    // K线历史数据
    klineApi: 'https://push2his.eastmoney.com/api/qt/stock/kline/get',
    // 资金流向
    fundFlowApi: 'https://push2.eastmoney.com/api/qt/stock/fflow/kline/get',
    // 财务数据
    financeApi: 'https://datacenter.eastmoney.com/api/data/v1/get'
  },

  // 筛选参数（可调）
  screen: {
    // 因子权重
    weights: {
      trend: 0.25,      // 趋势强度
      volume: 0.20,     // 量能爆发
      money: 0.18,      // 资金流向
      volatility: 0.12, // 波动率适应
      pattern: 0.10,    // 形态突破
      rps: 0.10,        // 相对强弱
      filter: 0.05      // 风控过滤
    },
    // 入选最低分
    minScore: 6.5,
    // TOP N
    topN: 10,
    // 热门板块模式
    topNSectors: 5,        // 取前N个热门板块
    maxKlineStocks: 300    // 最多拉多少只股票的K线
  },

  // 风控参数
  risk: {
    // 单票最大仓位
    maxSinglePosition: 0.20,
    // 基础仓位
    basePosition: 0.10,
    // 硬止损比例
    hardStopLoss: -0.05,
    // 止盈阶梯 [天数, 比例]
    stopProfit: [
      [1, 0.03],
      [3, 0.05],
      [5, 0.08],
      [10, 0.10]
    ],
    // 时间止损
    timeStopDays3: 3,   // 3天未盈利减半仓
    timeStopDays5: 5,   // 5天未盈利清仓
    // 最大回撤级别
    maxDrawdown: {
      daily: 0.02,
      weekly: 0.05,
      monthly: 0.10,
      total: 0.20
    },
    // 黑名单有效期(天)
    blacklistExpire: 30
  },

  // 风控过滤条件
  filters: {
    // 排除代码前缀
    excludePrefix: ['300', '301', '688', '920', '830', '831', '832', '833', '834', '835', '836', '837', '838', '839'],
    // 排除ST
    excludeST: true,
    // 最小上市天数
    minListDays: 60,
    // 最小日均成交额(万元)
    minDailyAmount: 5000,
    // 最大换手率
    maxTurnover: 25,
    // 连续亏损过滤
    excludeLoss: true
  },

  // 数据缓存
  cache: {
    // K线缓存天数
    klineDays: 120,
    // 资金流向缓存天数
    fundFlowDays: 60
  },

  // 数据库
  db: {
    path: './data/stock.db'
  }
};
