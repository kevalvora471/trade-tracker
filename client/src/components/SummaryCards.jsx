import { fmtMoney, fmtPct, fmtInt } from '../format.js';

export default function SummaryCards({ summary }) {
  if (!summary) return null;
  const cards = [
    { label: 'Accuracy', value: fmtPct(summary.accuracy), cls: summary.accuracy >= 50 ? 'pos' : 'neg', sub: `${fmtInt(summary.wins)} wins` },
    { label: 'Total P&L', value: fmtMoney(summary.totalPnl), cls: summary.totalPnl >= 0 ? 'pos' : 'neg', sub: 'net profit / loss' },
    { label: 'Signals', value: fmtInt(summary.signals), cls: '', sub: `${fmtInt(summary.rawRows)} raw rows` },
    { label: 'Wins / Losses', value: `${fmtInt(summary.wins)} / ${fmtInt(summary.losses)}`, cls: '', sub: 'individual trade outcomes' },
    { label: 'Total Staked', value: fmtMoney(summary.totalStaked), cls: '', sub: 'sum of all amounts' },
  ];
  return (
    <div className="summary-grid">
      {cards.map((c) => (
        <div key={c.label} className="card summary-card">
          <div className="summary-label">{c.label}</div>
          <div className={`summary-value ${c.cls}`}>{c.value}</div>
          <div className="summary-sub">{c.sub}</div>
        </div>
      ))}
    </div>
  );
}
