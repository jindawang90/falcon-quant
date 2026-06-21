/**
 * 猎鹰量化系统 - 主应用逻辑
 */
const App = {
  currentTab: 'dashboard',

  async init() {
    this.bindEvents();
    this.updateClock();
    setInterval(() => this.updateClock(), 30000);

    // 初始化各模块（每个独立 try-catch，任一失败不影响其他）
    try { await Dashboard.init(); } catch(e) {}
    try { Kline.init(); } catch(e) {}
    try { await Risk.init(); } catch(e) {}
    try { await Watchlist.init(); } catch(e) {}

    // 加载筛选数据
    try { await Dashboard.load(); } catch(e) {}
    API.screen.sentiment().then(r => {
      if (r.success && r.data) {
        $('#sentimentLabel').textContent = r.data.label;
        $('#positionAdvice').textContent = (r.data.maxPosition * 100) + '%';
        const badge = $('#marketBadge');
        badge.textContent = r.data.label;
        if (r.data.status === 'bull') badge.style.color = 'var(--color-up)';
        else if (r.data.status === 'bear') badge.style.color = 'var(--color-down)';
        else badge.style.color = 'var(--color-warning)';
      }
    });

    setStatus('猎鹰量化系统就绪');
  },

  bindEvents() {
    // Tab 切换
    $$('.tab').forEach(tab => {
      tab.addEventListener('click', () => this.switchTab(tab.dataset.tab));
    });

    // 详情弹窗关闭
    $('#btnModalClose').addEventListener('click', () => Dashboard.closeDetail());
    $('#detailModal').addEventListener('click', (e) => {
      if (e.target === $('#detailModal')) Dashboard.closeDetail();
    });

    // 筛选操作
    $('#btnRunScreen').addEventListener('click', async () => {
      setStatus('正在运行筛选引擎...');
      await Dashboard.load(false); // 使用缓存数据筛选
    });

    $('#btnRefreshData').addEventListener('click', async () => {
      if (!confirm('刷新行情数据需要从东方财富下载数据，约需1-2分钟，确定继续？')) return;
      setStatus('正在从东方财富获取行情数据...');
      try {
        await API.screen.refresh();
        setStatus('行情数据刷新中，请等待1-2分钟后运行筛选');
        setTimeout(async () => {
          await Dashboard.load(false);
        }, 60000);
      } catch (err) {
        setStatus('刷新失败: ' + err.message);
      }
    });

    // 刷新按钮（header）
    $('#btnRefresh').addEventListener('click', () => {
      if (App.currentTab === 'dashboard') Dashboard.load(false);
      else if (App.currentTab === 'watchlist') Watchlist.load();
      else if (App.currentTab === 'risk') Risk.load();
    });

    // 排序
    $('#sortBy').addEventListener('change', () => {
      const data = Dashboard.currentData;
      if (!data) return;
      const sort = $('#sortBy').value;
      if (sort === 'score') data.sort((a,b) => (b.totalScore||b.total_score) - (a.totalScore||a.total_score));
      else if (sort === 'pct') data.sort((a,b) => (b.pctChange||b.pct_change) - (a.pctChange||a.pct_change));
      else if (sort === 'amount') data.sort((a,b) => (b.amount||0) - (a.amount||0));
      Dashboard.render(data);
    });

    // K线
    $('#btnLoadKline').addEventListener('click', () => {
      const code = $('#klineCode').value.trim();
      const period = $('#klinePeriod').value;
      if (code) Kline.load(code, period);
    });
    $('#klineCode').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        const code = $('#klineCode').value.trim();
        const period = $('#klinePeriod').value;
        if (code) Kline.load(code, period);
      }
    });

    // 自选
    $('#btnAddWatch').addEventListener('click', () => Watchlist.addWatch());
    $('#btnAddPos').addEventListener('click', () => Watchlist.addPosition());
  },

  switchTab(tabName) {
    this.currentTab = tabName;
    $$('.tab').forEach(t => t.classList.remove('active'));
    $$('.tab-content').forEach(c => c.classList.remove('active'));

    const tabEl = document.querySelector(`.tab[data-tab="${tabName}"]`);
    const contentEl = $(`#tab-${tabName}`);
    if (tabEl) tabEl.classList.add('active');
    if (contentEl) contentEl.classList.add('active');

    // 切换时刷新数据
    if (tabName === 'dashboard') Dashboard.load(false);
    else if (tabName === 'watchlist') Watchlist.load();
    else if (tabName === 'risk') Risk.onTabActivate();
    else if (tabName === 'kline') {
      Kline.onTabActivate();
    }
  },

  updateClock() {
    const now = new Date();
    const str = now.getFullYear() + '-' +
      String(now.getMonth() + 1).padStart(2, '0') + '-' +
      String(now.getDate()).padStart(2, '0') + ' ' +
      String(now.getHours()).padStart(2, '0') + ':' +
      String(now.getMinutes()).padStart(2, '0') + ':' +
      String(now.getSeconds()).padStart(2, '0');
    const clock = $('#clock');
    if (clock) clock.textContent = str;
  }
};

// 启动应用
document.addEventListener('DOMContentLoaded', () => App.init());
