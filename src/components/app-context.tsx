"use client";

import { createContext, useContext, useMemo, type ReactNode } from "react";
import { makeFormat, type Format } from "@/lib/format";
import type { Lookup, LookupKind, Member, Profile, Settings, Stage } from "@/lib/types";

type Shared = { user: Profile; settings: Settings; company: string; members: Member[]; stages: Stage[]; lookups: Lookup[]; today: string };
type App = Shared & { format: Format; names: (kind: LookupKind) => string[]; memberName: (id: string | null) => string };

const Context = createContext<App | null>(null);

export function AppProvider({ value, children }: { value: Shared; children: ReactNode }) {
  const app = useMemo<App>(() => ({
    ...value, format: makeFormat(value.settings),
    names: (kind) => value.lookups.filter((l) => l.kind === kind && l.active).map((l) => l.name),
    memberName: (id) => value.members.find((m) => m.id === id)?.full_name ?? "Unassigned",
  }), [value]);
  return <Context value={app}>{children}</Context>;
}
export function useApp() {
  const app = useContext(Context);
  if (!app) throw new Error("useApp must be used inside the signed-in area.");
  return app;
}
