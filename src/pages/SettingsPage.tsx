import { useState } from "react";
import { Link, useNavigate } from "react-router";
import Sidebar from "@/components/layout/Sidebar";
import TopBar from "@/components/layout/TopBar";
import ConnectAccountModal from "@/components/dashboard/ConnectAccountModal";
import SupportModal from "@/components/layout/SupportModal";
import NotificationsPanel from "@/components/layout/NotificationsPanel";
import DeleteAccountDialog from "@/components/auth/DeleteAccountDialog";
import BillingCard from "@/components/billing/BillingCard";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { Sun, Moon } from "lucide-react";
import { initialNotifications } from "@/data/mockData";
import { isDarkTheme, setTheme } from "@/lib/theme";

const SettingsPage = () => {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [connectModalOpen, setConnectModalOpen] = useState(false);
  const [supportModalOpen, setSupportModalOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState(initialNotifications);
  const unreadCount = notifications.filter(n => !n.read).length;
  const handleMarkAllRead = () => {
    setNotifications(prev => prev.map(n => ({ ...n, read: true })));
  };
  const { profile } = useAuth();
  const navigate = useNavigate();
  const [isDark, setIsDark] = useState(isDarkTheme);

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    navigate("/login");
  };

  const toggleTheme = () => {
    const next = !isDarkTheme();
    setTheme(next ? "dark" : "light");
    setIsDark(next);
  };

  return (
    <div className="flex h-screen overflow-hidden">
      <Sidebar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} onConnectClick={() => setConnectModalOpen(true)} />
      <div className="flex flex-col flex-1 overflow-hidden">
        <TopBar onMenuClick={() => setSidebarOpen(true)} onConnectClick={() => setConnectModalOpen(true)} unreadCount={unreadCount} onBellClick={() => setNotifOpen(prev => !prev)} onSupportClick={() => setSupportModalOpen(true)} currentRoute="/settings" />
        <NotificationsPanel isOpen={notifOpen} onClose={() => setNotifOpen(false)} notifications={notifications} onMarkAllRead={handleMarkAllRead} />
        <main className="flex-1 overflow-y-auto bg-background">
          <div className="px-4 py-6 sm:px-6 sm:py-8 lg:px-8 lg:py-8">
            <div className="flex items-center justify-between mb-8">
              <div>
                <h1 className="text-2xl font-bold text-foreground">Settings</h1>
                <p className="text-sm text-muted-foreground mt-1">Manage your account and preferences</p>
              </div>
            </div>

            <div className="flex flex-col gap-6">
              {/* Profile */}
              <div className="bg-card rounded-xl border border-border p-6">
                <h2 className="font-semibold text-base text-foreground mb-4">Profile</h2>
                <div className="flex flex-col gap-4">
                  <div>
                    <label className="text-sm text-muted-foreground mb-1 block">Full name</label>
                    <input
                      disabled
                      value={profile?.full_name ?? ""}
                      className="w-full rounded-lg border border-input bg-muted px-3 py-2 text-sm text-foreground disabled:opacity-60"
                    />
                  </div>
                  <div>
                    <label className="text-sm text-muted-foreground mb-1 block">Email</label>
                    <input
                      disabled
                      value={profile?.email ?? ""}
                      className="w-full rounded-lg border border-input bg-muted px-3 py-2 text-sm text-foreground disabled:opacity-60"
                    />
                  </div>
                </div>
                <p className="text-xs text-muted-foreground mt-4">Profile editing coming soon</p>
              </div>

              {/* Appearance */}
              <div className="bg-card rounded-xl border border-border p-6">
                <h2 className="font-semibold text-base text-foreground mb-4">Appearance</h2>
                <div className="flex justify-between items-center">
                  <div>
                    <p className="text-sm font-medium text-foreground">Theme</p>
                    <p className="text-xs text-muted-foreground">Choose your preferred theme</p>
                  </div>
                  <button
                    onClick={toggleTheme}
                    className="flex items-center gap-2 border border-border rounded-lg px-3 py-2 text-sm text-foreground hover:bg-accent transition-colors"
                  >
                    {isDark ? <><Moon size={16} /> Dark</> : <><Sun size={16} /> Light</>}
                  </button>
                </div>
              </div>

              {/* Billing (Stripe test mode) */}
              <BillingCard />

              {/* Account */}
              <div className="bg-card rounded-xl border border-border p-6">
                <h2 className="font-semibold text-base text-foreground mb-4">Account</h2>
                <div className="flex justify-between items-center">
                  <div>
                    <p className="text-sm font-medium text-foreground">Sign out</p>
                    <p className="text-xs text-muted-foreground">Sign out of your AdOptimize account</p>
                  </div>
                  <button
                    onClick={handleSignOut}
                    className="border border-border rounded-lg px-4 py-2 text-sm text-foreground hover:bg-accent transition-colors"
                  >
                    Sign out
                  </button>
                </div>
              </div>

              {/* Danger Zone */}
              <div className="bg-card rounded-xl border border-destructive/30 p-6">
                <h2 className="font-semibold text-base text-destructive mb-4">Danger Zone</h2>
                {/* Self-serve deletion through the delete-account edge function (matches /privacy
                    section 8). */}
                <div className="flex justify-between items-center gap-4">
                  <div>
                    <p className="text-sm font-medium text-foreground">Delete account</p>
                    <p className="text-xs text-muted-foreground">
                      Permanently delete your account and all its data. This can&apos;t be undone.
                    </p>
                  </div>
                  <DeleteAccountDialog />
                </div>
                <p className="text-xs text-muted-foreground mt-4">
                  How we handle your data:{" "}
                  <Link to="/privacy" className="underline underline-offset-2 hover:text-foreground">
                    Privacy Policy
                  </Link>
                </p>
              </div>
            </div>
          </div>
        </main>
      </div>
      <ConnectAccountModal isOpen={connectModalOpen} onClose={() => setConnectModalOpen(false)} />
      <SupportModal isOpen={supportModalOpen} onClose={() => setSupportModalOpen(false)} />
    </div>
  );
};

export default SettingsPage;
