import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { fmtPct } from '../format.js';

export default function AccuracyChart({ data, labelFn }) {
  if (!data || !data.length) return <p className="muted">No data.</p>;
  return (
    <ResponsiveContainer width="100%" height={220}>
      <LineChart data={data} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#eee" />
        <XAxis
          dataKey="label"
          tickFormatter={labelFn}
          tick={{ fontSize: 11 }}
          interval="preserveStartEnd"
          minTickGap={30}
        />
        <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} tickFormatter={(v) => `${v}%`} width={45} />
        <Tooltip
          formatter={(value) => [fmtPct(value), 'Accuracy']}
          labelFormatter={labelFn}
        />
        <Line
          type="monotone"
          dataKey="accuracy"
          stroke="#2563eb"
          strokeWidth={2}
          dot={false}
        />
      </LineChart>
    </ResponsiveContainer>
  );
}
