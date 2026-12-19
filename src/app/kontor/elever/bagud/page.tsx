import Link from "next/link";
import { requireRole } from "@/core/auth/session";
import { createClient } from "@/core/supabase/server";
import { loadBehind } from "../behind-data";
import { BehindList, MineToggle } from "../behind-list";

// Computeren: "Elever der skal køres" på tværs af alle hold (trin E15). "Planlæg" åbner elevens manglende lektioner.
export default async function BehindPage({ searchParams }: PageProps<"/kontor/elever/bagud">) {
  const { user, membership } = await requireRole(["admin", "office"]);
  const sp = await searchParams;
  const supabase = await createClient();
  const [rows, { data: me }] = await Promise.all([
    loadBehind(membership.schoolId),
    supabase.from("instructors").select("id").eq("school_id", membership.schoolId).eq("user_id", user.id).maybeSingle(),
  ]);
  const mine = !!me && sp.mine === "1";
  const shown = mine ? rows.filter((r) => r.instructorIds.includes(me!.id)) : rows;

  return (
    <>
      <header className="flex flex-col gap-1">
        <Link href="/kontor/elever" className="text-sm font-semibold text-muted hover:text-ink">
          ‹ Elever/hold
        </Link>
        <h1 className="text-[30px] font-bold">Elever der skal køres</h1>
        <p className="text-muted">Elever, der er bagud i forhold til deres hold. Mest bagud øverst.</p>
      </header>
      {me && <MineToggle base="/kontor/elever/bagud" mine={mine} />}
      <BehindList
        rows={shown}
        planHref={(r) => `/kontor/elever/${r.studentId}/planlaeg`}
        empty={mine ? "Ingen af dine faste elever er bagud i forhold til holdet." : "Ingen elever er bagud i forhold til holdet."}
      />
    </>
  );
}
