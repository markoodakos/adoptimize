import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from "recharts";
import { ctrData } from "@/data/mockData";
import ChartTooltip from "./ChartTooltip";

const spendData = [
  { day: "Jan 1", facebook: 2100, instagram: 1400, youtube: 1050 },
  { day: "Jan 2", facebook: 2400, instagram: 1600, youtube: 1050 },
  { day: "Jan 3", facebook: 1900, instagram: 1300, youtube: 900 },
  { day: "Jan 4", facebook: 2800, instagram: 1750, youtube: 1350 },
  { day: "Jan 5", facebook: 3100, instagram: 1900, youtube: 1300 },
  { day: "Jan 6", facebook: 2600, instagram: 1550, youtube: 1100 },
  { day: "Jan 7", facebook: 2200, instagram: 1450, youtube: 1050 },
  { day: "Jan 8", facebook: 2500, instagram: 1600, youtube: 1000 },
  { day: "Jan 9", facebook: 2900, instagram: 1800, youtube: 1250 },
  { day: "Jan 10", facebook: 3200, instagram: 2100, youtube: 1500 },
  { day: "Jan 11", facebook: 2700, instagram: 1700, youtube: 1150 },
  { day: "Jan 12", facebook: 2300, instagram: 1500, youtube: 1150 },
  { day: "Jan 13", facebook: 1900, instagram: 1250, youtube: 900 },
  { day: "Jan 14", facebook: 2100, instagram: 1400, youtube: 950 },
  { day: "Jan 15", facebook: 2600, instagram: 1650, youtube: 1200 },
  { day: "Jan 16", facebook: 2800, instagram: 1750, youtube: 1250 },
  { day: "Jan 17", facebook: 3000, instagram: 1950, youtube: 1250 },
  { day: "Jan 18", facebook: 2500, instagram: 1600, youtube: 1150 },
  { day: "Jan 19", facebook: 2200, instagram: 1450, youtube: 1000 },
  { day: "Jan 20", facebook: 1800, instagram: 1200, youtube: 900 },
  { day: "Jan 21", facebook: 2000, instagram: 1350, youtube: 900 },
  { day: "Jan 22", facebook: 2400, instagram: 1550, youtube: 1100 },
  { day: "Jan 23", facebook: 2700, instagram: 1700, youtube: 1300 },
  { day: "Jan 24", facebook: 3100, instagram: 2000, youtube: 1350 },
  { day: "Jan 25", facebook: 2900, instagram: 1850, youtube: 1300 },
  { day: "Jan 26", facebook: 2600, instagram: 1650, youtube: 1200 },
  { day: "Jan 27", facebook: 2300, instagram: 1500, youtube: 950 },
  { day: "Jan 28", facebook: 2000, instagram: 1350, youtube: 950 },
  { day: "Jan 29", facebook: 2400, instagram: 1600, youtube: 1150 },
  { day: "Jan 30", facebook: 2800, instagram: 1800, youtube: 1200 },
];

// Every fifth day gets an x-axis label, the same at every chart width (an index-based formatter
// counts rendered ticks, so the labelled dates changed with the width).
const spendTicks = spendData.filter((_, i) => i % 5 === 0).map((d) => d.day);

const ChartsRow = () => {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 w-full">
      {/* Ad Spend Over Time */}
      <div className="bg-card rounded-xl p-6 border border-border">
        <div className="mb-4">
          <h3 className="text-sm font-semibold text-foreground">Ad Spend Over Time</h3>
          <p className="text-xs text-muted-foreground mt-0.5">Last 30 days</p>
        </div>
        <ResponsiveContainer width="100%" height={220}>
          <AreaChart data={spendData}>
            <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
            <XAxis
              dataKey="day"
              ticks={spendTicks}
              interval={0}
              axisLine={false}
              tickLine={false}
              tick={{ fontSize: 12, fill: "hsl(var(--muted-foreground))" }}
            />
            <YAxis
              tickFormatter={(v) => `$${v}`}
              axisLine={false}
              tickLine={false}
              tick={{ fontSize: 12, fill: "hsl(var(--muted-foreground))" }}
            />
            <Tooltip
              content={<ChartTooltip formatValue={(v) => `$${Number(v).toLocaleString()}`} />}
              cursor={{ stroke: "hsl(var(--border))" }}
            />
            <Area
              type="monotone"
              dataKey="facebook"
              name="Facebook"
              stroke="hsl(var(--chart-1))"
              fill="hsl(var(--chart-1))"
              fillOpacity={0.12}
              strokeWidth={2}
            />
            <Area
              type="monotone"
              dataKey="instagram"
              name="Instagram"
              stroke="hsl(var(--chart-2))"
              fill="hsl(var(--chart-2))"
              fillOpacity={0.12}
              strokeWidth={2}
            />
            <Area
              type="monotone"
              dataKey="youtube"
              name="YouTube"
              stroke="hsl(var(--chart-3))"
              fill="hsl(var(--chart-3))"
              fillOpacity={0.12}
              strokeWidth={2}
            />
            <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12, marginTop: 12 }} />
          </AreaChart>
        </ResponsiveContainer>
      </div>

      {/* CTR by Platform */}
      <div className="bg-card rounded-xl p-6 border border-border">
        <div className="mb-4">
          <h3 className="text-sm font-semibold text-foreground">CTR by Platform</h3>
          <p className="text-xs text-muted-foreground mt-0.5">This month</p>
        </div>
        <ResponsiveContainer width="100%" height={220}>
          <BarChart data={ctrData} barCategoryGap="28%" barGap={3}>
            <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
            <XAxis
              dataKey="week"
              axisLine={false}
              tickLine={false}
              tick={{ fontSize: 12, fill: "hsl(var(--muted-foreground))" }}
            />
            <YAxis
              tickFormatter={(v) => `${v}%`}
              domain={[0, 6]}
              axisLine={false}
              tickLine={false}
              tick={{ fontSize: 12, fill: "hsl(var(--muted-foreground))" }}
            />
            <Tooltip
              content={<ChartTooltip formatValue={(v) => `${v}%`} />}
              cursor={{ fill: "hsl(var(--muted))", fillOpacity: 0.5 }}
            />
            <Bar dataKey="facebook" name="Facebook" fill="hsl(var(--chart-1))" radius={[4, 4, 0, 0]} />
            <Bar dataKey="instagram" name="Instagram" fill="hsl(var(--chart-2))" radius={[4, 4, 0, 0]} />
            <Bar dataKey="youtube" name="YouTube" fill="hsl(var(--chart-3))" radius={[4, 4, 0, 0]} />
            <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12, marginTop: 12 }} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
};

export default ChartsRow;
