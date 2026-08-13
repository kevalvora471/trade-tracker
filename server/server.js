const express = require('express');
const multer = require('multer');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
const XLSX = require('xlsx');

const config = require('./config');
const { normalizeRows, buildSignals, computeStats } = require('./stats');

const app = express();
app.use(cors());
app.use(express.json());

let cache = null;

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: config.MAX_UPLOAD_MB * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const ok = /\.csv$/i.test(file.originalname) || /(csv|plain)/i.test(file.mimetype || '');
    cb(ok ? null : new Error('Only .csv files are allowed'), ok);
  },
});

function loadFromDisk() {
  if (cache) return cache;
  if (!fs.existsSync(config.DATA_FILE)) return null;
  try {
    const raw = JSON.parse(fs.readFileSync(config.DATA_FILE, 'utf8'));
    const signals = buildSignals(raw.rows);
    cache = computeStats(signals, raw.meta);
    return cache;
  } catch (err) {
    console.error('Failed to load saved data:', err.message);
    return null;
  }
}

function saveToDisk(signals, meta) {
  fs.mkdirSync(path.dirname(config.DATA_FILE), { recursive: true });
  const slim = signals.map((s) => ({
    pair: s.pair,
    type: s.type,
    profit: s.profit,
    openTime: s.openTime,
    closeTime: s.closeTime,
    closePrice: s.closePrice,
    amount: s.amount,
    income: s.income,
    pnl: s.pnl,
    win: s.win,
    rawCount: s.rawCount,
    rawWins: s.rawWins || 0,
    rawLosses: s.rawLosses || 0,
  }));
  fs.writeFileSync(config.DATA_FILE, JSON.stringify({ meta, rows: slim }, null, 2));
}

function loadSavedRows() {
  if (!fs.existsSync(config.DATA_FILE)) return [];
  try {
    const raw = JSON.parse(fs.readFileSync(config.DATA_FILE, 'utf8'));
    return Array.isArray(raw.rows) ? raw.rows : [];
  } catch (err) {
    console.error('Failed to read saved rows for merge:', err.message);
    return [];
  }
}

function signalKey(s) {
  return `${s.pair}|${s.openTime}|${s.closeTime || ''}`;
}

function mergeSignals(existingSignals, incomingSignals) {
  const map = new Map();

  for (const s of existingSignals) {
    if (!s?.pair || !s?.openTime) continue;
    map.set(signalKey(s), s);
  }

  // Prefer newest upload values when a signal already exists.
  for (const s of incomingSignals) {
    if (!s?.pair || !s?.openTime) continue;
    map.set(signalKey(s), s);
  }

  return [...map.values()].sort((a, b) => (a.ms || 0) - (b.ms || 0));
}

app.get('/api/status', (req, res) => {
  const stats = loadFromDisk();
  res.json({ hasData: !!stats, meta: stats ? stats.meta : null });
});

app.get('/api/trades', (req, res) => {
  const stats = loadFromDisk();
  if (!stats) return res.status(404).json({ error: 'No data yet. Upload a trades CSV file first.' });
  res.json(stats);
});

app.post('/api/upload', (req, res) => {
  upload.single('file')(req, res, (err) => {
    if (err) {
      return res.status(400).json({ error: err.message });
    }
    if (!req.file) return res.status(400).json({ error: 'No file uploaded.' });

    try {
      const csvText = req.file.buffer.toString('utf8');
      const wb = XLSX.read(csvText, { type: 'string', raw: false });
      const sheetName = wb.SheetNames[0];
      const sheet = wb.Sheets[sheetName];
      const rows = XLSX.utils.sheet_to_json(sheet, { defval: null });

      if (!rows.length) return res.status(400).json({ error: 'The CSV file is empty.' });

      const normalized = normalizeRows(rows);
      const valid = normalized.filter((r) => r.pair && r.openTime);
      if (!valid.length) return res.status(400).json({ error: 'No valid trade rows found. Expected columns: Info, Open time, Amount, Income.' });

      const signals = buildSignals(valid);
      const previousSignals = loadSavedRows();
      const mergedSignals = mergeSignals(previousSignals, signals);
      const mergedRawRows = mergedSignals.reduce((sum, s) => sum + (Number(s.rawCount) || 1), 0);

      const meta = {
        fileName: req.file.originalname,
        uploadedAt: new Date().toISOString(),
        rawRows: mergedRawRows,
        uploadedRows: valid.length,
        mergedSignals: mergedSignals.length,
        retainedFromPrevious: Math.max(0, mergedSignals.length - signals.length),
        sourceTZ: config.SOURCE_TZ,
        targetTZ: config.TARGET_TZ,
      };

      saveToDisk(mergedSignals, meta);
      cache = computeStats(mergedSignals, meta);
      res.json(cache);
    } catch (e) {
      console.error(e);
      res.status(500).json({ error: 'Failed to parse the CSV file: ' + e.message });
    }
  });
});

app.delete('/api/trades', (req, res) => {
  cache = null;
  if (fs.existsSync(config.DATA_FILE)) fs.unlinkSync(config.DATA_FILE);
  res.json({ ok: true });
});

app.listen(config.PORT, () => {
  console.log(`QStats API running at http://localhost:${config.PORT} (TZ: ${config.TARGET_TZ})`);
});
