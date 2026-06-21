-- 猎鹰量化系统 - 数据库表结构

-- 股票基础信息表
CREATE TABLE IF NOT EXISTS stocks (
    code        TEXT PRIMARY KEY,
    name        TEXT NOT NULL,
    market      TEXT NOT NULL,
    industry    TEXT,
    list_date   TEXT,
    is_st       INTEGER DEFAULT 0,
    updated_at  TEXT
);

-- 日K线数据表
CREATE TABLE IF NOT EXISTS kline_daily (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    code        TEXT NOT NULL,
    trade_date  TEXT NOT NULL,
    open        REAL,
    close       REAL,
    high        REAL,
    low         REAL,
    volume      REAL,
    amount      REAL,
    amplitude   REAL,
    pct_change  REAL,
    turnover    REAL,
    UNIQUE(code, trade_date)
);

-- 实时行情快照表
CREATE TABLE IF NOT EXISTS snapshot_daily (
    code         TEXT PRIMARY KEY,
    name         TEXT,
    close        REAL,
    open         REAL,
    high         REAL,
    low          REAL,
    pre_close    REAL,
    pct_change   REAL,
    volume       REAL,
    amount       REAL,
    turnover     REAL,
    amplitude    REAL,
    volume_ratio REAL,
    total_mv     REAL,
    float_mv     REAL,
    pe           REAL,
    main_inflow  REAL,
    updated_at   TEXT
);

-- 资金流向表
CREATE TABLE IF NOT EXISTS fund_flow (
    id                  INTEGER PRIMARY KEY AUTOINCREMENT,
    code                TEXT NOT NULL,
    trade_date          TEXT NOT NULL,
    main_net_inflow     REAL,
    super_large_inflow  REAL,
    large_inflow        REAL,
    mid_inflow          REAL,
    small_inflow        REAL,
    UNIQUE(code, trade_date)
);

-- 筛选结果表
CREATE TABLE IF NOT EXISTS screen_results (
    id             INTEGER PRIMARY KEY AUTOINCREMENT,
    screen_date    TEXT NOT NULL,
    rank           INTEGER NOT NULL,
    code           TEXT NOT NULL,
    name           TEXT,
    total_score    REAL,
    trend_score    REAL,
    volume_score   REAL,
    money_score    REAL,
    vol_score      REAL,
    pattern_score  REAL,
    rps_score      REAL,
    buy_price      REAL,
    stop_loss      REAL,
    stop_profit1   REAL,
    stop_profit2   REAL,
    stop_profit3   REAL,
    buy_reason     TEXT,
    UNIQUE(screen_date, rank)
);

-- 自选股表
CREATE TABLE IF NOT EXISTS watchlist (
    id       INTEGER PRIMARY KEY AUTOINCREMENT,
    code     TEXT NOT NULL UNIQUE,
    name     TEXT,
    add_date TEXT,
    notes    TEXT
);

-- 持仓记录表
CREATE TABLE IF NOT EXISTS positions (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    code        TEXT NOT NULL,
    name        TEXT,
    buy_date    TEXT NOT NULL,
    buy_price   REAL NOT NULL,
    quantity    INTEGER NOT NULL,
    stop_loss   REAL,
    stop_profit REAL,
    status      TEXT DEFAULT 'holding',
    sell_date   TEXT,
    sell_price  REAL,
    pnl         REAL,
    pnl_pct     REAL
);

-- 黑名单表
CREATE TABLE IF NOT EXISTS blacklist (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    code        TEXT NOT NULL UNIQUE,
    name        TEXT,
    reason      TEXT NOT NULL,
    add_date    TEXT NOT NULL,
    expire_date TEXT
);

-- 索引
CREATE INDEX IF NOT EXISTS idx_kline_code_date ON kline_daily(code, trade_date);
CREATE INDEX IF NOT EXISTS idx_snapshot_score ON snapshot_daily(pct_change);
CREATE INDEX IF NOT EXISTS idx_screen_date ON screen_results(screen_date);
CREATE INDEX IF NOT EXISTS idx_flow_code_date ON fund_flow(code, trade_date);
