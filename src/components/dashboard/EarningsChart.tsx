import { useState, useMemo } from "react";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, LineChart, Line, Legend } from "recharts";
import { Button } from "@/components/ui/button";
import { Calendar, TrendingUp } from "lucide-react";
import { Input } from "@/components/ui/input";

interface OrderData {
  id: string;
  created_at: string;
  total?: number;
  agent_commission?: number;
  transport_fee?: number;
  platform_fee?: number;
  status: string;
}

interface EarningsChartProps {
  orders: OrderData[];
  earningsField: "total" | "agent_commission" | "transport_fee" | "platform_fee";
  earningsLabel?: string;
  secondaryField?: "total" | "agent_commission" | "transport_fee" | "platform_fee";
  secondaryLabel?: string;
  completedStatuses?: string[];
}

type DateRange = "7d" | "30d" | "90d" | "custom";

export default function EarningsChart({
  orders,
  earningsField,
  earningsLabel = "Earnings",
  secondaryField,
  secondaryLabel,
  completedStatuses = ["delivered", "buyer_confirmed"],
}: EarningsChartProps) {
  const [range, setRange] = useState<DateRange>("30d");
  const [customFrom, setCustomFrom] = useState("");
  const [customTo, setCustomTo] = useState("");

  const { chartData, totalEarnings, totalOrders, secondaryTotal } = useMemo(() => {
    const now = new Date();
    let from: Date;
    let to = new Date(now);

    if (range === "custom" && customFrom && customTo) {
      from = new Date(customFrom);
      to = new Date(customTo);
      to.setHours(23, 59, 59, 999);
    } else {
      const days = range === "7d" ? 7 : range === "90d" ? 90 : 30;
      from = new Date(now);
      from.setDate(from.getDate() - days);
    }

    const filtered = orders.filter(o => {
      const d = new Date(o.created_at);
      return d >= from && d <= to && completedStatuses.includes(o.status);
    });

    // Group by date
    const dayMap: Record<string, { earnings: number; orders: number; secondary: number }> = {};
    const cursor = new Date(from);
    while (cursor <= to) {
      const key = cursor.toISOString().split("T")[0];
      dayMap[key] = { earnings: 0, orders: 0, secondary: 0 };
      cursor.setDate(cursor.getDate() + 1);
    }

    for (const o of filtered) {
      const key = o.created_at.split("T")[0];
      if (!dayMap[key]) dayMap[key] = { earnings: 0, orders: 0, secondary: 0 };
      dayMap[key].earnings += (o as any)[earningsField] || 0;
      dayMap[key].orders += 1;
      if (secondaryField) dayMap[key].secondary += (o as any)[secondaryField] || 0;
    }

    const data = Object.entries(dayMap)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, v]) => ({
        date: new Date(date).toLocaleDateString("en-US", { month: "short", day: "numeric" }),
        [earningsLabel]: v.earnings,
        Orders: v.orders,
        ...(secondaryField ? { [secondaryLabel || "Secondary"]: v.secondary } : {}),
      }));

    return {
      chartData: data,
      totalEarnings: filtered.reduce((s, o) => s + ((o as any)[earningsField] || 0), 0),
      totalOrders: filtered.length,
      secondaryTotal: secondaryField ? filtered.reduce((s, o) => s + ((o as any)[secondaryField] || 0), 0) : 0,
    };
  }, [orders, range, customFrom, customTo, earningsField, secondaryField, completedStatuses]);

  const ranges: { key: DateRange; label: string }[] = [
    { key: "7d", label: "7 Days" },
    { key: "30d", label: "30 Days" },
    { key: "90d", label: "90 Days" },
    { key: "custom", label: "Custom" },
  ];

  return (
    <div className="rounded-xl border bg-card p-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-2">
          <TrendingUp className="h-5 w-5 text-primary" />
          <h3 className="font-semibold text-foreground">Analytics</h3>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {ranges.map(r => (
            <Button
              key={r.key}
              size="sm"
              variant={range === r.key ? "default" : "outline"}
              onClick={() => setRange(r.key)}
              className="text-xs h-8 rounded-lg"
            >
              {r.label}
            </Button>
          ))}
        </div>
      </div>

      {range === "custom" && (
        <div className="flex gap-2 mb-4 items-center flex-wrap">
          <Calendar className="h-4 w-4 text-muted-foreground" />
          <Input type="date" value={customFrom} onChange={e => setCustomFrom(e.target.value)} className="w-auto h-8 text-xs" />
          <span className="text-muted-foreground text-xs">to</span>
          <Input type="date" value={customTo} onChange={e => setCustomTo(e.target.value)} className="w-auto h-8 text-xs" />
        </div>
      )}

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mb-4">
        <div className="rounded-lg bg-primary/5 p-3">
          <p className="text-xs text-muted-foreground">{earningsLabel}</p>
          <p className="text-lg font-bold text-primary">{totalEarnings.toLocaleString()} RWF</p>
        </div>
        <div className="rounded-lg bg-primary/5 p-3">
          <p className="text-xs text-muted-foreground">Orders</p>
          <p className="text-lg font-bold text-foreground">{totalOrders}</p>
        </div>
        {secondaryField && (
          <div className="rounded-lg bg-accent/10 p-3">
            <p className="text-xs text-muted-foreground">{secondaryLabel}</p>
            <p className="text-lg font-bold text-accent-foreground">{secondaryTotal.toLocaleString()} RWF</p>
          </div>
        )}
      </div>

      <div className="h-[250px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={chartData} margin={{ top: 5, right: 10, left: 0, bottom: 5 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
            <XAxis dataKey="date" tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }} />
            <YAxis tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }} />
            <Tooltip
              contentStyle={{
                backgroundColor: "hsl(var(--card))",
                border: "1px solid hsl(var(--border))",
                borderRadius: "8px",
                fontSize: "12px",
                color: "hsl(var(--foreground))",
              }}
              formatter={(value: number) => [`${value.toLocaleString()} RWF`, undefined]}
            />
            <Legend wrapperStyle={{ fontSize: "11px" }} />
            <Bar dataKey={earningsLabel} fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
            {secondaryField && (
              <Bar dataKey={secondaryLabel || "Secondary"} fill="hsl(var(--accent))" radius={[4, 4, 0, 0]} />
            )}
          </BarChart>
        </ResponsiveContainer>
      </div>

      <div className="mt-4 h-[180px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={chartData} margin={{ top: 5, right: 10, left: 0, bottom: 5 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
            <XAxis dataKey="date" tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }} />
            <YAxis tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }} />
            <Tooltip
              contentStyle={{
                backgroundColor: "hsl(var(--card))",
                border: "1px solid hsl(var(--border))",
                borderRadius: "8px",
                fontSize: "12px",
                color: "hsl(var(--foreground))",
              }}
            />
            <Line type="monotone" dataKey="Orders" stroke="hsl(var(--market-warm))" strokeWidth={2} dot={{ r: 3 }} />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
