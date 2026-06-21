/**
 * 猎鹰量化系统 - SQLite 数据库操作层
 */
const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');
const config = require('../../config');

const DB_PATH = path.resolve(__dirname, '..', '..', config.db.path);

let db = null;

function getDb() {
  if (!db) {
    const dir = path.dirname(DB_PATH);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    db = new Database(DB_PATH);
    db.pragma('journal_mode = WAL');
    db.pragma('foreign_keys = ON');
  }
  return db;
}

function initDatabase() {
  const db = getDb();
  const schemaPath = path.join(__dirname, 'schema.sql');
  const schema = fs.readFileSync(schemaPath, 'utf-8');
  db.exec(schema);
  console.log('[DB] 数据库初始化完成:', DB_PATH);
  return db;
}

function closeDatabase() {
  if (db) {
    db.close();
    db = null;
  }
}

// 插入/更新单条记录
function upsert(table, data) {
  const db = getDb();
  const keys = Object.keys(data);
  const placeholders = keys.map(() => '?').join(',');
  const columns = keys.join(',');
  const updates = keys.map(k => `${k}=excluded.${k}`).join(',');
  const sql = `INSERT INTO ${table} (${columns}) VALUES (${placeholders})
               ON CONFLICT DO UPDATE SET ${updates}`;
  db.prepare(sql).run(...Object.values(data));
}

// 批量插入
function insertBatch(table, rows) {
  if (!rows || rows.length === 0) return;
  const db = getDb();
  const keys = Object.keys(rows[0]);
  const placeholders = keys.map(() => '?').join(',');
  const columns = keys.join(',');
  const sql = `INSERT OR REPLACE INTO ${table} (${columns}) VALUES (${placeholders})`;
  const stmt = db.prepare(sql);
  const insertMany = db.transaction((rows) => {
    for (const row of rows) {
      stmt.run(...keys.map(k => row[k]));
    }
  });
  insertMany(rows);
}

// 查询
function query(sql, params = []) {
  const db = getDb();
  return db.prepare(sql).all(...params);
}

// 查询单条
function queryOne(sql, params = []) {
  const db = getDb();
  return db.prepare(sql).get(...params);
}

// 执行SQL
function execute(sql, params = []) {
  const db = getDb();
  return db.prepare(sql).run(...params);
}

// 如果直接运行此脚本，执行初始化
if (require.main === module) {
  const args = process.argv.slice(2);
  if (args.includes('--init') || args.includes('-i')) {
    initDatabase();
    console.log('[DB] 初始化成功');
  }
  closeDatabase();
}

module.exports = {
  getDb,
  initDatabase,
  closeDatabase,
  upsert,
  insertBatch,
  query,
  queryOne,
  execute
};
