import { Routes, Route } from "react-router-dom";
import DashboardLayout from "./pages/DashboardLayout";
import Landing from "@/pages/Landing";
import PricingPage from "@/pages/PricingPage";
import LoginPage from "./pages/LoginPage";
import SignupPage from "./pages/SignupPage";
import ForgotPasswordPage from "./pages/ForgotPasswordPage";
import ResetPasswordPage from "./pages/ResetPasswordPage";
import NotFoundPage from "./pages/NotFoundPage";
import AdAccountsPage from "./pages/AdAccountsPage";
import CampaignsPage from "./pages/CampaignsPage";
import AnalyticsPage from "./pages/AnalyticsPage";
import SettingsPage from "./pages/SettingsPage";
import ProtectedRoute from "./components/auth/ProtectedRoute";

// Demo pages (mock data only) allow guests; Settings needs a signed-in user.
const AppRoutes = () => (
  <Routes>
    <Route path="/" element={<Landing />} />
    <Route path="/login" element={<LoginPage />} />
    <Route path="/signup" element={<SignupPage />} />
    <Route path="/forgot-password" element={<ForgotPasswordPage />} />
    <Route path="/reset-password" element={<ResetPasswordPage />} />
    <Route path="/pricing" element={<PricingPage />} />
    <Route path="/dashboard" element={<ProtectedRoute allowGuest><DashboardLayout /></ProtectedRoute>} />
    <Route path="/ad-accounts" element={<ProtectedRoute allowGuest><AdAccountsPage /></ProtectedRoute>} />
    <Route path="/campaigns" element={<ProtectedRoute allowGuest><CampaignsPage /></ProtectedRoute>} />
    <Route path="/analytics" element={<ProtectedRoute allowGuest><AnalyticsPage /></ProtectedRoute>} />
    <Route path="/settings" element={<ProtectedRoute><SettingsPage /></ProtectedRoute>} />
    {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
    <Route path="*" element={<NotFoundPage />} />
  </Routes>
);

export default AppRoutes;
