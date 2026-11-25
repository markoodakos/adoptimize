import { useSession } from "@/hooks/useSession";

interface StatCardBadge {
  label: string;
  variant: "success" | "warning";
}

interface StatCardProps {
  value: string;
  label: string;
  sub: string;
  badge?: StatCardBadge;
}

const statCardsData: StatCardProps[] = [
  {
    value: "3",
    label: "Connected Platforms",
    sub: "Facebook, Instagram, YouTube",
  },
  {
    value: "27",
    label: "Active Campaigns",
    sub: "Across all platforms",
    badge: { label: "+4 this week", variant: "success" },
  },
  {
    value: "3.8%",
    label: "Avg. CTR",
    sub: "Last 30 days",
    badge: { label: "+0.4%", variant: "success" },
  },
  {
    value: "$12,400",
    label: "Total Ad Spend",
    sub: "This month",
    badge: { label: "-$800 vs last month", variant: "warning" },
  },
];

const StatCard = ({ value, label, sub, badge }: StatCardProps) => {
  return (
    <div className="h-full bg-card text-card-foreground rounded-[var(--radius-card)] shadow-card p-5 flex flex-col gap-2">
      <p className="text-sm font-medium text-muted-foreground">{label}</p>
      {/* The badge sits beside the number and wraps under it when the card is too narrow */}
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
        <p className="text-[32px] font-bold text-foreground leading-none">{value}</p>
        {badge && (
          <span
            className={`whitespace-nowrap text-xs leading-4 font-medium px-2 py-0.5 rounded-pill ${
              badge.variant === "success"
                ? "bg-success/15 text-success"
                : "bg-warning/15 text-warning"
            }`}
          >
            {badge.label}
          </span>
        )}
      </div>
      <p className="mt-auto text-xs text-muted-foreground">{sub}</p>
    </div>
  );
};

const StatCards = () => {
  const { session, isGuest } = useSession();
  const user = session?.user;
  const fullName: unknown = user?.user_metadata?.full_name;
  const userName = typeof fullName === "string" && fullName
    ? fullName
    : user?.email
      ? user.email.split("@")[0]
      : null;
  const greeting = isGuest
    ? "Welcome to the AdOptimize demo."
    : userName
      ? `Welcome back, ${userName}.`
      : "Welcome back!";

  return (
    <div>
      <h2 className="text-2xl font-semibold text-foreground mb-1">
        {greeting}
      </h2>
      <p className="text-sm text-muted-foreground mb-6">
        Here&apos;s how your ad accounts are performing.
      </p>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 auto-rows-fr gap-4">
        {statCardsData.map((card) => (
          <StatCard key={card.label} {...card} />
        ))}
      </div>
    </div>
  );
};

export default StatCards;
