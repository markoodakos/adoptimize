// Shared mock data. Everything here is hard-coded demo content, not live data.

export interface Account {
  id: number;
  platform: "Facebook" | "Instagram" | "YouTube";
  account: string;
  campaigns: number;
  // Demo metrics. CTR is derived from clicks / impressions (see ctrPercent).
  spend: number;
  impressions: number;
  clicks: number;
  conversions: number;
  status: "Active" | "Paused";
}

export const accounts: Account[] = [
  { id: 1, platform: "Facebook", account: "Norvalis Campaign", campaigns: 8, spend: 4200, impressions: 100_000, clicks: 4_200, conversions: 168, status: "Active" },
  { id: 2, platform: "Instagram", account: "Brevik Stories", campaigns: 5, spend: 3100, impressions: 120_000, clicks: 3_720, conversions: 112, status: "Active" },
  { id: 3, platform: "YouTube", account: "Quenra Pre-roll", campaigns: 3, spend: 2800, impressions: 250_000, clicks: 4_500, conversions: 54, status: "Paused" },
  { id: 4, platform: "Facebook", account: "Haldwin Feed", campaigns: 6, spend: 1500, impressions: 60_000, clicks: 1_620, conversions: 49, status: "Active" },
  { id: 5, platform: "Instagram", account: "Pellmoor", campaigns: 4, spend: 900, impressions: 80_000, clicks: 720, conversions: 9, status: "Paused" },
];

export const initialNotifications = [
  { id: 1, message: "Norvalis Campaign CTR dropped below 2%", time: "2 hours ago", read: false },
  { id: 2, message: "Haldwin Feed spend limit at 85%", time: "5 hours ago", read: false },
  { id: 3, message: "Quenra Pre-roll has exited learning phase", time: "1 day ago", read: false },
  { id: 4, message: "Brevik Stories conversion rate improved +12%", time: "2 days ago", read: true },
];

export const ctrData = [
  { week: "Week 1", facebook: 4.2, instagram: 3.8, youtube: 2.1 },
  { week: "Week 2", facebook: 4.8, instagram: 4.1, youtube: 2.4 },
  { week: "Week 3", facebook: 5.2, instagram: 4.6, youtube: 2.8 },
  { week: "Week 4", facebook: 5.8, instagram: 5.1, youtube: 3.2 },
];
