import { CalendarBox } from "@/modules/drift/ui/calendar-box";
import { requireRole } from "@/core/auth/session";
import { siteOrigin } from "@/core/site-url";
import { createClient } from "@/core/supabase/server";
import { newCalendarLink } from "../oplysninger/actions";
import { Screen } from "../screen";

// Mere → "Kalender i telefonen" (Michael 16. dec. 2026; lå før under "Ret mine oplysninger").
export default async function PhoneCalendarPage() {
  const { user, membership } = await requireRole(["instructor"]);
  const supabase = await createClient();
  const { data: own } = await supabase.from("instructors").select("id").eq("school_id", membership.schoolId).eq("user_id", user.id).single();
  const { data } = own ? await supabase.rpc("instructor_private", { p_instructor_id: own.id }).maybeSingle() : { data: null };
  const token = (data as { calendar_token?: string | null } | null)?.calendar_token;

  return (
    <Screen title="Kalender i telefonen" sub={user.fullName} back={{ href: "/laerer/beskeder", label: "Mere" }}>
      {token ? (
        <CalendarBox
          httpsUrl={`${await siteOrigin()}/kalender/${token}.ics`}
          intro="Dine lektioner, bookinger, fravær og ferie vises i telefonens egen kalender og opdateres af sig selv. Godkendelse og registrering sker stadig her i appen."
          newLink={newCalendarLink}
        />
      ) : (
        <p className="rounded-[16px] bg-surface shadow-card px-4 py-3 text-muted">Kalenderen er ikke klar endnu. Kontakt kontoret.</p>
      )}
    </Screen>
  );
}
