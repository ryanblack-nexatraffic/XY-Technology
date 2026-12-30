"use client";

import { usePathname, useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { RANGES } from "@/lib/calc";
import { DateField, Form, values } from "../form";
import { Segmented } from "../segmented";
import { Button, cx } from "../ui";

export function RangePicker({ range, from, to }: { range: string; from: string; to: string }) {
  const path = usePathname(), router = useRouter();
  const [pending, start] = useTransition();
  const [first, setFirst] = useState(from), [last, setLast] = useState(to);
  return (
    <div className={cx("no-print mb-5", pending && "opacity-70")}>
      <Segmented label="Period" items={RANGES.map(([k, label]) => ({ href: `${path}?range=${k}`, label, active: range === k }))} />
      {range === "custom" && (
        <Form className="mt-3 flex flex-wrap items-end gap-3" onSubmit={(e) => { const v = values(e); start(() => router.replace(`${path}?${new URLSearchParams({ range: "custom", from: v.from, to: v.to })}`)); }}>
          <DateField label="From" name="from" value={first} onValue={setFirst} max={last || undefined} className="w-44" />
          <DateField label="To" name="to" value={last} onValue={setLast} min={first || undefined} className="w-44" />
          <Button type="submit" disabled={pending}>Show period</Button>
        </Form>
      )}
    </div>
  );
}
