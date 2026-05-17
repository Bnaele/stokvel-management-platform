"use client";

import {
  AreaChart, Area, BarChart, Bar,
  XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer,
} from "recharts";

interface DataPoint {
  period: string;
  amount: number;
  cumulative: number;
}

interface Props {
  dataPoints: DataPoint[];
}

function formatPeriod(value: string): string {
  if (!value || !value.includes("-")) return "";
  const [year, month] = value.split("-");
  const date = new Date(Number(year), Number(month) - 1);
  if (isNaN(date.getTime())) return "";
  return date.toLocaleString("default", { month: "short", year: "numeric" });
}

function formatAmount(value: number): string {
  return new Intl.NumberFormat("en-ZA", {
    style: "currency", currency: "ZAR", maximumFractionDigits: 0,
  }).format(value);
}

function formatTick(v: number): string {
  return v >= 1000 ? `R${(v / 1000).toFixed(0)}k` : `R${v}`;
}

function CustomTooltip({ active, payload, label }: any) {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-white border border-gray-100 rounded-xl shadow-lg p-3 text-sm">
      <p className="font-semibold text-gray-700 mb-2">{formatPeriod(label)}</p>
      <div className="space-y-1">
        <p className="text-emerald-600 font-medium">Cumulative: {formatAmount(payload[0]?.value)}</p>
        {payload[1] && <p className="text-gray-500">This month: {formatAmount(payload[1]?.value)}</p>}
      </div>
    </div>
  );
}

export default function SavingsGrowthChart({ dataPoints }: Props) {
  const isMultiMonth = dataPoints.length > 1;

  const commonProps = {
    data: dataPoints,
    margin: { top: 8, right: 24, left: 0, bottom: 8 },
  };

  const axes = (
    <>
      <CartesianGrid strokeDasharray="3 3" stroke="#f0fdf4" />
      <XAxis
        dataKey="period"
        tick={{ fontSize: 12, fill: "#6b7280" }}
        tickFormatter={formatPeriod}
        axisLine={{ stroke: "#e5e7eb" }}
        tickLine={false}
      />
      <YAxis
        domain={[0, "auto"]}
        tickFormatter={formatTick}
        tick={{ fontSize: 12, fill: "#6b7280" }}
        axisLine={false}
        tickLine={false}
        width={52}
      />
      <Tooltip content={<CustomTooltip />} />
    </>
  );

  return (
    <ResponsiveContainer width="100%" height={320}>
      {isMultiMonth ? (
        <AreaChart {...commonProps}>
          <defs>
            <linearGradient id="savingsGradient" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#059669" stopOpacity={0.15} />
              <stop offset="95%" stopColor="#059669" stopOpacity={0} />
            </linearGradient>
          </defs>
          {axes}
          <Area
            type="monotone"
            dataKey="cumulative"
            stroke="#059669"
            strokeWidth={2.5}
            fill="url(#savingsGradient)"
            dot={{ r: 4, fill: "#059669", strokeWidth: 0 }}
            activeDot={{ r: 6, strokeWidth: 2, stroke: "#fff" }}
          />
        </AreaChart>
      ) : (
        <BarChart {...commonProps}>
          {axes}
          <Bar
            dataKey="cumulative"
            fill="#059669"
            radius={[6, 6, 0, 0]}
            maxBarSize={80}
          />
        </BarChart>
      )}
    </ResponsiveContainer>
  );
}