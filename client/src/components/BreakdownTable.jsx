import { useMemo, useState } from 'react';
import { fmtMoney, fmtPct, fmtInt, fmtDay, fmtMonth, fmtWeek } from '../format.js';

const COLS = [
  { key: 'label', label: 'Period' },
  { key: 'signals', label: 'Signals' },
  { key: 'wins', label: 'Wins' },
  { key: 'losses', label: 'Losses' },
  { key: 'accuracy', label: 'Accuracy' },
  { key: 'staked', label: 'Staked' },
  { key: 'pnl', label: 'P&L' },
];

export default function BreakdownTable({ daily, weekly, monthly, period, onPeriodChange, filter }) {
  const [sortKey, setSortKey] = useState('label');
  const [sortDir, setSortDir] = useState(1);

  const data = period === 'day' ? daily : period === 'week' ? weekly : monthly;
  const labelFn = period === 'day' ? fmtDay : period === 'week' ? fmtWeek : fmtMonth;

  const rows = useMemo(() => {
    const sorted = [...(data || [])].sort((a, b) => {
      const av = a[sortKey];
      const bv = b[sortKey];
      if (typeof av === 'string') return av.localeCompare(bv) * sortDir;
      return (av - bv) * sortDir;
    });
    return sorted;
  }, [data, sortKey, sortDir]);

  const total = useMemo(() => {
    const t = { signals: 0, wins: 0, losses: 0, staked: 0, pnl: 0 };
    for (const d of data || []) {
      t.signals += d.signals;
      t.wins += d.wins;
      t.losses += d.losses;
      t.staked += d.staked;
      t.pnl += d.pnl;
    }
    t.accuracy = (t.wins + t.losses) ? (t.wins / (t.wins + t.losses)) * 100 : 0;
    return t;
  }, [data]);

  const onSort = (key) => {
    if (key === sortKey) setSortDir((d) => -d);
    else {
      setSortKey(key);
      setSortDir(key === 'label' ? 1 : -1);
    }
  };

  return (
    <div className="card">
      <div className="chart-head">
        <div className="tabs">
          {['day', 'week', 'month'].map((p) => (
            <button
              key={p}
              className={`tab ${period === p ? 'active' : ''}`}
              onClick={() => onPeriodChange(p)}
            >
              {p === 'day' ? 'Daily' : p === 'week' ? 'Weekly' : 'Monthly'}
            </button>
          ))}
        </div>
        {filter && <div className="chart-controls">{filter}</div>}
      </div>

      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              {COLS.map((c) => (
                <th key={c.key} onClick={() => onSort(c.key)} className="sortable">
                  {c.label}
                  {sortKey === c.key ? (sortDir === 1 ? ' ▲' : ' ▼') : ''}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={r.key + '-' + i}>
                <td>{labelFn(r.label)}</td>
                <td>{fmtInt(r.signals)}</td>
                <td>{fmtInt(r.wins)}</td>
                <td>{fmtInt(r.losses)}</td>
                <td>{fmtPct(r.accuracy)}</td>
                <td>{fmtMoney(r.staked)}</td>
                <td className={r.pnl >= 0 ? 'pos' : 'neg'}>{fmtMoney(r.pnl)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <td><strong>Total</strong></td>
              <td>{fmtInt(total.signals)}</td>
              <td>{fmtInt(total.wins)}</td>
              <td>{fmtInt(total.losses)}</td>
              <td>{fmtPct(total.accuracy)}</td>
              <td>{fmtMoney(total.staked)}</td>
              <td className={total.pnl >= 0 ? 'pos' : 'neg'}>{fmtMoney(total.pnl)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
}
