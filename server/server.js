require('dotenv').config();
const express = require('express');
const multer = require('multer');
const cors = require('cors');
const XLSX = require('xlsx');

const config = require('./config');
const db = require('./db');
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

async function loadFromDB() {
  if (cache) return cache;
  try {
    const rows = await db.getRows();
    if (!rows.length) return null;
    const signals = buildSignals(rows);
    const meta = await db.getMeta();
    cache = computeStats(signals, meta);
    return cache;
  } catch (err) {
    console.error('Failed to load saved data:', err.message);
    return null;
  }
}

async function saveToDB(signals, meta) {
  await db.replaceRows(signals);
  await db.saveMeta(meta);
}

async function loadSavedRows() {
  try {
    return await db.getRows();
  } catch (err) {
    console.error('Failed to read saved rows for merge:', err.message);
    return [];
  }
}

function signalKey(s) {
  return `${s.pair}|${s.closeTime || ''}|${s.closePrice || ''}`;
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

app.get('/api/status', async (req, res) => {
  const stats = await loadFromDB();
  res.json({ hasData: !!stats, meta: stats ? stats.meta : null });
});

app.get('/api/trades', async (req, res) => {
  const stats = await loadFromDB();
  if (!stats) return res.status(404).json({ error: 'No data yet. Upload a trades CSV file first.' });
  res.json(stats);
});

app.post('/api/upload', (req, res) => {
  upload.single('file')(req, res, async (err) => {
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
      const previousRows = await loadSavedRows();
      const previousSignals = previousRows.length ? buildSignals(previousRows) : [];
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

      await saveToDB(mergedSignals, meta);
      cache = computeStats(mergedSignals, meta);
      res.json(cache);
    } catch (e) {
      console.error(e);
      res.status(500).json({ error: 'Failed to parse the CSV file: ' + e.message });
    }
  });
});

db.init()
  .then(() => {
    app.listen(config.PORT, () => {
      console.log(`QStats API running at http://localhost:${config.PORT} (TZ: ${config.TARGET_TZ})`);
    });
  })
  .catch((err) => {
    console.error('Failed to initialize database:', err.message);
    process.exit(1);
  });
