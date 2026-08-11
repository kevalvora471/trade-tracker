import { useMemo, useState } from 'react';
import { fmtMoney, fmtPct, fmtInt } from '../format.js';

const COLS = [
  { key: 'pair', label: 'Pair' },
  { key: 'signals', label: 'Signals' },
  { key: 'wins', label: 'Wins' },
  { key: 'losses', label: 'Losses' },
  { key: 'accuracy', label: 'Accuracy' },
  { key: 'staked', label: 'Staked' },
  { key: 'pnl', label: 'P&L' },
];

export default function PairTable({ pairs }) {
  const [sortKey, setSortKey] = useState('pnl');
  const [sortDir, setSortDir] = useState(-1);

  const rows = useMemo(() => {
    return [...(pairs || [])].sort((a, b) => {
      const av = a[sortKey];
      const bv = b[sortKey];
      if (typeof av === 'string') return av.localeCompare(bv) * sortDir;
      return (av - bv) * sortDir;
    });
  }, [pairs, sortKey, sortDir]);

  const onSort = (key) => {
    if (key === sortKey) setSortDir((d) => -d);
    else {
      setSortKey(key);
      setSortDir(key === 'pair' ? 1 : -1);
    }
  };

  return (
    <div className="card">
      <h3>Performance by trading pair</h3>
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
            {rows.map((r) => (
              <tr key={r.pair}>
                <td>{r.pair}</td>
                <td>{fmtInt(r.signals)}</td>
                <td>{fmtInt(r.wins)}</td>
                <td>{fmtInt(r.losses)}</td>
                <td>{fmtPct(r.accuracy)}</td>
                <td>{fmtMoney(r.staked)}</td>
                <td className={r.pnl >= 0 ? 'pos' : 'neg'}>{fmtMoney(r.pnl)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
