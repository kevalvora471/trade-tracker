import { useEffect, useMemo, useState } from 'react';
import UploadBox from './components/UploadBox.jsx';
import SummaryCards from './components/SummaryCards.jsx';
import PnlChart from './components/PnlChart.jsx';
import AccuracyChart from './components/AccuracyChart.jsx';
import CalendarView from './components/CalendarView.jsx';
import BreakdownTable from './components/BreakdownTable.jsx';
import PairTable from './components/PairTable.jsx';
import { fmtDay, fmtWeek, fmtMonth, fmtPct, fmtInt, fmtDateKey, monthList } from './format.js';

const TABS = [
  { id: 'upload', label: 'Upload' },
  { id: 'overview', label: 'Overview' },
  { id: 'calendar', label: 'Charts' },
  { id: 'breakdown', label: 'By Pair' },
];

export default function App() {
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState('upload');
  const [period, setPeriod] = useState('day');
  const [month, setMonth] = useState('all');
  const [year, setYear] = useState('all');
  const [loadError, setLoadError] = useState('');

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch('/api/trades');
        if (res.ok) {
          const data = await res.json();
          setStats(data);
          setTab('overview');
        }
      } catch (e) {
        setLoadError('Cannot reach the server. Make sure `npm run server` is running.');
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const labelFn = period === 'day' ? fmtDay : period === 'week' ? fmtWeek : fmtMonth;
  const PERIOD_KEYS = { day: 'daily', week: 'weekly', month: 'monthly' };

  const months = useMemo(() => (stats ? monthList(stats.daily) : []), [stats]);
  const years = useMemo(() => {
    const set = new Set(months.map((m) => m.slice(0, 4)));
    return [...set].sort((a, b) => (a < b ? 1 : a > b ? -1 : 0));
  }, [months]);

  useEffect(() => {
    if (months.length) setMonth(months[0]);
  }, [months]);

  const filtered = useMemo(() => {
    if (!stats) return { daily: [], weekly: [], monthly: [] };
    return {
      daily: month === 'all' ? stats.daily : stats.daily.filter((d) => (d.key || '').startsWith(month)),
      weekly:
        month === 'all'
          ? stats.weekly
          : stats.weekly.filter((w) => {
              const [start, end] = String(w.label || w.key || '').split(' to ');
              return (start || '').startsWith(month) || (end || '').startsWith(month);
            }),
      monthly: year === 'all' ? stats.monthly : stats.monthly.filter((m) => (m.key || '').startsWith(year)),
    };
  }, [stats, month, year]);

  const chartData = stats ? filtered[PERIOD_KEYS[period]] : [];

  const filterSelect = period === 'month' ? (
    years.length > 0 && (
      <select
        className="month-select"
        value={year}
        onChange={(e) => setYear(e.target.value)}
        title="Filter monthly data to a year"
      >
        <option value="all">All years</option>
        {years.map((y) => (
          <option key={y} value={y}>{y}</option>
        ))}
      </select>
    )
  ) : (
    months.length > 0 && (
      <select
        className="month-select"
        value={month}
        onChange={(e) => setMonth(e.target.value)}
        title="Filter data to a month"
      >
        <option value="all">All months</option>
        {months.map((m) => (
          <option key={m} value={m}>{fmtMonth(m)}</option>
        ))}
      </select>
    )
  );

  const clearData = () => {
    setStats(null);
    setTab('upload');
  };

  const navTab = (id) => {
    if (id !== 'upload' && !stats) return;
    setTab(id);
  };

  return (
    <div className="app">
      <header className="topbar">
        <h1>📊 QStats</h1>
        <nav>
          {TABS.map((t) => (
            <button
              key={t.id}
              className={`nav ${tab === t.id ? 'active' : ''}`}
              onClick={() => navTab(t.id)}
            >
              {t.label}
            </button>
          ))}
        </nav>
      </header>

      {loadError && <div className="error banner">{loadError}</div>}

      {loading ? (
        <p className="muted center">Loading…</p>
      ) : tab === 'upload' || !stats ? (
        <UploadBox
          hasData={!!stats}
          meta={stats?.meta}
          onUploaded={(s) => {
            setStats(s);
            setTab('overview');
          }}
          onCleared={clearData}
        />
      ) : tab === 'overview' ? (
        <div className="page">
          <div className="meta-line muted">
            {stats.meta.fileName} · {fmtInt(stats.summary.signals)} signals ({fmtInt(stats.summary.rawRows)} raw rows) · grouped in {stats.meta.targetTZ} · {fmtDateKey(stats.firstDate)} → {fmtDateKey(stats.lastDate)}
          </div>
          <SummaryCards summary={stats.summary} />

          <CalendarView daily={stats.daily} lastDate={stats.lastDate} />

          <BreakdownTable
            daily={filtered.daily}
            weekly={filtered.weekly}
            monthly={filtered.monthly}
            period={period}
            onPeriodChange={setPeriod}
            filter={filterSelect}
          />
        </div>
      ) : tab === 'calendar' ? (
        <div className="page">
          <div className="meta-line muted">
            Overall accuracy: <strong>{fmtPct(stats.summary.accuracy)}</strong> · total P&L:{' '}
            <strong className={stats.summary.totalPnl >= 0 ? 'pos' : 'neg'}>${stats.summary.totalPnl.toFixed(2)}</strong> · hover a day for details
          </div>

          <div className="card">
            <div className="chart-head">
              <h3>Profit / Loss per period</h3>
              <div className="chart-controls">
                {filterSelect}
                <div className="tabs">
                  {['day', 'week', 'month'].map((p) => (
                    <button
                      key={p}
                      className={`tab ${period === p ? 'active' : ''}`}
                      onClick={() => setPeriod(p)}
                    >
                      {p === 'day' ? 'Daily' : p === 'week' ? 'Weekly' : 'Monthly'}
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <PnlChart data={chartData} labelFn={labelFn} />
          </div>

          <div className="card">
            <h3>Accuracy trend</h3>
            <AccuracyChart data={chartData} labelFn={labelFn} />
          </div>
        </div>
      ) : (
        <div className="page">
          <PairTable pairs={stats.pairs} />
        </div>
      )}
    </div>
  );
}
