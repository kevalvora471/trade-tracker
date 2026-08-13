const config = require('./config');

const pad = (n) => String(n).padStart(2, '0');

const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

function excelSerialToUtcMs(serial) {
  return Math.round((serial - 25569) * 86400 * 1000);
}

function toMs(y, mo, d, h, mi, s) {
  return Date.UTC(y, mo - 1, d, h || 0, mi || 0, s || 0);
}

function localParts(ms) {
  const dtf = new Intl.DateTimeFormat('en-US', {
    timeZone: config.TARGET_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  });
  const parts = {};
  for (const p of dtf.formatToParts(ms)) parts[p.type] = p.value;
  return {
    y: Number(parts.year),
    m: Number(parts.month),
    d: Number(parts.day),
    h: Number(parts.hour),
    min: Number(parts.minute),
    s: Number(parts.second),
    weekday: parts.weekday,
  };
}

function parseOpenTime(v) {
  if (v == null || v === '') return null;

  let y, mo, d, h = 0, mi = 0, s = 0;
  if (typeof v === 'number' && Number.isFinite(v)) {
    const iso = new Date(excelSerialToUtcMs(v)).toISOString();
    const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})/);
    if (!m) return null;
    [y, mo, d, h, mi, s] = m.slice(1).map(Number);
  } else if (v instanceof Date) {
    if (Number.isNaN(v.getTime())) return null;
    y = v.getFullYear();
    mo = v.getMonth() + 1;
    d = v.getDate();
    h = v.getHours();
    mi = v.getMinutes();
    s = v.getSeconds();
  } else if (typeof v === 'string') {
    const text = v.trim();
    const isoLike = text.match(/(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ](\d{1,2}):(\d{1,2})(?::(\d{1,2}))?)?/);
    if (isoLike) {
      y = Number(isoLike[1]);
      mo = Number(isoLike[2]);
      d = Number(isoLike[3]);
      h = Number(isoLike[4] || 0);
      mi = Number(isoLike[5] || 0);
      s = Number(isoLike[6] || 0);
    } else {
      const dmy = text.match(/(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})(?:[T ](\d{1,2}):(\d{1,2})(?::(\d{1,2}))?)?/);
      if (dmy) {
        d = Number(dmy[1]);
        mo = Number(dmy[2]);
        y = Number(dmy[3]);
        h = Number(dmy[4] || 0);
        mi = Number(dmy[5] || 0);
        s = Number(dmy[6] || 0);
      }
    }
  }

  if (![y, mo, d, h, mi, s].every(Number.isFinite)) return null;

  const key = `${y}-${pad(mo)}-${pad(d)} ${pad(h)}:${pad(mi)}:${pad(s)}`;

  if (config.SOURCE_TZ === config.TARGET_TZ) {
    const ms = toMs(y, mo, d, h, mi, s);
    if (Number.isNaN(ms)) return null;
    return { key, ms, local: { y, m: mo, d, h, min: mi, s, weekday: null } };
  }

  const ms = toMs(y, mo, d, h, mi, s);
  if (Number.isNaN(ms)) return null;
  return { key, ms, local: localParts(ms) };
}

function bucketMinute(local) {
  const d = new Date(toMs(local.y, local.m, local.d, local.h, local.min, 0));
  if (local.s > config.CANDLE_CUTOFF_SECONDS) d.setUTCMinutes(d.getUTCMinutes() + 1);
  const y = d.getUTCFullYear();
  const m = d.getUTCMonth() + 1;
  const day = d.getUTCDate();
  const h = d.getUTCHours();
  const min = d.getUTCMinutes();
  return {
    key: `${y}-${pad(m)}-${pad(day)} ${pad(h)}:${pad(min)}:00`,
    local: { y, m, d: day, h, min, s: 0 },
  };
}

function mondayOfWeek(y, m, d) {
  const dt = new Date(Date.UTC(y, m - 1, d));
  const dow = (dt.getUTCDay() + 6) % 7;
  dt.setUTCDate(dt.getUTCDate() - dow);
  return dt;
}

function normalizeRows(rows) {
  const num = (v) => {
    if (typeof v === 'number') return v;
    if (typeof v === 'string') {
      const f = parseFloat(v);
      return Number.isFinite(f) ? f : 0;
    }
    return 0;
  };

  const col = (row) => {
    const map = {};
    for (const [k, v] of Object.entries(row)) map[k.trim().toLowerCase()] = v;
    return map;
  };

  return rows.map((r) => {
    const c = col(r);
    const ot = parseOpenTime(c['open time'] ?? c['open time ']);
    const closeVal = c['close time'] ?? c['close time '];
    const ct = closeVal == null || String(closeVal).trim() === '' ? null : parseOpenTime(closeVal);
    return {
      pair: String(c['info'] ?? '').trim(),
      profit: String(c['profit'] ?? '').trim(),
      openTime: ot ? ot.key : null,
      ms: ot ? ot.ms : null,
      local: ot ? ot.local : null,
      closeTime: ct ? ct.key : null,
      closeMs: ct ? ct.ms : null,
      closeLocal: ct ? ct.local : null,
      closePrice: String(c['close price'] ?? c['closeprice'] ?? '').trim(),
      type: String(c['type'] ?? '').trim(),
      amount: round2(num(c['amount'])),
      income: round2(num(c['income'])),
    };
  });
}

