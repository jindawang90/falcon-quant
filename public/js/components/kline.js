/**
 * 猎鹰量化系统 - K线分析 Tab（v4 最简版）
 * 策略：直接在 load 里做所有事，不依赖异步初始化
 */
const Kline = {
  mainChart: null,
  volChart: null,
  indChart: null,

  init() {},
  onTabActivate() {
    if (this.mainChart) {
      try { this.mainChart.resize(); this.volChart.resize(); this.indChart.resize(); } catch(e) {}
    }
  },

  /** 核心：加载并渲染K线 */
  async tryLoad(code, period) {
    period = period || 'daily';
    code = (code || '').trim();
    if (!code) {
      alert('请输入股票代码');
      return;
    }

    // 先切换tab
    const tabKline = $('#tab-kline');
    if (tabKline) tabKline.classList.add('active');
    document.querySelectorAll('.tab-content').forEach(c => { if (c !== tabKline) c.classList.remove('active'); });
    document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
    const tabBtn = document.querySelector('.tab[data-tab="kline"]');
    if (tabBtn) tabBtn.classList.add('active');

    // 更新输入框
    const codeInput = $('#klineCode');
    if (codeInput) codeInput.value = code;

    // 等待DOM渲染
    await new Promise(r => setTimeout(r, 100));

    // 销毁旧图表
    try {
      if (this.mainChart) { this.mainChart.dispose(); this.mainChart = null; }
      if (this.volChart) { this.volChart.dispose(); this.volChart = null; }
      if (this.indChart) { this.indChart.dispose(); this.indChart = null; }
    } catch(e) {}

    // 清空容器
    const mainEl = $('#klineChart');
    const volEl = $('#volumeChart');
    const indEl = $('#indicatorChart');
    if (mainEl) mainEl.innerHTML = '';
    if (volEl) volEl.innerHTML = '';
    if (indEl) indEl.innerHTML = '';

    // 初始化图表
    if (!mainEl || mainEl.offsetWidth === 0) {
      alert('图表容器不可见，请先切换到K线分析Tab');
      return;
    }

    this.mainChart = echarts.init(mainEl, 'dark');
    this.volChart = echarts.init(volEl, 'dark');
    this.indChart = echarts.init(indEl, 'dark');

    // 获取数据
    setStatus('正在获取 ' + code + ' K线数据...');
    $('#klineStockName').textContent = '— 加载中...';

    let resp;
    try {
      resp = await API.stock.kline(code, period, 120);
    } catch(e) {
      setStatus('网络请求失败: ' + e.message);
      alert('网络请求失败: ' + e.message);
      return;
    }

    if (!resp || !resp.success || !resp.data || resp.data.length === 0) {
      setStatus('该股票暂无K线缓存数据');
      alert('该股票暂无缓存数据。请先在首页点击"刷新行情"从东方财富获取数据。');
      $('#klineStockName').textContent = '— 无数据';
      return;
    }

    this._doRender(resp.data, code);
    setStatus(code + ' K线图已就绪');
  },

  /** 兼容旧接口 */
  async load(code, period) {
    return this.tryLoad(code, period);
  },

  _doRender(data, code) {
    const dates = data.map(d => d.trade_date);
    const ohlc = data.map(d => [d.open, d.close, d.low, d.high]);
    const volumes = data.map(d => d.volume);
    const closes = data.map(d => d.close);

    const calcMA = (p) => {
      const r = [];
      for (let i = 0; i < closes.length; i++) {
        if (i < p - 1) { r.push(null); continue; }
        let s = 0; for (let j = 0; j < p; j++) s += closes[i - j];
        r.push(+(s / p).toFixed(2));
      }
      return r;
    };

    const ma5 = calcMA(5), ma10 = calcMA(10), ma20 = calcMA(20), ma60 = calcMA(60);

    const ema = (arr, p) => {
      const r = [], k = 2 / (p + 1);
      for (let i = 0; i < arr.length; i++) {
        r.push(i === 0 ? arr[i] : arr[i] * k + r[i-1] * (1 - k));
      }
      return r;
    };
    const ema12 = ema(closes, 12), ema26 = ema(closes, 26);
    const dif = ema12.map((v, i) => v - ema26[i]);
    const dea = ema(dif, 9);
    const macd = dif.map((v, i) => (v - dea[i]) * 2);

    const last = data.length - 1;
    $('#indClose').textContent = '现价: ' + fmtPrice(closes[last]);
    $('#indMa5').textContent = 'MA5: ' + (ma5[last] != null ? ma5[last] : '--');
    $('#indMa10').textContent = 'MA10: ' + (ma10[last] != null ? ma10[last] : '--');
    $('#indMa20').textContent = 'MA20: ' + (ma20[last] != null ? ma20[last] : '--');
    $('#indMa60').textContent = 'MA60: ' + (ma60[last] != null ? ma60[last] : '--');
    $('#klineStockName').textContent = '— ' + code;

    const up = '#f03a47', down = '#00b368';

    this.mainChart.setOption({
      tooltip: { trigger: 'axis', axisPointer: { type: 'cross' } },
      grid: { left: '8%', right: '3%', top: 20, bottom: 10 },
      xAxis: { type: 'category', data: dates, axisLabel: { color: '#8b949e' }, axisLine: { lineStyle: { color: '#30363d' } } },
      yAxis: { type: 'value', scale: true, splitLine: { lineStyle: { color: '#21262d' } }, axisLabel: { color: '#8b949e' } },
      series: [
        { name: 'K线', type: 'candlestick', data: ohlc, itemStyle: { color: up, color0: down, borderColor: up, borderColor0: down } },
        { name: 'MA5', type: 'line', data: ma5, smooth: true, lineStyle: { width: 1, color: '#f0c040' }, symbol: 'none' },
        { name: 'MA10', type: 'line', data: ma10, smooth: true, lineStyle: { width: 1, color: '#58a6ff' }, symbol: 'none' },
        { name: 'MA20', type: 'line', data: ma20, smooth: true, lineStyle: { width: 1.5, color: '#d29922' }, symbol: 'none' },
        { name: 'MA60', type: 'line', data: ma60, smooth: true, lineStyle: { width: 1, color: '#8b949e', type: 'dashed' }, symbol: 'none' }
      ]
    });

    this.volChart.setOption({
      tooltip: { trigger: 'axis' },
      grid: { left: '8%', right: '3%', top: 5, bottom: 5 },
      xAxis: { type: 'category', data: dates, axisLabel: { show: false } },
      yAxis: { type: 'value', axisLabel: { color: '#8b949e', fontSize: 10 }, splitLine: { lineStyle: { color: '#21262d' } } },
      series: [{ name: '成交量', type: 'bar', data: volumes.map((v, i) => ({ value: v, itemStyle: { color: i > 0 && closes[i] >= closes[i-1] ? up : down } })) }]
    });

    this.indChart.setOption({
      tooltip: { trigger: 'axis' },
      grid: { left: '8%', right: '3%', top: 5, bottom: 5 },
      xAxis: { type: 'category', data: dates, axisLabel: { color: '#8b949e', fontSize: 10 } },
      yAxis: { type: 'value', axisLabel: { color: '#8b949e', fontSize: 10 }, splitLine: { lineStyle: { color: '#21262d' } } },
      series: [
        { name: 'DIF', type: 'line', data: dif, smooth: true, lineStyle: { color: '#58a6ff', width: 1 }, symbol: 'none' },
        { name: 'DEA', type: 'line', data: dea, smooth: true, lineStyle: { color: '#d29922', width: 1 }, symbol: 'none' },
        { name: 'MACD', type: 'bar', data: macd.map(v => ({ value: v, itemStyle: { color: v >= 0 ? '#f03a4744' : '#00b36844' } })) }
      ]
    });

    this.mainChart.group = 'kg';
    this.volChart.group = 'kg';
    this.indChart.group = 'kg';
    echarts.connect('kg');
  }
};
