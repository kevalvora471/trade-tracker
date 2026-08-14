const { Pool } = require('pg');

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_URL ? { require: true } : false,
  max: 10,
});

const COLUMNS = [
  'pair', 'type', 'profit', 'openTime', 'closeTime', 'closePrice',
  'amount', 'income', 'pnl', 'win', 'rawCount', 'rawWins', 'rawLosses',
];

async function init() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS trades (
      id SERIAL PRIMARY KEY,
      pair TEXT,
      type TEXT,
      profit TEXT,
      "openTime" TEXT,
      "closeTime" TEXT,
      "closePrice" TEXT,
      amount REAL,
      income REAL,
      pnl REAL,
      win BOOLEAN,
      "rawCount" INT,
      "rawWins" INT,
      "rawLosses" INT
    )
  `);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS meta (
      id INT PRIMARY KEY,
      data JSONB
    )
  `);
}

async function getRows() {
  const { rows } = await pool.query('SELECT * FROM trades ORDER BY id');
  return rows.map((r) => ({
    pair: r.pair,
    type: r.type,
    profit: r.profit,
    openTime: r.openTime,
    closeTime: r.closeTime,
    closePrice: r.closePrice,
    amount: r.amount,
    income: r.income,
    pnl: r.pnl,
    win: r.win,
    rawCount: r.rawCount,
    rawWins: r.rawWins,
    rawLosses: r.rawLosses,
  }));
}

async function replaceRows(signals) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('DELETE FROM trades');
    const placeholders = COLUMNS.map((_, i) => `$${i + 1}`).join(', ');
    const insert = `INSERT INTO trades (${COLUMNS.map((c) => `"${c}"`).join(', ')}) VALUES (${placeholders})`;
    for (const s of signals) {
      const values = COLUMNS.map((c) => s[c]);
      await client.query(insert, values);
    }
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

async function getMeta() {
  const { rows } = await pool.query('SELECT data FROM meta WHERE id = 1');
  return rows.length ? rows[0].data : null;
}

async function saveMeta(meta) {
  await pool.query(
    `INSERT INTO meta (id, data) VALUES (1, $1)
     ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data`,
    [meta]
  );
}

function closePool() {
  return pool.end();
}

module.exports = { init, getRows, replaceRows, getMeta, saveMeta, closePool };
