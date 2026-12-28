"use client";

import { usePathname, useRouter } from "next/navigation";
import { useTransition } from "react";
import { RANGES } from "@/lib/calc";
import { values } from "../form";
import { Segmented } from "../segmented";
import { Button, cx } from "../ui";

export function RangePicker({ range, from, to }: { range: string; from: string; to: string }) {
  const path = usePathname(), router = useRouter();
  const [pending, start] = useTransition();
  return (
    <div className={cx("no-print mb-5", pending && "opacity-70")}>
      <Segmented label="Period" items={RANGES.map(([k, label]) => ({ href: `${path}?range=${k}`, label, active: range === k }))} />
      {range === "custom" && (
        <form className="mt-3 flex flex-wrap items-end gap-3" onSubmit={(e) => { const v = values(e); start(() => router.replace(`${path}?${new URLSearchParams({ range: "custom", from: v.from, to: v.to })}`)); }}>
          <label className="text-[13px] font-medium">From<input type="date" name="from" defaultValue={from} className="control mt-1.5" /></label>
          <label className="text-[13px] font-medium">To<input type="date" name="to" defaultValue={to} className="control mt-1.5" /></label>
          <Button type="submit" disabled={pending}>Show period</Button>
        </form>
      )}
    </div>
  );
}
