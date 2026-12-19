import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

const axisStyle = {
  axisLine: false,
  tickLine: false,
  tick: { fill: '#64748b', fontSize: 12, fontWeight: 700 },
};

export function PerformanceArea({ data }) {
  return (
    <ResponsiveContainer width="100%" height={280}>
      <AreaChart data={data} margin={{ top: 12, right: 16, left: -16, bottom: 0 }}>
        <CartesianGrid stroke="#e2e8f0" vertical={false} />
        <XAxis dataKey="name" {...axisStyle} />
        <YAxis {...axisStyle} />
        <Tooltip contentStyle={{ borderRadius: 8, borderColor: '#e2e8f0', boxShadow: '0 8px 24px rgba(15,23,42,.08)' }} />
        <Area type="monotone" dataKey="score" stroke="#079455" fill="#d9fbe9" strokeWidth={2} />
        <Area type="monotone" dataKey="quality" stroke="#7f56d9" fill="#eadcff" strokeWidth={2} />
      </AreaChart>
    </ResponsiveContainer>
  );
}

export function VolumeBars({ data }) {
  return (
    <ResponsiveContainer width="100%" height={240}>
      <BarChart data={data} margin={{ top: 12, right: 16, left: -16, bottom: 0 }}>
        <CartesianGrid stroke="#e2e8f0" vertical={false} />
        <XAxis dataKey="name" {...axisStyle} />
        <YAxis {...axisStyle} />
        <Tooltip contentStyle={{ borderRadius: 8, borderColor: '#e2e8f0', boxShadow: '0 8px 24px rgba(15,23,42,.08)' }} />
        <Bar dataKey="value" fill="#0f172a" radius={[6, 6, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  );
}
