/**
 * 猎鹰量化系统 - Express 主入口
 */
const express = require('express');
const cors = require('cors');
const path = require('path');
const { initDatabase, closeDatabase } = require('./server/db/database');
const config = require('./config');

const app = express();

// 中间件
app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.static(path.join(__dirname, 'public')));
app.use('/lib', express.static(path.join(__dirname, 'lib')));

// 初始化数据库
initDatabase();

// ====== API 路由 ======

// 股票数据路由
app.use('/api/stock', require('./server/routes/stock'));
// 筛选/推荐路由
app.use('/api/screen', require('./server/routes/screen'));
// 自选股路由
app.use('/api/watchlist', require('./server/routes/watchlist'));
// 持仓管理路由
app.use('/api/portfolio', require('./server/routes/portfolio'));
// 风控路由
app.use('/api/risk', require('./server/routes/risk'));
// 导出路由
app.use('/api/export', require('./server/routes/export'));

// 前端页面（SPA fallback）
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// 404
app.use((req, res) => {
  res.status(404).json({ error: '接口不存在', path: req.path });
});

// 启动服务
const PORT = process.env.PORT || config.server.port;
const HOST = process.env.HOST || config.server.host;
app.listen(PORT, HOST, () => {
  console.log('');
  console.log('  ╔══════════════════════════════════════╗');
  console.log('  ║   🦅 猎鹰A股短线量化交易系统 v1.0   ║');
  console.log('  ║   Falcon Quant — Short-term Trading  ║');
  console.log('  ╚══════════════════════════════════════╝');
  console.log('');
  console.log(`  服务已启动: http://localhost:${PORT}`);
  console.log('  按 Ctrl+C 停止服务');
  console.log('');
});

// 优雅退出
process.on('SIGINT', () => {
  console.log('\n[Server] 正在关闭...');
  closeDatabase();
  process.exit(0);
});

module.exports = app;
