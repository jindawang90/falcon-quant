/**
 * 猎鹰量化系统 - API 调用层
 */
const API = {
  base: '/api',

  async get(url) {
    const res = await fetch(API.base + url);
    return res.json();
  },

  async post(url, data) {
    const res = await fetch(API.base + url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });
    return res.json();
  },

  async put(url, data) {
    const res = await fetch(API.base + url, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });
    return res.json();
  },

  async del(url) {
    const res = await fetch(API.base + url, { method: 'DELETE' });
    return res.json();
  },

  // 股票数据
  stock: {
    list: () => API.get('/stock/list'),
    kline: (code, period = 'daily', limit = 120) =>
      API.get(`/stock/kline/${code}?period=${period}&limit=${limit}`),
    detail: (code) => API.get(`/stock/detail/${code}`)
  },

  // 筛选
  screen: {
    top10: (date, refresh) =>
      API.get(`/screen/top10?date=${date || today()}&refresh=${refresh ? '1' : '0'}`),
    detail: (code, date) =>
      API.get(`/screen/detail/${code}?date=${date || today()}`),
    run: () => API.post('/screen/run'),
    refresh: () => API.post('/screen/refresh'),
    backtest: (code, start, end) =>
      API.get(`/screen/backtest/${code}?start=${start || '2025-06-01'}&end=${end || today()}`),
    sentiment: () => API.get('/screen/sentiment')
  },

  // 自选股
  watchlist: {
    list: () => API.get('/watchlist'),
    add: (code, name, notes) => API.post('/watchlist', { code, name, notes }),
    remove: (code) => API.del(`/watchlist/${code}`)
  },

  // 持仓
  portfolio: {
    list: () => API.get('/portfolio'),
    add: (data) => API.post('/portfolio', data),
    close: (id, data) => API.put(`/portfolio/${id}`, data)
  },

  // 风控
  risk: {
    dashboard: () => API.get('/risk/dashboard'),
    blacklist: () => API.get('/risk/blacklist')
  }
};
