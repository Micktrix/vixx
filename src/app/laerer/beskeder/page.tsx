import Link from "next/link";
import { ActionForm } from "@/core/ui/form";
import { icons } from "@/core/ui/icons";
import { formatDate } from "@/core/dates";
import { markMessagesRead } from "../self-service-actions";
import { signOut } from "@/core/auth/actions";
import { loadAccess } from "@/core/areas";
import { requireRole } from "@/core/auth/session";
import { formatPhone } from "@/core/phone";
import { createClient } from "@/core/supabase/server";
import { Screen } from "../screen";

const linkButton =
  "flex h-11 w-full items-center justify-center gap-2 rounded-full border border-line2 bg-surface text-[15px] font-semibold";

const tile = "flex min-h-[52px] items-center rounded-[16px] bg-surface shadow-card px-4 py-3 text-[15px] font-bold hover:border-accent";

export default async function InstructorMessagesPage() {
  const { user, membership } = await requireRole(["instructor"]);
  const access = await loadAccess(membership.schoolId, user.id);
  const teaching = (m: "vidensbank" | "quiz") => access.areas.undervisning && access.modules[m];
  const supabase = await createClient();
  const { data: own } = await supabase
    .from("instructors")
    .select("id")
    .eq("school_id", membership.schoolId)
    .eq("user_id", user.id)
    .single();
  const { data: me } = own
    ? await supabase.rpc("instructor_private", { p_instructor_id: own.id }).maybeSingle<Record<string, string | null>>()
    : { data: null };

  // Beskeder til alle og til læreren selv (RLS). Afsendelse fra kontoret kommer i trin 9.
  const [{ data: messages }, { data: reads }] = await Promise.all([
    supabase.from("messages").select("id, body, created_at").eq("school_id", membership.schoolId).order("created_at", { ascending: false }).limit(50),
    supabase.from("message_reads").select("message_id").eq("user_id", user.id),
  ]);
  const readIds = new Set((reads ?? []).map((r) => r.message_id));
  const unread = (messages ?? []).filter((m) => !readIds.has(m.id));

  const address = [me?.address, [me?.postal_code, me?.city].filter(Boolean).join(" ")].filter(Boolean).join(", ");
  const kin = me?.next_of_kin_name
    ? me.next_of_kin_name + (me.next_of_kin_relation ? ` (${me.next_of_kin_relation})` : "")
    : "";

  const logout = (
    <form action={signOut}>
      <button
        type="submit"
        aria-label="Log ud"
        className="inline-flex size-[42px] items-center justify-center rounded-xl border border-line bg-surface"
      >
        {icons.logout}
      </button>
    </form>
  );

  return (
    <Screen title="Mere" sub={membership.schoolName} action={logout}>
      {/* Genvejene, der før lå under kalenderen (Michael 16. dec. 2026). Materialer og quiz bruges ved computeren. */}
      <nav aria-label="Mere" className="grid grid-cols-2 gap-2" data-testid="more-menu">
        <Link href="/laerer/aabne-tider" className={tile}>
          Åbne tider til elever
        </Link>
        <Link href="/laerer/book" className={tile}>
          Book bil/lokale
        </Link>
        <Link href="/laerer/ferie" className={tile}>
          Anmod om ferie
        </Link>
        <Link href="/laerer/telefonkalender" className={tile}>
          Kalender i telefonen
        </Link>
        <Link href="/laerer/underskrift" className={tile}>
          Min underskrift
        </Link>
        {teaching("vidensbank") && (
          <Link href="/laerer/materialer" className={`${tile} hidden min-[860px]:flex`}>
            Materialer
          </Link>
        )}
        {teaching("quiz") && (
          <Link href="/laerer/quiz" className={`${tile} hidden min-[860px]:flex`}>
            Quiz
          </Link>
        )}
      </nav>
      {/* Beskederne foldet sammen, så de ikke fylder siden (Michael 16. dec. 2026); antallet af ulæste står i overskriften. */}
      <details className="group rounded-[16px] bg-surface shadow-card" data-testid="messages">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-4 py-3 [&::-webkit-details-marker]:hidden">
          <b className="text-[16px]">
            Beskeder
            {unread.length > 0 && <span className="ml-2 rounded-full bg-accent px-2 py-0.5 text-[12px] text-on-accent">{unread.length} nye</span>}
          </b>
          <span className="text-muted transition-transform group-open:rotate-180">▾</span>
        </summary>
      <section className="flex flex-col gap-2 px-3 pb-3">
        {(messages ?? []).map((m) => (
          <article
            key={m.id}
            className={`rounded-[16px] border px-4 py-3 ${readIds.has(m.id) ? "border-line bg-surface" : "border-accent-line bg-accent-bg"}`}
            data-testid="message"
          >
            <p className="whitespace-pre-line">{m.body}</p>
            <p className="mt-1 text-[12px] text-muted">
              {formatDate(m.created_at.slice(0, 10))}
              {!readIds.has(m.id) && " · Ny"}
            </p>
          </article>
        ))}
        {!messages?.length && (
          <p className="rounded-[16px] bg-surface shadow-card px-4 py-3 text-sm text-muted">
            Ingen beskeder. Når kontoret skriver til dig, kan du se det her.
          </p>
        )}
        {unread.length > 0 && (
          <ActionForm action={markMessagesRead} submitLabel="Markér som læst" pendingLabel="…" primary={false}>
            {unread.map((m) => (
              <input key={m.id} type="hidden" name="messageId" value={m.id} />
            ))}
          </ActionForm>
        )}
      </section>
      </details>
      <section className="flex flex-col gap-2.5 rounded-[20px] bg-surface shadow-card p-[18px] text-[15px]">
        <Row label="Logget ind som" value={<b>{user.fullName}</b>} />
        <Row label="Telefon" value={formatPhone(user.phone)} />
        <Row label="Adresse" value={address || "–"} />
        <Row label="Pårørende" value={kin || "–"} />
        <Link href="/laerer/oplysninger" className={linkButton}>
          Ret mine oplysninger
        </Link>
        {user.memberships.length > 1 && (
          <Link href="/vaelg-skole" className="font-semibold text-accent-ink underline underline-offset-[3px]">
            Skift skole
          </Link>
        )}
        <form action={signOut}>
          <button type="submit" className={linkButton}>
            {icons.logout} Log ud
          </button>
        </form>
      </section>
    </Screen>
  );
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-3">
      <span className="text-muted">{label}</span>
      <span className="text-right">{value}</span>
    </div>
  );
}
