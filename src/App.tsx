import { lazy, Suspense } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { AppProvider, useApp } from "./app-context";
import AppShell from "./components/app-shell";
import { ToastStack } from "./components/common";

const LandingPage = lazy(() => import("./pages/landing"));
const OnboardingPage = lazy(() => import("./pages/onboarding"));
const OverviewPage = lazy(() => import("./pages/app-pages").then((pages) => ({ default: pages.OverviewPage })));
const NotificationsPage = lazy(() => import("./pages/app-pages").then((pages) => ({ default: pages.NotificationsPage })));
const ClipboardPage = lazy(() => import("./pages/app-pages").then((pages) => ({ default: pages.ClipboardPage })));
const FilesPage = lazy(() => import("./pages/app-pages").then((pages) => ({ default: pages.FilesPage })));
const RemotePage = lazy(() => import("./pages/app-pages").then((pages) => ({ default: pages.RemotePage })));
const FindPhonePage = lazy(() => import("./pages/app-pages").then((pages) => ({ default: pages.FindPhonePage })));
const PluginsPage = lazy(() => import("./pages/app-pages").then((pages) => ({ default: pages.PluginsPage })));
const SettingsPage = lazy(() => import("./pages/app-pages").then((pages) => ({ default: pages.SettingsPage })));
const CompanionPage = lazy(() => import("./pages/app-pages").then((pages) => ({ default: pages.CompanionPage })));

function RoutedApp() {
  const { sessionReady, error, toasts, dismissToast } = useApp();
  return (
    <>
      <div role="status" className={`border-b px-4 py-2 text-center text-xs ${error ? "border-destructive/20 bg-destructive/[.06] text-destructive" : "border-primary/15 bg-primary/[.04] text-muted-foreground"}`}>
        {error
          ? `Pairing service unavailable: ${error}`
          : sessionReady
            ? "Pairing is connected to the server. Clipboard, files, remote control and notifications are coming soon."
            : "Connecting to the pairing service…"}
      </div>
      <Suspense fallback={<p role="status" className="p-6 text-sm text-muted-foreground">Loading ConnectOut…</p>}>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/onboarding" element={<OnboardingPage />} />
          <Route path="/companion" element={<CompanionPage />} />
          <Route path="/app" element={<AppShell />}>
            <Route index element={<Navigate to="overview" replace />} />
            <Route path="overview" element={<OverviewPage />} />
            <Route path="notifications" element={<NotificationsPage />} />
            <Route path="clipboard" element={<ClipboardPage />} />
            <Route path="files" element={<FilesPage />} />
            <Route path="remote" element={<RemotePage />} />
            <Route path="find" element={<FindPhonePage />} />
            <Route path="plugins" element={<PluginsPage />} />
            <Route path="settings" element={<SettingsPage />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
      <ToastStack toasts={toasts} dismiss={dismissToast} />
    </>
  );
}

export default function App() {
  return <AppProvider><RoutedApp /></AppProvider>;
}
