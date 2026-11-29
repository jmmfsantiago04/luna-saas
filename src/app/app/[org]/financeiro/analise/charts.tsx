"use client";

import type { ReactNode } from "react";
import { Bar, BarChart, CartesianGrid, Line, LineChart, XAxis, YAxis } from "recharts";
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import { formatBRL } from "@/lib/money";

export type ComparisonPoint = {
  month: string;
  monthLabel: string;
  received: number;
  expected: number;
};

export type CumulativePoint = {
  month: string;
  monthLabel: string;
  cumulative: number;
};

const comparisonConfig = {
  received: { label: "Recebido", color: "var(--chart-1)" },
  expected: { label: "Previsto", color: "var(--chart-2)" },
} satisfies ChartConfig;

const cumulativeConfig = {
  cumulative: { label: "Recebido acumulado", color: "var(--chart-3)" },
} satisfies ChartConfig;

function formatAxisReais(value: number): string {
  return formatBRL(Math.round(value * 100));
}

function MoneyTooltip({
  value,
  label,
}: {
  value: unknown;
  label: ReactNode;
}) {
  return (
    <>
      <span className="text-muted-foreground">{label}</span>
      <span className="ml-auto font-mono font-medium text-foreground tabular-nums">
        {typeof value === "number" ? formatAxisReais(value) : String(value ?? "")}
      </span>
    </>
  );
}

export function MonthlyComparisonChart({ data }: { data: ComparisonPoint[] }) {
  return (
    <ChartContainer config={comparisonConfig} className="min-h-[240px] w-full">
      <BarChart accessibilityLayer data={data}>
        <CartesianGrid vertical={false} />
        <XAxis dataKey="monthLabel" tickLine={false} axisLine={false} tickMargin={8} />
        <YAxis
          tickLine={false}
          axisLine={false}
          width={88}
          tickFormatter={formatAxisReais}
        />
        <ChartTooltip
          content={
            <ChartTooltipContent
              formatter={(value, name) => (
                <MoneyTooltip
                  value={value}
                  label={
                    name === "expected"
                      ? comparisonConfig.expected.label
                      : comparisonConfig.received.label
                  }
                />
              )}
            />
          }
        />
        <ChartLegend content={<ChartLegendContent />} />
        <Bar dataKey="received" fill="var(--color-received)" radius={4} />
        <Bar dataKey="expected" fill="var(--color-expected)" radius={4} />
      </BarChart>
    </ChartContainer>
  );
}

export function CumulativeReceivedChart({ data }: { data: CumulativePoint[] }) {
  return (
    <ChartContainer config={cumulativeConfig} className="min-h-[240px] w-full">
      <LineChart accessibilityLayer data={data}>
        <CartesianGrid vertical={false} />
        <XAxis dataKey="monthLabel" tickLine={false} axisLine={false} tickMargin={8} />
        <YAxis
          tickLine={false}
          axisLine={false}
          width={88}
          tickFormatter={formatAxisReais}
        />
        <ChartTooltip
          content={
            <ChartTooltipContent
              formatter={(value) => (
                <MoneyTooltip value={value} label={cumulativeConfig.cumulative.label} />
              )}
            />
          }
        />
        <Line
          type="monotone"
          dataKey="cumulative"
          stroke="var(--color-cumulative)"
          strokeWidth={2}
          dot={false}
        />
      </LineChart>
    </ChartContainer>
  );
}
