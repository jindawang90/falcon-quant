/**
 * 猎鹰量化系统 - 工具函数
 */

// 格式化金额
function fmtAmount(val) {
  if (!val || val === 0) return '--';
  const abs = Math.abs(val);
  if (abs >= 1e8) return (val / 1e8).toFixed(2) + '亿';
  if (abs >= 1e4) return (val / 1e4).toFixed(2) + '万';
  return val.toFixed(0);
}

// 格式化百分比
function fmtPct(val, decimal = 2) {
  if (val == null) return '--';
  const v = parseFloat(val);
  return (v >= 0 ? '+' : '') + v.toFixed(decimal) + '%';
}

// 格式化价格
function fmtPrice(val) {
  if (!val) return '--';
  return parseFloat(val).toFixed(2);
}

// 涨跌颜色类名
function colorClass(val) {
  if (val == null) return '';
  return parseFloat(val) >= 0 ? 'text-up' : 'text-down';
}

// 日期格式化
function fmtDate(d) {
  if (!d) return '--';
  return d.slice(0, 10);
}

// 获取当前日期
function today() {
  return new Date().toISOString().slice(0, 10);
}

// 综合评分颜色
function scoreColor(score) {
  const s = parseFloat(score);
  if (s >= 8) return 'high';
  if (s >= 6.5) return 'mid';
  return 'low';
}

// 选择器
function $(sel) { return document.querySelector(sel); }
function $$(sel) { return document.querySelectorAll(sel); }

// 创建元素
function createEl(tag, className, innerHTML) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (innerHTML) el.innerHTML = innerHTML;
  return el;
}

// 设置状态文本
function setStatus(msg) {
  const el = $('#statusText');
  if (el) el.textContent = msg;
}
