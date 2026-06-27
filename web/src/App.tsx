import { useState } from "react";
import { Routes, Route } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { api } from "./lib/api.ts";
import { Spinner } from "./components/ui/primitives.tsx";
import { Onboarding } from "./pages/Onboarding.tsx";
import { Layout } from "./components/Layout.tsx";
import { Dashboard } from "./pages/Dashboard.tsx";
import { Installed } from "./pages/Installed.tsx";
import { Updates } from "./pages/Updates.tsx";
import { Discover } from "./pages/Discover.tsx";
import { Services } from "./pages/Services.tsx";
import { Taps } from "./pages/Taps.tsx";
import { Maintenance } from "./pages/Maintenance.tsx";
import { Brewfile } from "./pages/Brewfile.tsx";
import { Settings } from "./pages/Settings.tsx";
import { Managers } from "./pages/Managers.tsx";
import { History } from "./pages/History.tsx";
import { Security } from "./pages/Security.tsx";
import { Assistant } from "./pages/Assistant.tsx";
import { CommandPalette } from "./components/CommandPalette.tsx";

export function App() {
  const [paletteOpen, setPaletteOpen] = useState(false);
  const { data: system, isLoading } = useQuery({ queryKey: ["system"], queryFn: api.system });

  if (isLoading) {
    return (
      <div className="grid min-h-screen place-items-center">
        <Spinner className="size-6" />
      </div>
    );
  }
  if (system && !system.brewFound) return <Onboarding />;

  return (
    <>
      <Routes>
        <Route element={<Layout onOpenPalette={() => setPaletteOpen(true)} />}>
          <Route index element={<Dashboard />} />
          <Route path="installed" element={<Installed />} />
          <Route path="updates" element={<Updates />} />
          <Route path="discover" element={<Discover />} />
          <Route path="services" element={<Services />} />
          <Route path="taps" element={<Taps />} />
          <Route path="managers" element={<Managers />} />
          <Route path="maintenance" element={<Maintenance />} />
          <Route path="security" element={<Security />} />
          <Route path="assistant" element={<Assistant />} />
          <Route path="brewfile" element={<Brewfile />} />
          <Route path="history" element={<History />} />
          <Route path="settings" element={<Settings />} />
        </Route>
      </Routes>
      <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} />
    </>
  );
}
