import { lazy, Suspense } from "react";
import { Routes, Route } from "react-router";
import Landing from "@/pages/Landing";
import ProtectedRoute from "./components/auth/ProtectedRoute";

// Landing ships in the main bundle; every other page loads on first visit.
const DashboardLayout = lazy(() => import("./pages/DashboardLayout"));
const PricingPage = lazy(() => import("@/pages/PricingPage"));
const PrivacyPage = lazy(() => import("@/pages/PrivacyPage"));
const LoginPage = lazy(() => import("./pages/LoginPage"));
const SignupPage = lazy(() => import("./pages/SignupPage"));
const ForgotPasswordPage = lazy(() => import("./pages/ForgotPasswordPage"));
const ResetPasswordPage = lazy(() => import("./pages/ResetPasswordPage"));
const NotFoundPage = lazy(() => import("./pages/NotFoundPage"));
const AdAccountsPage = lazy(() => import("./pages/AdAccountsPage"));
const CampaignsPage = lazy(() => import("./pages/CampaignsPage"));
const AnalyticsPage = lazy(() => import("./pages/AnalyticsPage"));
const SettingsPage = lazy(() => import("./pages/SettingsPage"));

// Demo pages (mock data only) allow guests; Settings needs a signed-in user.
const AppRoutes = () => (
  <Suspense fallback={null}>
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/signup" element={<SignupPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route path="/pricing" element={<PricingPage />} />
      <Route path="/privacy" element={<PrivacyPage />} />
      <Route path="/dashboard" element={<ProtectedRoute allowGuest><DashboardLayout /></ProtectedRoute>} />
      <Route path="/ad-accounts" element={<ProtectedRoute allowGuest><AdAccountsPage /></ProtectedRoute>} />
      <Route path="/campaigns" element={<ProtectedRoute allowGuest><CampaignsPage /></ProtectedRoute>} />
      <Route path="/analytics" element={<ProtectedRoute allowGuest><AnalyticsPage /></ProtectedRoute>} />
      <Route path="/settings" element={<ProtectedRoute><SettingsPage /></ProtectedRoute>} />
      {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  </Suspense>
);

export default AppRoutes;
