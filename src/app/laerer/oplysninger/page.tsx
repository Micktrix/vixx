import { ActionForm, TextField } from "@/core/ui/form";
import { requireRole } from "@/core/auth/session";
import { CONTACT_FIELDS, KIN_FIELDS, type FieldDef } from "@/modules/drift/instructor-fields";
import { formatPhone } from "@/core/phone";
import { createClient } from "@/core/supabase/server";
import { Screen } from "../screen";
import { updateOwnDetails } from "./actions";

export default async function OwnDetailsPage() {
  const { user, membership } = await requireRole(["instructor"]);
  const supabase = await createClient();
  // De private felter kan kun hentes via instructor_private (admin og læreren selv).
  const { data: own } = await supabase
    .from("instructors")
    .select("id")
    .eq("school_id", membership.schoolId)
    .eq("user_id", user.id)
    .single();
  const { data } = own
    ? await supabase.rpc("instructor_private", { p_instructor_id: own.id }).maybeSingle()
    : { data: null };
  const values = (data ?? {}) as Record<string, string | null>;

  const back = { href: "/laerer/beskeder", label: "Tilbage" };

  return (
    <Screen title="Mine oplysninger" sub={user.fullName} back={back}>
      <section className="rounded-[20px] bg-surface shadow-card p-[18px]">
        <ActionForm action={updateOwnDetails} submitLabel="Gem oplysninger" className="flex flex-col gap-5">
          <Group legend="Kontakt" fields={CONTACT_FIELDS} values={values} />
          <Group legend="Nærmeste pårørende" fields={KIN_FIELDS} values={values} />
          <p className="text-[13px] text-muted">
            Navn og telefon ({formatPhone(user.phone)}) samt ansættelsesoplysninger rettes af kontoret.
          </p>
        </ActionForm>
      </section>
    </Screen>
  );
}

function Group({ legend, fields, values }: { legend: string; fields: FieldDef[]; values: Record<string, string | null> }) {
  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="mb-2 text-sm font-bold">{legend}</legend>
      {fields.map((f) => (
        <TextField key={f.key} label={f.label} name={f.key} type={f.type} inputMode={f.inputMode} defaultValue={values[f.key] ?? ""} />
      ))}
    </fieldset>
  );
}
