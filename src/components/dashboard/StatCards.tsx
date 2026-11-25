import { Globe, Megaphone, MousePointer, Wallet, type LucideIcon } from "lucide-react";
import { useSession } from "@/hooks/useSession";

interface StatCardBadge {
  label: string;
  variant: "success" | "warning";
}

interface StatCardProps {
  icon: LucideIcon;
  value: string;
  label: string;
  sub: string;
  badge?: StatCardBadge;
}

const statCardsData: StatCardProps[] = [
  {
    icon: Globe,
    value: "3",
    label: "Connected Platforms",
    sub: "Facebook, Instagram, YouTube",
  },
  {
    icon: Megaphone,
    value: "27",
    label: "Active Campaigns",
    sub: "Across all platforms",
    badge: { label: "+4 this week", variant: "success" },
  },
  {
    icon: MousePointer,
    value: "3.8%",
    label: "Avg. CTR",
    sub: "Last 30 days",
    badge: { label: "+0.4%", variant: "success" },
  },
  {
    icon: Wallet,
    value: "$12,400",
    label: "Total Ad Spend",
    sub: "This month",
    badge: { label: "-$800 vs last month", variant: "warning" },
  },
];

const StatCard = ({ icon: Icon, value, label, sub, badge }: StatCardProps) => {
  return (
    <div className="bg-card text-card-foreground rounded-[var(--radius-card)] shadow-card p-5 flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <div className="p-2 w-fit rounded-lg bg-primary/10">
          <Icon size={18} className="text-primary" />
        </div>
        {badge && (
          <span
            className={`text-xs font-medium px-2 py-0.5 rounded-pill ${
              badge.variant === "success"
                ? "bg-success/15 text-success"
                : "bg-warning/15 text-warning"
            }`}
          >
            {badge.label}
          </span>
        )}
      </div>
      <p className="text-[32px] font-bold text-foreground leading-none">{value}</p>
      <div>
        <p className="text-sm font-medium text-foreground">{label}</p>
        <p className="text-xs text-muted-foreground mt-0.5">{sub}</p>
      </div>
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
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {statCardsData.map((card) => (
          <StatCard key={card.label} {...card} />
        ))}
      </div>
    </div>
  );
};

export default StatCards;
