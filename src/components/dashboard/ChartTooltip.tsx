// Shared Recharts tooltip on theme surfaces. Recharts passes active, payload and label when this
// is given as <Tooltip content={<ChartTooltip />} />.
interface ChartTooltipEntry {
  name?: string | number;
  value?: number | string;
  color?: string;
}

interface ChartTooltipProps {
  active?: boolean;
  payload?: ChartTooltipEntry[];
  label?: string | number;
  formatValue?: (value: number | string) => string;
}

const ChartTooltip = ({ active, payload, label, formatValue = String }: ChartTooltipProps) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-border bg-popover px-3 py-2 shadow-md">
      <p className="mb-1 text-xs font-medium text-popover-foreground">{label}</p>
      {payload.map((entry) => (
        <p key={String(entry.name)} className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <span className="h-2 w-2 rounded-full" style={{ background: entry.color }} aria-hidden="true" />
          {entry.name}: {entry.value === undefined ? "" : formatValue(entry.value)}
        </p>
      ))}
    </div>
  );
};

export default ChartTooltip;
