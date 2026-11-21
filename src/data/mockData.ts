// Shared mock data. Everything here is hard-coded demo content, not live data.

export interface Account {
  id: number;
  platform: "Facebook" | "Instagram" | "YouTube";
  account: string;
  campaigns: number;
  spend: string;
  ctr: number;
  status: "Active" | "Paused";
}

export const accounts: Account[] = [
  { id: 1, platform: "Facebook", account: "Norvalis Campaign", campaigns: 8, spend: "$4,200", ctr: 4.2, status: "Active" },
  { id: 2, platform: "Instagram", account: "Brevik Stories", campaigns: 5, spend: "$3,100", ctr: 3.1, status: "Active" },
  { id: 3, platform: "YouTube", account: "Quenra Pre-roll", campaigns: 3, spend: "$2,800", ctr: 1.8, status: "Paused" },
  { id: 4, platform: "Facebook", account: "Haldwin Feed", campaigns: 6, spend: "$1,500", ctr: 2.7, status: "Active" },
  { id: 5, platform: "Instagram", account: "Pellmoor", campaigns: 4, spend: "$900", ctr: 0.9, status: "Paused" },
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
