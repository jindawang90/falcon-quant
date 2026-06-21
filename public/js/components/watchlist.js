/**
 * 猎鹰量化系统 - 自选监控 Tab
 */
const Watchlist = {
  async init() {
    await this.load();
  },

  async load() {
    setStatus('正在加载自选股...');
    try {
      const [wlResp, posResp] = await Promise.all([
        API.watchlist.list(),
        API.portfolio.list()
      ]);

      this.renderWatchlist(wlResp.data || []);
      this.renderPortfolio(posResp.data || []);
      setStatus('自选股加载完成');
    } catch (err) {
      setStatus('自选股加载失败');
    }
  },

  renderWatchlist(items) {
    const tbody = $('#watchlistTable').querySelector('tbody');
    if (items.length === 0) {
      tbody.innerHTML = '<tr><td colspan="7" style="text-align:center;color:var(--text-muted);padding:20px">暂无自选股，请从猎鹰推荐中添加</td></tr>';
      return;
    }
    tbody.innerHTML = items.map(item => {
      const pct = item.pct_change != null ? item.pct_change : 0;
      const close = item.close != null ? item.close : 0;
      return `
        <tr>
          <td class="mono">${item.code}</td>
          <td>${item.name || item.code}</td>
          <td class="mono">${close > 0 ? fmtPrice(close) : '--'}</td>
          <td class="${colorClass(pct)}">${pct !== 0 ? fmtPct(pct) : '--'}</td>
          <td class="mono">${item.amount ? fmtAmount(item.amount) : '--'}</td>
          <td class="mono ${item.main_inflow > 0 ? 'text-up' : item.main_inflow < 0 ? 'text-down' : ''}">${item.main_inflow ? fmtAmount(item.main_inflow) : '--'}</td>
          <td><button class="btn btn-xs btn-danger" data-code="${item.code}">删除</button></td>
        </tr>
      `;
    }).join('');

    // 删除按钮
    tbody.querySelectorAll('.btn-danger').forEach(btn => {
      btn.onclick = async () => {
        await API.watchlist.remove(btn.dataset.code);
        this.load();
      };
    });
  },

  renderPortfolio(items) {
    const tbody = $('#portfolioTable').querySelector('tbody');
    if (items.length === 0) {
      tbody.innerHTML = '<tr><td colspan="9" style="text-align:center;color:var(--text-muted);padding:20px">暂无持仓记录</td></tr>';
      return;
    }
    tbody.innerHTML = items.map(item => {
      const pnlPct = item.pnl_pct || 0;
      return `
        <tr>
          <td class="mono">${item.code}</td>
          <td>${item.name}</td>
          <td>${fmtDate(item.buy_date)}</td>
          <td class="mono">${fmtPrice(item.buy_price)}</td>
          <td>${item.quantity}</td>
          <td class="mono">${fmtPrice(item.current_price || '--')}</td>
          <td class="${colorClass(pnlPct)}">${fmtPct(pnlPct)}</td>
          <td class="mono">${fmtPrice(item.stop_loss)}</td>
          <td>
            ${item.status === 'holding' ? `<button class="btn btn-xs" data-id="${item.id}">平仓</button>` : '<span style="color:var(--text-muted)">已平仓</span>'}
          </td>
        </tr>
      `;
    }).join('');

    tbody.querySelectorAll('.btn-xs').forEach(btn => {
      btn.onclick = async () => {
        const price = prompt('请输入卖出价格:');
        if (!price) return;
        const id = btn.dataset.id;
        const item = items.find(i => i.id == id);
        const pnl = (parseFloat(price) - item.buy_price) * item.quantity;
        const pnlPct = ((parseFloat(price) - item.buy_price) / item.buy_price * 100).toFixed(2);
        await API.portfolio.close(id, {
          sell_date: today(),
          sell_price: parseFloat(price),
          pnl: pnl.toFixed(2),
          pnl_pct: parseFloat(pnlPct)
        });
        this.load();
        setStatus(`${item.name} 已平仓，盈亏: ${fmtPct(pnlPct)}`);
      };
    });
  },

  async addWatch() {
    const code = $('#wlCode').value.trim();
    const name = $('#wlName').value.trim();
    if (!code) return alert('请输入股票代码');
    const res = await API.watchlist.add(code, name || code);
    if (res.success) {
      $('#wlCode').value = '';
      $('#wlName').value = '';
      this.load();
      setStatus(`${code} 已加入自选`);
    }
  },

  async addPosition() {
    const code = $('#posCode').value.trim();
    const price = parseFloat($('#posPrice').value);
    const qty = parseInt($('#posQty').value);
    if (!code || !price) return alert('请输入代码和买入价');
    const res = await API.portfolio.add({
      code, name: code, buy_date: today(),
      buy_price: price, quantity: qty || 100
    });
    if (res.success) {
      $('#posCode').value = '';
      $('#posPrice').value = '';
      this.load();
      setStatus(`${code} 持仓已记录`);
    }
  }
};
