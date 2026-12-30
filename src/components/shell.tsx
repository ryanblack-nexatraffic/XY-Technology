"use client";

import {
  Bell, Briefcase, ChartBar, ChartLineUp, ClipboardText, ClockCounterClockwise, FileText, Funnel, GearSix, HouseSimple, IdentificationCard, Lightning, List, MagnifyingGlass,
  Moon, Package, PlusCircle, Receipt, SignOut, Sparkle, Sun, Tag, UsersThree, Warning, X, Password, Bank, type Icon,
} from "@phosphor-icons/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Dialog, DropdownMenu, Popover } from "radix-ui";
import { useCallback, useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { signOut } from "@/actions/auth";
import { NAV } from "@/lib/nav";
import type { Notification } from "@/lib/notifications";
import { ROLE_LABEL } from "@/lib/types";
import { useApp } from "./app-context";
import { Mark } from "./brand";
import { useConfirm } from "./confirm";
import { CommandSearch } from "./command-search";
import { buttonClass, cx, Skeleton } from "./ui";

const ICONS: Record<string, Icon> = {
  home: HouseSimple, search: MagnifyingGlass, ai: Sparkle, leads: Funnel, customers: IdentificationCard, quotes: FileText, tasks: ClipboardText, sales: Tag, operations: Briefcase, services: Package,
  schemes: Bank, expenses: Receipt, profit: ChartLineUp, reports: ChartBar, members: UsersThree, alerts: Warning, automation: Lightning, audit: ClockCounterClockwise, settings: GearSix, new: PlusCircle,
};

function NavList({ onNavigate }: { onNavigate?: () => void }) {
  const { user } = useApp();
  const path = usePathname();
  const all = NAV[user.role].flatMap((g) => g.items);
  // The longest matching address wins, so /sales/new does not also highlight /sales.
  const active = all.filter((i) => path === i.href || path.startsWith(`${i.href}/`)).sort((a, b) => b.href.length - a.href.length)[0]?.href;
  return (
    <nav aria-label="Main" className="flex-1 space-y-4 overflow-y-auto px-3 pb-6">
      {NAV[user.role].map((group, i) => (
        <div key={i}>
          {group.title && <p className="mb-1 px-3 text-xs text-muted">{group.title}</p>}
          <ul className="space-y-0.5">
            {group.items.map((item) => {
              const I = ICONS[item.icon], on = item.href === active;
              return (
                <li key={item.href}>
                  <Link href={item.href} onClick={onNavigate} aria-current={on ? "page" : undefined}
                    className={cx("flex min-h-11 items-center gap-3 rounded-control px-3 text-[13.5px] transition-colors lg:min-h-8", on ? "bg-brand-soft font-medium text-brand-ink" : "text-ink/85 hover:bg-sunken hover:text-ink")}>
                    <I size={18} weight={on ? "fill" : "regular"} aria-hidden className={on ? "" : "text-muted"} />{item.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

function Company() {
  const { company } = useApp();
  return <div className="flex min-w-0 items-center gap-3 px-5 py-4"><Mark /><span className="min-w-0 truncate text-sm font-semibold tracking-tight">{company}</span></div>;
}

export function Shell({ children }: { children: ReactNode }) {
  const [menu, setMenu] = useState(false);
  const [search, setSearch] = useState(false);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setSearch((s) => !s); } };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  return (
    <div className="min-h-[100dvh] lg:pl-60 print:pl-0">
      <a href="#main" className="sr-only z-50 rounded-control bg-brand px-4 py-2 text-on-brand focus:not-sr-only focus:fixed focus:left-3 focus:top-3">Skip to content</a>
      <aside className="no-print fixed inset-y-0 left-0 z-20 hidden w-60 flex-col border-r border-line bg-surface lg:flex"><Company /><NavList /></aside>

      <header className="no-print sticky top-0 z-10 flex h-14 items-center gap-1 border-b border-line bg-bg px-3 sm:px-6">
        <Dialog.Root open={menu} onOpenChange={setMenu}>
          <Dialog.Trigger aria-label="Open menu" className={buttonClass({ variant: "quiet", size: "icon" }, "lg:hidden")}><List size={20} /></Dialog.Trigger>
          <Dialog.Portal>
            <Dialog.Overlay className="dialog-overlay fixed inset-0 z-30 bg-[rgb(28_20_29/0.45)]" />
            <Dialog.Content aria-describedby={undefined} className="drawer-panel fixed inset-y-0 left-0 z-40 flex w-[min(300px,86vw)] flex-col bg-surface shadow-pop outline-none">
              <Dialog.Title className="sr-only">Menu</Dialog.Title>
              <div className="flex items-center justify-between pr-2"><Company /><Dialog.Close aria-label="Close menu" className={buttonClass({ variant: "quiet", size: "icon" })}><X size={18} /></Dialog.Close></div>
              <NavList onNavigate={() => setMenu(false)} />
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>
        <button type="button" onClick={() => setSearch(true)} className="mr-auto flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-control border border-line bg-surface px-3 text-left text-[13px] text-muted transition-colors hover:border-line-strong sm:min-h-9 sm:max-w-xs">
          <MagnifyingGlass size={16} aria-hidden /><span className="truncate">Search records</span><kbd className="ml-auto hidden font-mono text-[11px] sm:inline">Ctrl K</kbd>
        </button>
        <NotificationBell />
        <ThemeToggle />
        <UserMenu />
      </header>

      <main id="main" tabIndex={-1} className="print-plain mx-auto max-w-[1320px] px-4 py-6 outline-none sm:px-6 lg:px-8 lg:py-8">{children}</main>
      <CommandSearch open={search} onOpenChange={setSearch} />
    </div>
  );
}

function ThemeToggle() {
  const toggle = () => {
    const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem("theme", next); } catch {}
  };
  return (
    <button type="button" onClick={toggle} aria-label="Switch between light and dark" className={buttonClass({ variant: "quiet", size: "icon" })}>
      <Moon size={18} className="[[data-theme=dark]_&]:hidden" /><Sun size={18} className="hidden [[data-theme=dark]_&]:block" />
    </button>
  );
}

function UserMenu() {
  const { user } = useApp();
  const [pending, start] = useTransition();
  const confirm = useConfirm();
  const initials = user.full_name.split(/\s+/).map((p) => p[0]).slice(0, 2).join("").toUpperCase();
  const item = "flex min-h-11 cursor-pointer items-center gap-2.5 rounded-control px-3 text-[13px] outline-none data-[highlighted]:bg-sunken sm:min-h-9";
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger aria-label="Your account" className="ml-1 grid size-11 place-items-center rounded-full sm:size-9"><span className="grid size-8 place-items-center rounded-full bg-brand-soft text-xs font-semibold text-brand-ink">{initials}</span></DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="end" sideOffset={6} className="dialog-overlay z-50 w-60 rounded-card border border-line bg-surface p-1.5 shadow-pop">
          <div className="px-3 pb-2.5 pt-2"><p className="truncate text-[13px] font-medium">{user.full_name}</p><p className="truncate text-xs text-muted">{user.email}</p><p className="mt-0.5 text-xs text-muted">{ROLE_LABEL[user.role]}</p></div>
          <DropdownMenu.Item asChild><Link href="/change-password" className={item}><Password size={16} />Change password</Link></DropdownMenu.Item>
          <DropdownMenu.Item disabled={pending} onSelect={async () => { if (await confirm({ tone: "primary", title: "Sign out?", body: "Anything you have typed but not saved is lost.", confirm: "Sign out" })) start(() => signOut()); }} className={item}><SignOut size={16} />Sign out</DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

const TONE = { bad: "text-bad", warn: "text-warn", brand: "text-brand-ink" };

function NotificationBell() {
  const app = useApp();
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<{ items: Notification[]; total: number } | null>(null);
  const [failed, setFailed] = useState(false);
  const latest = useRef(0);
  const load = useCallback(async () => {
    const turn = ++latest.current;
    try {
      const r = await fetch("/api/notifications", { cache: "no-store" });
      if (!r.ok) throw new Error();
      const data = await r.json();
      if (turn === latest.current) { setState(data); setFailed(false); }
    } catch { if (turn === latest.current) setFailed(true); }
  }, []);
  // `app` changes whenever an action refreshes the page, so the count follows every change.
  useEffect(() => { const t = setTimeout(load, 150); return () => clearTimeout(t); }, [path, app, load]);
  useEffect(() => { window.addEventListener("focus", load); return () => window.removeEventListener("focus", load); }, [load]);

  const total = state?.total ?? 0;
  return (
    <Popover.Root open={open} onOpenChange={(o) => { setOpen(o); if (o) void load(); }}>
      <Popover.Trigger aria-label={total ? `Notifications, ${total} need attention` : "Notifications"} className={buttonClass({ variant: "quiet", size: "icon" }, "relative ml-1")}>
        <Bell size={18} />
        {total > 0 && <span className="absolute right-0.5 top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-brand px-1 text-[10px] font-semibold leading-none text-on-brand sm:-right-0.5 sm:-top-0.5">{total > 40 ? "40+" : total}</span>}
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content align="end" sideOffset={6} collisionPadding={12} className="dialog-overlay z-50 flex max-h-[min(520px,75dvh)] w-[min(360px,calc(100vw-24px))] flex-col rounded-card border border-line bg-surface shadow-pop outline-none">
          <h2 className="px-4 pb-2 pt-4 text-[15px] font-semibold">Needs attention</h2>
          <div className="overflow-y-auto px-1.5 pb-1.5">
            {!state ? (failed ? <p className="px-3 py-6 text-[13px] text-muted">Notifications could not be loaded. Check your connection.</p> : <div className="space-y-2 p-3"><Skeleton className="h-9" /><Skeleton className="h-9" /></div>)
              : state.items.length ? state.items.map((n) => (
                <Link key={n.id} href={n.href} onClick={() => setOpen(false)} className="block rounded-control px-3 py-2.5 hover:bg-sunken">
                  <span className={cx("block text-[13px] font-medium", TONE[n.tone])}>{n.title}</span><span className="block truncate text-[13px] text-muted">{n.detail}</span>
                </Link>
              )) : <p className="px-3 pb-6 pt-3 text-[13px] text-muted">Nothing needs your attention right now.</p>}
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