function buildSignals(rows) {
  const seen = new Map();
  for (const r of rows) {
    const ot = r.local ? null : parseOpenTime(r.openTime);
    const openLocal = r.local || (ot ? ot.local : null);
    if (!openLocal) continue;
    const ct = r.closeLocal ? null : (r.closeTime ? parseOpenTime(r.closeTime) : null);
    const closeLocal = r.closeLocal || (ct ? ct.local : null);
    const ob = bucketMinute(openLocal);
    const cb = closeLocal ? bucketMinute(closeLocal) : null;
    const key = `${r.pair}|${cb ? cb.key : r.closeTime || ''}|${r.closePrice}`;
    const rowWin = r.income > 0;
    if (seen.has(key)) {
      const s = seen.get(key);
      s.rawCount += 1;
      s.amount = round2(s.amount + r.amount);
      s.income = round2(s.income + r.income);
    } else {
      seen.set(key, {
        pair: r.pair,
        type: r.type,
        profit: r.profit,
        openTime: ob.key,
        ms: r.ms,
        local: ob.local,
        closeTime: cb ? cb.key : r.closeTime,
        closeMs: r.closeMs,
        closePrice: r.closePrice,
        amount: r.amount,
        income: r.income,
        rawCount: 1,
        rawWins: rowWin ? 1 : 0,
        rawLosses: rowWin ? 0 : 1,
      });
    }
  }
  const signals = [...seen.values()];
  for (const s of signals) {
    s.pnl = round2(s.income - s.amount);
    s.win = s.pnl > 0;
    s.dayKey = `${s.local.y}-${pad(s.local.m)}-${pad(s.local.d)}`;
    s.monthKey = `${s.local.y}-${pad(s.local.m)}`;
    const mon = mondayOfWeek(s.local.y, s.local.m, s.local.d);
    const y2 = mon.getUTCFullYear();
    const m2 = mon.getUTCMonth() + 1;
    const d2 = mon.getUTCDate();
    s.weekStart = `${y2}-${pad(m2)}-${pad(d2)}`;
    const sun = new Date(Date.UTC(y2, m2 - 1, d2 + 6));
    s.weekEnd = `${sun.getUTCFullYear()}-${pad(sun.getUTCMonth() + 1)}-${pad(sun.getUTCDate())}`;
  }
  return signals;
}

function aggregate(list, keyFn, labelFn) {
  const map = new Map();
  for (const s of list) {
    const key = keyFn(s);
    if (!map.has(key)) {
      map.set(key, { key, label: labelFn(key, s), signals: 0, wins: 0, losses: 0, staked: 0, pnl: 0 });
    }
    const g = map.get(key);
    g.signals += 1;
    g.wins += s.rawWins || 0;
    g.losses += s.rawLosses || 0;
    g.staked = round2(g.staked + s.amount);
    g.pnl = round2(g.pnl + s.pnl);
  }
  return [...map.values()]
    .sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0))
    .map((g) => {
      const total = g.wins + g.losses;
      return { ...g, accuracy: total > 0 ? round2((g.wins / total) * 100) : 0 };
    });
}

function computeStats(signals, meta) {
  const totalRawWins = signals.reduce((a, s) => a + (s.rawWins || 0), 0);
  const totalRawLosses = signals.reduce((a, s) => a + (s.rawLosses || 0), 0);
  const totalRawTrades = totalRawWins + totalRawLosses;
  const totalPnl = round2(signals.reduce((a, s) => a + s.pnl, 0));
  const totalStaked = round2(signals.reduce((a, s) => a + s.amount, 0));

  const daily = aggregate(signals, (s) => s.dayKey, (k) => k);
  const weekly = aggregate(signals, (s) => s.weekStart, (k, s) => `${k} to ${s.weekEnd}`);
  const monthly = aggregate(signals, (s) => s.monthKey, (k) => k);

  const pairMap = new Map();
  for (const s of signals) {
    if (!pairMap.has(s.pair)) pairMap.set(s.pair, []);
    pairMap.get(s.pair).push(s);
  }
  const pairs = [...pairMap.entries()]
    .map(([pair, list]) => {
      const pRawWins = list.reduce((a, s) => a + (s.rawWins || 0), 0);
      const pRawLosses = list.reduce((a, s) => a + (s.rawLosses || 0), 0);
      const pRawTotal = pRawWins + pRawLosses;
      return {
        pair,
        signals: list.length,
        wins: pRawWins,
        losses: pRawLosses,
        staked: round2(list.reduce((a, s) => a + s.amount, 0)),
        pnl: round2(list.reduce((a, s) => a + s.pnl, 0)),
        accuracy: pRawTotal > 0 ? round2((pRawWins / pRawTotal) * 100) : 0,
      };
    })
    .sort((a, b) => b.pnl - a.pnl);

  return {
    meta,
    summary: {
      signals: signals.length,
      wins: totalRawWins,
      losses: totalRawLosses,
      accuracy: totalRawTrades > 0 ? round2((totalRawWins / totalRawTrades) * 100) : 0,
      totalPnl,
      totalStaked,
      rawRows: meta.rawRows,
    },
    daily,
    weekly,
    monthly,
    pairs,
    firstDate: daily.length ? daily[0].key : null,
    lastDate: daily.length ? daily[daily.length - 1].key : null,
  };
}

function formatDateKey(key) {
  const [y, m, d] = key.split('-');
  return `${pad(m)}/${pad(d)}/${y}`;
}

function formatWeekLabel(label) {
  const [a, b] = label.split(' to ');
  return `${formatDateKey(a)} – ${formatDateKey(b)}`;
}

function formatMonthLabel(key) {
  const [y, m] = key.split('-');
  const names = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${names[Number(m) - 1]} ${y}`;
}

module.exports = {
  normalizeRows,
  buildSignals,
  computeStats,
  formatDateKey,
  formatWeekLabel,
  formatMonthLabel,
  config,
};
