import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip, CartesianGrid, BarChart, Bar, PieChart, Pie, Cell, Legend } from 'recharts';

const shortDay = (d) => new Date(`${d}T00:00:00`).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });
const tooltipStyle = { borderRadius: 12, border: '1px solid #e2e8f0', fontSize: 12 };

export function BookingsAreaChart({ data, dataKey = 'bookings', label = 'Bookings', color = '#00cc74', height = 240 }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <AreaChart data={data} margin={{ top: 10, right: 8, left: -18, bottom: 0 }}>
        <defs>
          <linearGradient id={`g-${dataKey}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity={0.35} />
            <stop offset="100%" stopColor={color} stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
        <XAxis dataKey="day" tickFormatter={shortDay} tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} minTickGap={16} />
        <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
        <Tooltip contentStyle={tooltipStyle} labelFormatter={shortDay} formatter={(v) => [Number(v).toLocaleString(), label]} />
        <Area type="monotone" dataKey={dataKey} stroke={color} strokeWidth={2.5} fill={`url(#g-${dataKey})`} />
      </AreaChart>
    </ResponsiveContainer>
  );
}

export function StackedBarChart({ data, bars, height = 240 }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ top: 10, right: 8, left: -18, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
        <XAxis dataKey="day" tickFormatter={shortDay} tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} minTickGap={16} />
        <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
        <Tooltip contentStyle={tooltipStyle} labelFormatter={shortDay} />
        <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
        {bars.map((b) => <Bar key={b.key} dataKey={b.key} name={b.label} stackId="a" fill={b.color} radius={[4, 4, 0, 0]} />)}
      </BarChart>
    </ResponsiveContainer>
  );
}

const PIE_COLORS = { available: '#22e58b', reserved: '#38bdf8', occupied: '#f59e0b', maintenance: '#fb923c', offline: '#94a3b8',
  confirmed: '#38bdf8', completed: '#22e58b', cancelled: '#f87171', no_show: '#94a3b8' };

export function DonutChart({ data, nameKey, valueKey = 'count', height = 220 }) {
  const total = data.reduce((a, d) => a + d[valueKey], 0);
  return (
    <div className="relative">
      <ResponsiveContainer width="100%" height={height}>
        <PieChart>
          <Pie data={data} dataKey={valueKey} nameKey={nameKey} innerRadius="62%" outerRadius="88%" paddingAngle={2} stroke="none">
            {data.map((d) => <Cell key={d[nameKey]} fill={PIE_COLORS[d[nameKey]] || '#64748b'} />)}
          </Pie>
          <Tooltip contentStyle={tooltipStyle} formatter={(v, n) => [v, String(n).replace('_', '-')]} />
        </PieChart>
      </ResponsiveContainer>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
        <span className="font-display text-2xl font-bold">{total}</span>
        <span className="text-xs text-slate-500">total</span>
      </div>
      <div className="mt-2 flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs">
        {data.map((d) => (
          <span key={d[nameKey]} className="flex items-center gap-1.5 capitalize text-slate-600">
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: PIE_COLORS[d[nameKey]] || '#64748b' }} />
            {String(d[nameKey]).replace('_', '-')} <b className="text-navy-900">{d[valueKey]}</b>
          </span>
        ))}
      </div>
    </div>
  );
}
