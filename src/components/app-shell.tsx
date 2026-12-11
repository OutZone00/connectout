import { useEffect, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import {
  Bell,
  ChevronLeft,
  ChevronRight,
  Clipboard,
  FileStack,
  Home,
  LocateFixed,
  MousePointer2,
  Plug,
  Search,
  Settings,
  Smartphone,
  Sun,
  Wifi,
} from "lucide-react";
import { useApp } from "../app-context";
import { ErrorCard } from "./common";
import { cn } from "../lib/utils";

const navigation = [
  { label: "Devices", path: "/app/overview", icon: Home, group: "Workspace" },
  { label: "Notifications", path: "/app/notifications", icon: Bell, group: "Workspace" },
  { label: "Clipboard", path: "/app/clipboard", icon: Clipboard, group: "Workspace" },
  { label: "Files", path: "/app/files", icon: FileStack, group: "Workspace" },
  { label: "Remote", path: "/app/remote", icon: MousePointer2, group: "Workspace" },
  { label: "Find my phone", path: "/app/find", icon: LocateFixed, group: "Workspace" },
  { label: "Plugins", path: "/app/plugins", icon: Plug, group: "Manage" },
  { label: "Settings", path: "/app/settings", icon: Settings, group: "Manage" },
];

export default function AppShell() {
  const { devices, error, refreshDevices, socketState, theme, toggleTheme } = useApp();
  const [collapsed, setCollapsed] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const pageTitle = navigation.find((item) => item.path === location.pathname)?.label ?? "ConnectOut";

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setCommandOpen(true);
      }
      if (event.key === "Escape") setCommandOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const connectedPhones = devices.filter((device) => device.state === "connected").length;
  const statusLabel = connectedPhones
    ? `${connectedPhones} phone${connectedPhones === 1 ? "" : "s"} connected`
    : devices.length
      ? "Phone disconnected"
      : socketState === "connecting"
        ? "Connecting to server…"
        : "No paired phone";

  return (
    <div className="min-h-screen">
      <aside className={cn("fixed inset-y-0 left-0 z-40 hidden flex-col border-r border-border/70 bg-background/80 backdrop-blur-xl transition-[width] duration-200 md:flex", collapsed ? "w-[76px]" : "w-[76px] lg:w-[246px]")}>
        <div className={cn("flex h-[68px] items-center border-b border-border/70 px-4", collapsed ? "justify-center" : "justify-center lg:justify-between")}>
          <button onClick={() => navigate("/app/overview")} className="flex items-center gap-2.5 rounded-lg text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" aria-label="ConnectOut devices">
            <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-teal text-[#071012]"><Wifi className="size-[17px]" /></span>
            {!collapsed && <span className="hidden text-sm font-semibold tracking-tight lg:inline">connect<span className="text-teal">out</span></span>}
          </button>
          {!collapsed && <span className="hidden rounded-md border border-border px-1.5 py-0.5 font-mono text-[9px] text-muted-foreground lg:inline">PAIRING</span>}
        </div>
        <div className={cn("px-3 pt-5", collapsed && "px-2")}>
          {!collapsed && <p className="mb-2 hidden px-2 text-[10px] font-semibold uppercase tracking-[.15em] text-muted-foreground lg:block">Menu</p>}
          {["Workspace", "Manage"].map((group) => (
            <div key={group} className="mb-4">
              {!collapsed && <p className="mb-1 hidden px-2 pt-2 text-[10px] font-semibold uppercase tracking-[.14em] text-muted-foreground/75 lg:block">{group}</p>}
              <nav className="space-y-0.5" aria-label={group}>
                {navigation.filter((item) => item.group === group).map(({ label, path, icon: Icon }) => (
                  <NavLink
                    key={path}
                    to={path}
                    title={collapsed ? label : undefined}
                    className={({ isActive }) => cn(
                      "relative flex h-10 items-center justify-center gap-3 rounded-xl px-0 text-[13px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:justify-start lg:px-2.5",
                      collapsed && "lg:justify-center lg:px-0",
                      isActive ? "bg-teal/[.09] font-medium text-teal" : "text-muted-foreground hover:bg-secondary/65 hover:text-foreground",
                    )}
                  >
                    {({ isActive }) => <>
                      <Icon className="size-[17px] shrink-0" />
                      {!collapsed && <span className="hidden flex-1 lg:inline">{label}</span>}
                      {isActive && <span className="absolute left-0 h-5 w-[2px] rounded-r bg-teal" />}
                    </>}
                  </NavLink>
                ))}
              </nav>
            </div>
          ))}
        </div>
        <div className="mt-auto border-t border-border/70 p-3">
          <NavLink to="/companion" title={collapsed ? "Phone companion" : undefined} className={cn("mb-2 flex h-10 items-center justify-center gap-3 rounded-xl px-0 text-[13px] text-muted-foreground hover:bg-secondary/65 hover:text-foreground lg:justify-start lg:px-2.5", collapsed && "lg:justify-center lg:px-0")}>
            <Smartphone className="size-[17px] shrink-0" />{!collapsed && <span className="hidden lg:inline">Phone companion</span>}
          </NavLink>
          <button onClick={toggleTheme} title={collapsed ? `Switch to ${theme === "dark" ? "light" : "dark"} theme` : undefined} className={cn("flex h-10 w-full items-center justify-center gap-3 rounded-xl px-0 text-[13px] text-muted-foreground hover:bg-secondary/65 hover:text-foreground lg:justify-start lg:px-2.5", collapsed && "lg:justify-center lg:px-0")}>
            <Sun className="size-[17px] shrink-0" />{!collapsed && <span className="hidden lg:inline">Appearance</span>}
          </button>
          <button onClick={() => setCollapsed((value) => !value)} className="mt-2 hidden h-9 w-full items-center justify-center rounded-xl text-muted-foreground hover:bg-secondary/60 hover:text-foreground lg:flex" aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}>
            {collapsed ? <ChevronRight className="size-4" /> : <ChevronLeft className="size-4" />}
          </button>
        </div>
      </aside>

      <div className={cn("min-h-screen transition-[margin] duration-200", collapsed ? "md:ml-[76px]" : "md:ml-[76px] lg:ml-[246px]")}>
        <header className="sticky top-0 z-30 flex h-[68px] items-center justify-between border-b border-border/70 bg-background/80 px-4 backdrop-blur-xl sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <span className={cn("size-2 rounded-full", connectedPhones ? "bg-teal shadow-glow" : "bg-amber-300")} />
            <span className="truncate text-xs text-muted-foreground">{statusLabel}</span>
            <span className="hidden text-border sm:inline">·</span>
            <span className="hidden truncate text-xs text-foreground/80 sm:inline">{devices.length ? `${devices.length} paired phone${devices.length === 1 ? "" : "s"}` : "Pair a phone to get started"}</span>
          </div>
          <div className="flex items-center gap-2">
            <button disabled title="Search is coming soon" className="hidden h-9 items-center gap-2 rounded-xl border border-border bg-card/60 px-3 text-xs text-muted-foreground opacity-60 sm:flex">
              <Search className="size-3.5" /> Search <kbd className="rounded border border-border px-1 py-0.5 font-mono text-[9px]">⌘K</kbd>
            </button>
            <button onClick={() => setCommandOpen(true)} className="grid size-9 place-items-center rounded-xl border border-border bg-card/60 text-xs text-muted-foreground hover:text-foreground md:hidden" aria-label="Open navigation">⌘K</button>
          </div>
        </header>
        <main className="mx-auto max-w-[1480px] px-4 pb-14 pt-6 sm:px-6 sm:pt-8 xl:px-9">
          <div className="mb-4 flex items-center gap-2 text-xs text-muted-foreground"><span className="text-foreground/80">ConnectOut</span><span>/</span><span>{pageTitle}</span></div>
          {error && <div className="mb-4"><ErrorCard message={error} retry={() => { void refreshDevices(); }} /></div>}
          <Outlet />
        </main>
      </div>

      <nav className="fixed inset-x-0 bottom-0 z-40 flex h-[62px] items-center justify-around border-t border-border/80 bg-background/95 px-2 backdrop-blur-xl md:hidden" aria-label="Mobile navigation">
        {navigation.slice(0, 5).map(({ label, path, icon: Icon }) => <NavLink key={path} to={path} aria-label={label} className={({ isActive }) => cn("relative grid size-10 place-items-center rounded-xl", isActive ? "text-teal" : "text-muted-foreground")}><Icon className="size-[19px]" /></NavLink>)}
      </nav>
      {commandOpen && (
        <div className="fixed inset-0 z-[80] grid place-items-start bg-black/60 p-4 pt-[15vh]" role="dialog" aria-modal="true" aria-label="Navigate to a screen" onClick={() => setCommandOpen(false)}>
          <div className="mx-auto w-full max-w-lg rounded-2xl border border-border bg-card p-3 shadow-2xl" onClick={(event) => event.stopPropagation()}>
            <p className="px-3 py-2 text-xs text-muted-foreground">Jump to a ConnectOut screen</p>
            {navigation.map(({ label, path, icon: Icon }) => (
              <button key={path} onClick={() => { navigate(path); setCommandOpen(false); }} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                <Icon className="size-4 text-muted-foreground" />{label}
              </button>
            ))}
            <button onClick={() => setCommandOpen(false)} className="mt-2 w-full rounded-xl px-3 py-2 text-xs text-muted-foreground hover:bg-secondary">Close</button>
          </div>
        </div>
      )}
    </div>
  );
}
