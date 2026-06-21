/**
 * 猎鹰量化系统 - 猎鹰推荐 Tab
 */
const Dashboard = {
  currentData: null,

  async init() {
    await this.load();
  },

  async load(refresh = false) {
    const grid = $('#top10Grid');
    const loading = $('#loadingDashboard');
    grid.innerHTML = '';
    loading.classList.add('show');
    setStatus('正在获取行情数据...');

    try {
      const resp = await API.screen.top10(today(), refresh);
      loading.classList.remove('show');

      if (resp.refreshing) {
        setStatus('数据刷新中，请30秒后重试...');
        grid.innerHTML = '<div class="loading show"><p>首次使用需要下载行情数据，约需1-2分钟</p><p style="margin-top:8px;color:var(--text-muted)">请点击"刷新行情"按钮开始获取数据</p></div>';
        return;
      }

      if (!resp.success || !resp.data || resp.data.length === 0) {
        setStatus('暂无筛选结果，请先刷新数据');
        grid.innerHTML = `<div class="loading show">
          <p style="color:var(--text-muted)">📡 尚未获取行情数据</p>
          <p style="margin-top:8px">请点击右上角"刷新行情"按钮从东方财富获取实时数据</p>
          <p style="margin-top:4px;font-size:11px;color:var(--text-muted)">首次获取约1-2分钟，包含全市场行情+K线+资金流向</p>
        </div>`;
        return;
      }

      this.currentData = resp.data;
      this.render(resp.data);
      $('#screenDate').textContent = resp.date;

      // 更新摘要
      API.screen.sentiment().then(r => {
        if (r.success) {
          $('#sentimentLabel').textContent = r.data.label;
          $('#positionAdvice').textContent = r.data.maxPosition * 100 + '%';
        }
      });

      setStatus(`筛选完成，共 ${resp.data.length} 只推荐`);
    } catch (err) {
      loading.classList.remove('show');
      setStatus('加载失败: ' + err.message);
      grid.innerHTML = `<div class="loading show"><p>加载失败</p><p style="color:var(--color-danger)">${err.message}</p></div>`;
    }
  },

  render(data) {
    const grid = $('#top10Grid');
    grid.innerHTML = '';

    data.forEach((row, idx) => {
      const card = this.buildCard(row, idx);
      grid.appendChild(card);
    });

    $('#scanTotal').textContent = data.length + '只';
  },

  buildCard(row, idx) {
    const card = createEl('div', 'stock-card');
    const score = row.totalScore || row.total_score;
    const rank = row.rank || (idx + 1);
    const trade = row.trade || {};
    const pct = row.pctChange || row.pct_change || 0;
    const close = row.close || 0;

    card.innerHTML = `
      <div class="stock-card-header">
        <div>
          <span class="stock-code">#${rank} ${row.code}</span>
          <div class="stock-name">${row.name}</div>
        </div>
        <div class="stock-price" style="text-align:right">${fmtPrice(close)}</div>
      </div>
      <div class="stock-price-row">
        <span class="stock-pct ${parseFloat(pct) >= 0 ? 'pct-up' : 'pct-down'}">${fmtPct(pct)}</span>
        <span style="color:var(--text-muted);font-size:12px">综合评分</span>
      </div>
      <div class="stock-score-bar">
        <div class="bar-label">
          <span>综合评分</span>
          <span style="font-weight:700;font-size:16px">${parseFloat(score).toFixed(1)}</span>
        </div>
        <div class="bar-track">
          <div class="bar-fill ${scoreColor(score)}" style="width:${Math.min(score * 10, 100)}%"></div>
        </div>
      </div>
      <div class="stock-trade-info">
        <div class="trade-tag buy">
          <span class="tag-label">建议买入价</span>
          <span class="tag-value" style="color:var(--color-accent)">${fmtPrice(trade.buyPrice)}</span>
        </div>
        <div class="trade-tag stop-loss">
          <span class="tag-label">止损价</span>
          <span class="tag-value" style="color:var(--color-danger)">${fmtPrice(trade.stopLoss)}</span>
        </div>
        <div class="trade-tag stop-profit">
          <span class="tag-label">止盈 (T+1/T+3/T+5)</span>
          <span class="tag-value" style="color:var(--color-warning)">${fmtPrice(trade.stopProfit1)}/${fmtPrice(trade.stopProfit2)}/${fmtPrice(trade.stopProfit3)}</span>
        </div>
      </div>
      <div class="stock-reason">💡 ${row.buy_reason || trade.buyReason || '综合评分入选'}</div>
      <div class="stock-actions">
        <button class="btn btn-sm btn-primary view-detail" onclick="event.stopPropagation();Dashboard.showDetailById('${row.code}')">查看详情</button>
        <button class="btn btn-sm view-kline" onclick="event.stopPropagation();Kline.tryLoad('${row.code}','daily')">K线图</button>
        <button class="btn btn-sm add-watch" onclick="event.stopPropagation();(async()=>{const r=await API.watchlist.add('${row.code}','${row.name}');if(r.success)setStatus('已添加自选')})()">+自选</button>
      </div>
    `;

    return card;
  },

  showDetailById(code) {
    const data = this.currentData;
    if (!data) return;
    const row = data.find(r => r.code === code);
    if (row) this.showDetail(row);
  },

  showDetail(row) {
    const modal = $('#detailModal');
    const title = $('#modalTitle');
    const body = $('#modalBody');

    title.textContent = `${row.code} ${row.name}`;

    const scores = row.scores || {};
    const factors = [
      { name: '趋势强度', key: 'trend', weight: '25%' },
      { name: '量能爆发', key: 'volume', weight: '20%' },
      { name: '资金流向', key: 'money', weight: '18%' },
      { name: '波动率适应', key: 'volatility', weight: '12%' },
      { name: '形态突破', key: 'pattern', weight: '10%' },
      { name: '相对强弱', key: 'rps', weight: '10%' }
    ];

    body.innerHTML = `
      <div class="modal-section">
        <h4>7因子评分明细</h4>
        <div class="modal-factors">
          ${factors.map(f => {
            const s = scores[f.key] || {};
            const sc = s.score || 0;
            return `
              <div class="modal-factor">
                <span class="factor-name">${f.name} (${f.weight})</span>
                <span class="factor-score ${sc >= 7 ? 'text-accent' : sc >= 5 ? 'text-warning' : 'text-down'}">${sc}</span>
              </div>
              <div class="factor-reason">${s.reason || ''}</div>
            `;
          }).join('')}
        </div>
      </div>
      <div class="modal-section">
        <h4>交易建议</h4>
        <div class="stock-trade-info">
          <div class="trade-tag buy">
            <span class="tag-label">建议买入价</span>
            <span class="tag-value" style="color:var(--color-accent)">${fmtPrice((row.trade || {}).buyPrice)}</span>
          </div>
          <div class="trade-tag stop-loss">
            <span class="tag-label">止损价</span>
            <span class="tag-value" style="color:var(--color-danger)">${fmtPrice((row.trade || {}).stopLoss)}</span>
          </div>
          <div class="trade-tag stop-profit">
            <span class="tag-label">T+1 / T+3 / T+5</span>
            <span class="tag-value" style="color:var(--color-warning)">${fmtPrice((row.trade || {}).stopProfit1)} / ${fmtPrice((row.trade || {}).stopProfit2)} / ${fmtPrice((row.trade || {}).stopProfit3)}</span>
          </div>
        </div>
      </div>
      <div class="modal-section">
        <p style="font-size:12px;color:var(--text-muted);margin-top:12px;padding:10px;background:var(--bg-hover);border-radius:6px;">
          ⚠️ 以上为量化筛选结果，仅供参考学习，不构成投资建议。股市有风险，投资需谨慎。
        </p>
      </div>
    `;

    modal.classList.add('show');
  },

  closeDetail() {
    $('#detailModal').classList.remove('show');
  }
};
