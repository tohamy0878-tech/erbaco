"use client";

import * as React from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

interface ChartDataItem {
  name: string;
  revenue: number;
  expenses: number;
  netProfit: number;
}

interface DashboardPerformanceChartProps {
  data: ChartDataItem[];
  isAr: boolean;
}

export default function DashboardPerformanceChart({
  data,
  isAr,
}: DashboardPerformanceChartProps) {
  return (
    <div className="h-[300px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={data}
          margin={{ top: 8, right: 12, left: 0, bottom: 0 }}
        >
          <CartesianGrid
            strokeDasharray="3 3"
            vertical={false}
            stroke="#e2e8f0"
          />
          <XAxis
            dataKey="name"
            tick={{ fontSize: 12, fill: "#64748b" }}
            axisLine={false}
            tickLine={false}
          />
          <YAxis
            tick={{ fontSize: 11, fill: "#64748b" }}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip
            contentStyle={{
              borderRadius: "12px",
              borderColor: "#e2e8f0",
              boxShadow: "0 12px 28px -6px rgba(15,23,42,0.12)",
              fontSize: "12px",
            }}
          />
          <Legend wrapperStyle={{ fontSize: "12px", paddingTop: "10px" }} />
          <Bar
            dataKey="revenue"
            name={isAr ? "الإيرادات" : "Revenue"}
            fill="#10b981"
            radius={[6, 6, 0, 0]}
            maxBarSize={38}
          />
          <Bar
            dataKey="expenses"
            name={isAr ? "المصروفات" : "Expenses"}
            fill="#ea580c"
            radius={[6, 6, 0, 0]}
            maxBarSize={38}
          />
          <Bar
            dataKey="netProfit"
            name={isAr ? "صافي الربح" : "Net Profit"}
            fill="#0f172a"
            radius={[6, 6, 0, 0]}
            maxBarSize={38}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
