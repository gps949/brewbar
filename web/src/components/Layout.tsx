import { useEffect, useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  LayoutDashboard,
  Package,
  ArrowUpCircle,
  Search,
  Server,
  GitBranch,
  Boxes,
  Wrench,
  FileText,
  ShieldCheck,
  Sparkles,
  Settings,
  Moon,
  Sun,
  Command,
  Menu,
  X,
} from "lucide-react";
import { ConsoleDock } from "./ConsoleDock.tsx";
import { CommandPreview } from "./CommandPreview.tsx";
import { Button } from "./ui/button.tsx";
import { Badge } from "./ui/primitives.tsx";
import { api } from "@/lib/api.ts";
import { useUiStore } from "@/store/uiStore.ts";
import { useT } from "@/i18n/index.ts";
import { wsClient } from "@/app/ws.ts";
import { cn } from "@/lib/utils.ts";

const NAV = [
  { to: "/", key: "nav.dashboard", icon: LayoutDashboard, end: true },
  { to: "/installed", key: "nav.installed", icon: Package },
  { to: "/updates", key: "nav.updates", icon: ArrowUpCircle },
  { to: "/discover", key: "nav.discover", icon: Search },
  { to: "/services", key: "nav.services", icon: Server },
  { to: "/taps", key: "nav.taps", icon: GitBranch },
  { to: "/managers", key: "nav.managers", icon: Boxes },
  { to: "/maintenance", key: "nav.maintenance", icon: Wrench },
  { to: "/security", key: "nav.security", icon: ShieldCheck },
  { to: "/assistant", key: "nav.assistant", icon: Sparkles },
  { to: "/brewfile", key: "nav.brewfile", icon: FileText },
  { to: "/settings", key: "nav.settings", icon: Settings },
] as const;

export function Layout({ onOpenPalette }: { onOpenPalette: () => void }) {
  const t = useT();
  const theme = useUiStore((s) => s.theme);
  const setTheme = useUiStore((s) => s.setTheme);
  const [connected, setConnected] = useState(false);
  const [navOpen, setNavOpen] = useState(false);
  const location = useLocation();
  const { data: system } = useQuery({ queryKey: ["system"], queryFn: api.system });
  const outdated = system?.counts.outdated ?? 0;

  useEffect(() => wsClient.onStatus(setConnected), []);
  // Close the mobile drawer whenever the route changes.
  useEffect(() => setNavOpen(false), [location.pathname]);
  // Close the mobile drawer on Escape.
  useEffect(() => {
    if (!navOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setNavOpen(false);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [navOpen]);

  const sidebar = (
    <>
      <div className="mb-3 flex items-center gap-2 px-2 py-1">
        <span className="text-2xl">🍺</span>
        <div className="leading-tight">
          <div className="font-semibold">brewbar</div>
          <div className="text-[11px] text-muted-foreground">{t("app.tagline")}</div>
        </div>
      </div>
      <nav className="flex flex-col gap-0.5">
        {NAV.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={"end" in item ? item.end : false}
            className={({ isActive }) =>
              cn(
                "flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm font-medium transition-colors",
                isActive
                  ? "bg-primary/15 text-primary"
                  : "text-muted-foreground hover:bg-accent/50 hover:text-foreground",
              )
            }
          >
            <item.icon className="size-4 shrink-0" />
            <span className="truncate">{t(item.key)}</span>
            {item.to === "/updates" && outdated > 0 && (
              <Badge variant="warning" className="ml-auto shrink-0">
                {outdated}
              </Badge>
            )}
          </NavLink>
        ))}
      </nav>
      <div className="mt-auto flex items-center gap-1 px-1">
        <span
          className={cn("size-2 rounded-full", connected ? "bg-success" : "bg-muted-foreground/40")}
          title={connected ? "connected" : "reconnecting…"}
        />
        <span className="text-[11px] text-muted-foreground">{connected ? "live" : "…"}</span>
        <Button variant="ghost" size="icon" className="ml-auto" onClick={onOpenPalette} aria-label="command palette">
          <Command className="size-4" />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
          aria-label="toggle theme"
        >
          <Sun className="size-4 dark:hidden" />
          <Moon className="hidden size-4 dark:block" />
        </Button>
      </div>
    </>
  );

  return (
    <div className="grid h-screen grid-rows-1 overflow-hidden grid-cols-1 lg:grid-cols-[15rem_1fr]">
      {/* Desktop sidebar (lg and up) */}
      <aside className="hidden flex-col gap-1 border-r bg-card/40 p-3 lg:flex">{sidebar}</aside>

      {/* Mobile drawer (below lg) */}
      {navOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={() => setNavOpen(false)} />
          <aside
            className="absolute left-0 top-0 flex h-full w-64 max-w-[80vw] flex-col gap-1 border-r bg-card p-3 shadow-2xl"
            style={{ animation: "fade-in 0.18s ease-out" }}
          >
            <Button
              variant="ghost"
              size="icon"
              className="absolute right-2 top-2"
              onClick={() => setNavOpen(false)}
              aria-label="close menu"
            >
              <X className="size-4" />
            </Button>
            {sidebar}
          </aside>
        </div>
      )}

      {/* Main column. Below lg: [mobile top bar, main, dock]. At lg the top bar is
          display:none (removed from the grid), so use 2 tracks [main, dock] —
          otherwise main would fall into the first auto row and the dock would
          stretch into the 1fr row, floating the collapsed bar mid-page. */}
      <div className="grid min-h-0 grid-rows-[auto_1fr_auto] lg:grid-rows-[1fr_auto]">
        <header className="flex items-center gap-2 border-b bg-card/40 px-3 py-2 lg:hidden">
          <Button variant="ghost" size="icon" onClick={() => setNavOpen(true)} aria-label="open menu">
            <Menu className="size-5" />
          </Button>
          <span className="text-xl">🍺</span>
          <span className="font-semibold">brewbar</span>
          {outdated > 0 && (
            <Badge variant="warning" className="ml-auto shrink-0">
              {outdated}
            </Badge>
          )}
        </header>
        <main className="min-h-0 overflow-y-auto">
          <div className="mx-auto max-w-6xl p-4 sm:p-6">
            <Outlet />
          </div>
        </main>
        <ConsoleDock />
      </div>

      <CommandPreview />
    </div>
  );
}
