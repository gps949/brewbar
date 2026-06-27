import { useEffect } from "react";
import { Command } from "cmdk";
import { useNavigate } from "react-router-dom";
import {
  LayoutDashboard,
  Package,
  ArrowUpCircle,
  Search,
  Server,
  GitBranch,
  Wrench,
  FileText,
  Settings as SettingsIcon,
  RefreshCw,
  Trash2,
} from "lucide-react";
import { useCommandStore } from "@/store/commandStore.ts";
import { useSubmitJob } from "@/lib/useJobs.ts";
import { useT } from "@/i18n/index.ts";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function CommandPalette({ open, onOpenChange }: Props) {
  const t = useT();
  const navigate = useNavigate();
  const openCmd = useCommandStore((s) => s.open);
  const submit = useSubmitJob();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        onOpenChange(true);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onOpenChange]);

  const go = (path: string) => {
    navigate(path);
    onOpenChange(false);
  };
  const act = (fn: () => void) => {
    fn();
    onOpenChange(false);
  };

  const navItems = [
    { icon: LayoutDashboard, key: "nav.dashboard", path: "/" },
    { icon: Package, key: "nav.installed", path: "/installed" },
    { icon: ArrowUpCircle, key: "nav.updates", path: "/updates" },
    { icon: Search, key: "nav.discover", path: "/discover" },
    { icon: Server, key: "nav.services", path: "/services" },
    { icon: GitBranch, key: "nav.taps", path: "/taps" },
    { icon: Wrench, key: "nav.maintenance", path: "/maintenance" },
    { icon: FileText, key: "nav.brewfile", path: "/brewfile" },
    { icon: SettingsIcon, key: "nav.settings", path: "/settings" },
  ];

  return (
    <Command.Dialog
      open={open}
      onOpenChange={onOpenChange}
      label={t("cmd.paletteLabel")}
      className="fixed left-1/2 top-[20%] z-50 w-full max-w-lg -translate-x-1/2 overflow-hidden rounded-xl border bg-popover text-popover-foreground shadow-2xl"
      overlayClassName="fixed inset-0 z-40 bg-black/40 backdrop-blur-sm"
    >
      <Command.Input
        placeholder={t("cmd.placeholder")}
        className="w-full border-b bg-transparent px-4 py-3 text-sm outline-none placeholder:text-muted-foreground"
      />
      <Command.List className="max-h-80 overflow-y-auto p-2">
        <Command.Empty className="px-3 py-6 text-center text-sm text-muted-foreground">{t("cmd.noResults")}</Command.Empty>
        <Command.Group heading={t("cmd.goTo")} className="px-1 text-xs text-muted-foreground [&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5">
          {navItems.map((n) => (
            <Command.Item
              key={n.path}
              onSelect={() => go(n.path)}
              className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-2 text-sm text-foreground data-[selected=true]:bg-accent"
            >
              <n.icon className="size-4 text-muted-foreground" /> {t(n.key)}
            </Command.Item>
          ))}
        </Command.Group>
        <Command.Group heading={t("cmd.actions")} className="px-1 text-xs text-muted-foreground [&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5">
          <Command.Item onSelect={() => act(() => submit({ type: "update" }, { label: t("cmd.updateHomebrew") }))} className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-2 text-sm data-[selected=true]:bg-accent">
            <RefreshCw className="size-4 text-muted-foreground" /> {t("cmd.updateHomebrew")}
          </Command.Item>
          <Command.Item onSelect={() => act(() => openCmd({ type: "upgrade" }, t("updates.upgradeAll")))} className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-2 text-sm data-[selected=true]:bg-accent">
            <ArrowUpCircle className="size-4 text-muted-foreground" /> {t("cmd.upgradeAllPackages")}
          </Command.Item>
          <Command.Item onSelect={() => act(() => openCmd({ type: "cleanup" }, t("cmd.cleanup")))} className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-2 text-sm data-[selected=true]:bg-accent">
            <Trash2 className="size-4 text-muted-foreground" /> {t("cmd.cleanupCaches")}
          </Command.Item>
        </Command.Group>
      </Command.List>
    </Command.Dialog>
  );
}
