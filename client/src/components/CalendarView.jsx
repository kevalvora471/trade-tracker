import { useMemo, useState } from 'react';
import { fmtMoney, fmtPct, fmtDay, fmtMonth } from '../format.js';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export default function CalendarView({ daily, lastDate }) {
  const initial = useMemo(() => {
    if (lastDate) {
      const [y, m] = lastDate.split('-').map(Number);
      return { y, m };
    }
    const now = new Date();
    return { y: now.getFullYear(), m: now.getMonth() + 1 };
  }, [lastDate]);

  const [view, setView] = useState(initial);

  const byDay = useMemo(() => {
    const map = {};
    for (const d of daily || []) map[d.key] = d;
    return map;
  }, [daily]);

  const cells = useMemo(() => {
    const y = view.y;
    const m = view.m;
    const firstDow = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7;
    const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const arr = [];
    for (let i = 0; i < firstDow; i++) arr.push(null);
    for (let d = 1; d <= daysInMonth; d++) arr.push(d);
    while (arr.length % 7 !== 0) arr.push(null);
    return arr;
  }, [view]);

  const monthItems = useMemo(
    () =>
      (daily || []).filter((d) => {
        const [y, m] = d.key.split('-').map(Number);
        return y === view.y && m === view.m;
      }),
    [daily, view]
  );

  const monthPnl = monthItems.reduce((a, d) => a + d.pnl, 0);
  const monthSignals = monthItems.reduce((a, d) => a + d.signals, 0);
  const monthWins = monthItems.reduce((a, d) => a + d.wins, 0);
  const monthLosses = monthItems.reduce((a, d) => a + d.losses, 0);
  const monthTradeTotal = monthWins + monthLosses;

  const nav = (delta) => {
    setView((v) => {
      let m = v.m + delta;
      let y = v.y;
      if (m < 1) { m = 12; y -= 1; }
      if (m > 12) { m = 1; y += 1; }
      return { y, m };
    });
  };

  const key = (d) => `${view.y}-${String(view.m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

  return (
    <div className="card">
      <div className="cal-header">
        <div className="cal-nav">
          <button className="btn" onClick={() => nav(-1)}>◀</button>
          <h2>{fmtMonth(`${view.y}-${String(view.m).padStart(2, '0')}`)}</h2>
          <button className="btn" onClick={() => nav(1)}>▶</button>
        </div>
        <div className="cal-summary">
          <span>Net P&L: <strong className={monthPnl >= 0 ? 'pos' : 'neg'}>{fmtMoney(monthPnl)}</strong></span>
          <span>Signals: <strong>{monthSignals}</strong></span>
          <span>Wins/Losses: <strong>{monthWins} / {monthLosses}</strong></span>
          <span>Accuracy: <strong>{monthTradeTotal ? fmtPct((monthWins / monthTradeTotal) * 100) : '—'}</strong></span>
        </div>
      </div>

      <div className="cal-grid">
        {WEEKDAYS.map((w) => (
          <div key={w} className="cal-dow">{w}</div>
        ))}
        {cells.map((d, i) => {
          if (d === null) return <div key={`b${i}`} className="cal-cell blank" />;
          const item = byDay[key(d)];
          const pnl = item?.pnl ?? null;
          let cls = 'cal-cell';
          if (item) cls += pnl >= 0 ? ' win' : pnl < 0 ? ' loss' : '';
          const title = item
            ? `${fmtDay(item.key)} — P&L ${fmtMoney(pnl)} · ${item.signals} signals (${item.wins}W/${item.losses}L) · acc ${fmtPct(item.accuracy)}`
            : '';
          return (
            <div key={d} className={cls} title={title}>
              <div className="cal-day">{d}</div>
              {item && (
                <div className="cal-pnl">
                  {pnl > 0 ? '+' : ''}{fmtMoney(pnl)}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
