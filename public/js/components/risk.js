/**
 * 猎鹰量化系统 - 风控面板 Tab
 */
const Risk = {
  gaugeChart: null,

  async init() {
    // 延迟初始化：图表在 Tab 激活时才创建（避免隐藏容器导致 echarts 失败）
  },

  async onTabActivate() {
    if (!this.gaugeChart) {
      const el = $('#riskGauge');
      if (el && el.offsetWidth > 0) {
        this.gaugeChart = echarts.init(el, 'dark');
        window.addEventListener('resize', () => { try { this.gaugeChart?.resize(); } catch(e) {} });
      }
    } else {
      try { this.gaugeChart.resize(); } catch(e) {}
    }
    await this.load();
  },

  async load() {
    if (!this.gaugeChart) {
      const el = $('#riskGauge');
      if (el && el.offsetWidth > 0) {
        this.gaugeChart = echarts.init(el, 'dark');
      } else {
        return;
      }
    }
    try {
      const resp = await API.risk.dashboard();
      if (!resp.success) return;
      this.render(resp.data);
    } catch (err) {}
  },

  render(data) {
    if (!this.gaugeChart || this.gaugeChart.isDisposed()) return;
    if (!data) return;

    const { positions, sentiment, drawdown, blacklist, closedTrades } = data;
    const posPct = positions && positions.list && positions.list.length > 0
      ? Math.min(100, (positions.list.length / (sentiment ? sentiment.maxStocks : 5) * 100))
      : 0;

    this.gaugeChart.setOption({
      series: [{
        type: 'gauge', startAngle: 210, endAngle: -30, min: 0, max: 100,
        pointer: { show: true, length: '70%', width: 6 },
        progress: { show: true, width: 14, itemStyle: { color: { type: 'linear', x: 0, y: 0, x2: 1, y2: 0, colorStops: [{ offset: 0, color: '#3fb950' }, { offset: 0.6, color: '#d29922' }, { offset: 1, color: '#f85149' }] } } },
        axisLine: { lineStyle: { width: 14, color: [[0.5, '#21262d'], [1, '#21262d']] } },
        axisTick: { show: false }, splitLine: { show: false }, axisLabel: { show: false },
        detail: { valueAnimation: true, fontSize: 24, fontWeight: 'bold', color: '#e6edf3', offsetCenter: [0, '70%'], formatter: '{value}%' },
        title: { offsetCenter: [0, '90%'], color: '#8b949e', fontSize: 12 },
        data: [{ value: posPct.toFixed(0), name: '持仓比例' }]
      }]
    });

    const pnlEl = $('#pnlStats');
    if (pnlEl) {
      pnlEl.innerHTML = [
        ['持仓股票', (positions ? positions.count : 0) + '只'],
        ['持仓市值', positions ? fmtAmount(parseFloat(positions.totalValue || 0)) : '--'],
        ['历史胜率', closedTrades ? closedTrades.winRate : 'N/A'],
        ['累计盈亏', closedTrades ? closedTrades.totalPnl : 'N/A'],
        ['市场环境', sentiment ? sentiment.label : '--'],
        ['最大持仓', (sentiment ? sentiment.maxStocks : 0) + '只 / ' + (sentiment ? sentiment.maxPosition * 100 : 0) + '%']
      ].map(([l, v]) => '<div class="stat-item"><div class="stat-label">'+l+'</div><div class="stat-value" style="font-size:14px">'+v+'</div></div>').join('');
    }

    const ddEl = $('#drawdownBars');
    if (ddEl && drawdown && drawdown.drawdowns) {
      const dds = drawdown.drawdowns;
      ddEl.innerHTML = ['daily', 'weekly', 'monthly'].map(k => {
        const d = dds[k]; const pct = parseFloat(d.pct || 0);
        const color = pct > 80 ? 'var(--color-danger)' : pct > 50 ? 'var(--color-warning)' : '#3fb950';
        return '<div class="dd-row"><span class="dd-label">'+(k==='daily'?'日':k==='weekly'?'周':'月')+'</span><div class="dd-track"><div class="dd-fill" style="width:'+Math.min(pct,100)+'%;background:'+color+'"></div></div><span class="dd-value">'+(d.pnl||'--')+' / '+fmtAmount(parseFloat(d.limit||0))+'</span></div>';
      }).join('');
      if (drawdown.triggered) {
        ddEl.insertAdjacentHTML('beforeend', '<p style="color:var(--color-danger);font-size:12px;margin-top:8px;">回撤熔断已触发</p>');
      }
    }

    const blTbody = $('#blacklistTable') ? $('#blacklistTable').querySelector('tbody') : null;
    if (blTbody) {
      if (!blacklist || !blacklist.list || blacklist.list.length === 0) {
        blTbody.innerHTML = '<tr><td colspan="4" style="text-align:center;color:var(--text-muted)">黑名单为空</td></tr>';
      } else {
        blTbody.innerHTML = blacklist.list.map(b => '<tr><td class="mono">'+b.code+'</td><td>'+b.name+'</td><td style="font-size:12px">'+b.reason+'</td><td style="font-size:11px;color:var(--text-muted)">'+b.expire_date+'</td></tr>').join('');
      }
    }
  }
};
