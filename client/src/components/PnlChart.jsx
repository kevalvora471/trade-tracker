import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ReferenceLine,
  CartesianGrid,
  Cell,
} from 'recharts';
import { fmtMoney } from '../format.js';

export default function PnlChart({ data, labelFn }) {
  if (!data || !data.length) return <p className="muted">No data.</p>;
  return (
    <ResponsiveContainer width="100%" height={280}>
      <BarChart data={data} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#eee" />
        <XAxis
          dataKey="label"
          tickFormatter={labelFn}
          tick={{ fontSize: 11 }}
          interval="preserveStartEnd"
          minTickGap={30}
        />
        <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => `$${v}`} width={70} />
        <Tooltip
          formatter={(value) => [fmtMoney(value), 'P&L']}
          labelFormatter={labelFn}
          cursor={{ fill: 'rgba(0,0,0,0.04)' }}
        />
        <ReferenceLine y={0} stroke="#999" />
        <Bar dataKey="pnl" radius={[3, 3, 0, 0]} maxBarSize={40}>
          {data.map((d, i) => (
            <Cell key={i} fill={d.pnl >= 0 ? '#16a34a' : '#dc2626'} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}
