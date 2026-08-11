export function fmtMoney(n) {
  if (n == null || Number.isNaN(n)) return '—';
  const sign = n < 0 ? '-' : '';
  const abs = Math.abs(n);
  const s = abs.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `${sign}$${s}`;
}

export function fmtPct(n) {
  if (n == null || Number.isNaN(n)) return '—';
  return `${n.toFixed(2)}%`;
}

export function fmtInt(n) {
  if (n == null || Number.isNaN(n)) return '—';
  return n.toLocaleString('en-US');
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const parseYMD = (k) => {
  const parts = String(k || '').split('-');
  if (parts.length < 3 || !/^\d+$/.test(parts[2])) return null;
  return parts.slice(0, 3).map(Number);
};

const fmtShort = (k) => {
  const p = parseYMD(k);
  return p ? `${p[2]} ${MONTHS[p[1] - 1]}` : '—';
};

export function fmtDay(key) {
  const p = parseYMD(key);
  if (!p) return '—';
  return `${p[2]} ${MONTHS[p[1] - 1]} ${p[0]}`;
}

export function fmtDateKey(key) {
  const parts = String(key || '').split('-');
  if (parts.length < 3 || !/^\d+$/.test(parts[2])) return key || '—';
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export function fmtMonth(key) {
  const parts = String(key || '').split('-');
  if (parts.length < 2 || !/^\d+$/.test(parts[1])) return '—';
  const [y, m] = parts.map(Number);
  return `${MONTHS[m - 1]} ${y}`;
}

export function fmtWeek(label) {
  if (!label) return '—';
  const [a, b] = String(label).split(' to ');
  if (!b) return fmtShort(a);
  return `${fmtShort(a)} – ${fmtShort(b)}`;
}

export function fmtDateTime(iso) {
  if (!iso) return '—';
  return new Date(iso).toLocaleString('en-US', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

const parseYMDKey = (k) => {
  const parts = String(k || '').split('-');
  if (parts.length < 3 || !/^\d+$/.test(parts[2])) return null;
  return parts.slice(0, 3).map(Number);
};

const pad2 = (n) => String(n).padStart(2, '0');

const ymd = (dt) => `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}-${pad2(dt.getUTCDate())}`;

const step = (dt, kind) => {
  if (kind === 'week') dt.setUTCDate(dt.getUTCDate() + 7);
  else if (kind === 'month') dt.setUTCMonth(dt.getUTCMonth() + 1);
  else dt.setUTCDate(dt.getUTCDate() + 1);
};

const emptyEntry = (key, label) => ({
  key,
  label,
  signals: 0,
  wins: 0,
  losses: 0,
  staked: 0,
  pnl: 0,
  accuracy: null,
});

export function fillGaps(list, kind, firstKey, lastKey) {
  if (!list || !list.length) return [];
  const map = new Map(list.map((d) => [d.key, d]));

  const first = parseYMDKey(kind === 'month' ? `${list[0].key}-01` : list[0].key);
  const last = parseYMDKey(kind === 'month' ? `${list[list.length - 1].key}-01` : list[list.length - 1].key);
  if (!first || !last) return [...list];

  if (kind === 'week') {
    const out = [];
    for (const dt = new Date(Date.UTC(first[0], first[1] - 1, first[2])); dt <= new Date(Date.UTC(last[0], last[1] - 1, last[2])); step(dt, 'week')) {
      const key = ymd(dt);
      const end = ymd(new Date(Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth(), dt.getUTCDate() + 6)));
      out.push(map.get(key) || emptyEntry(key, `${key} to ${end}`));
    }
    return out;
  }

  if (kind === 'month') {
    const out = [];
    for (let y = first[0], m = first[1]; y < last[0] || (y === last[0] && m <= last[1]); ) {
      const key = `${y}-${pad2(m)}`;
      out.push(map.get(key) || emptyEntry(key, key));
      m += 1;
      if (m > 12) { m = 1; y += 1; }
    }
    return out;
  }

  const out = [];
  for (const dt = new Date(Date.UTC(first[0], first[1] - 1, first[2])); dt <= new Date(Date.UTC(last[0], last[1] - 1, last[2])); step(dt, 'day')) {
    const key = ymd(dt);
    out.push(map.get(key) || emptyEntry(key, key));
  }
  return out;
}

export function monthList(daily) {
  const seen = new Set();
  for (const d of daily || []) {
    const parts = String(d.key || '').split('-');
    if (parts.length >= 2 && /^\d+$/.test(parts[1])) seen.add(`${parts[0]}-${parts[1]}`);
  }
  return [...seen].sort((a, b) => (a < b ? 1 : a > b ? -1 : 0));
}

export function fillMonthDays(daily, monthKey) {
  const parts = String(monthKey || '').split('-');
  if (parts.length < 2 || !/^\d+$/.test(parts[1])) return [];
  const y = Number(parts[0]);
  const m = Number(parts[1]);
  const map = new Map((daily || []).map((d) => [d.key, d]));
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const out = [];
  for (let d = 1; d <= daysInMonth; d++) {
    const key = `${y}-${pad2(m)}-${pad2(d)}`;
    out.push(map.get(key) || emptyEntry(key, key));
  }
  return out;
}
