import { AREA_LABEL, AREA_ROLES, AREAS, MODULE_LABEL, MODULES } from "@/core/area-names";
import { requireRole } from "@/core/auth/session";
import { createClient } from "@/core/supabase/server";
import { Box } from "@/core/ui/box";
import { ActionForm } from "@/core/ui/form";
import { saveModules } from "./actions";

const ROLE_LABEL = { office: "Kontor", instructor: "Lærere" } as const;

const MODULE_TEXT = {
  vidensbank: "Skolens mapper og egne materialer.",
  quiz: "Quizzer til teoriholdene, live på storskærmen.",
  kurser: "Korte kurser med materiale og øveprøver. Ikke bygget endnu.",
  teori: "Teoriundervisning og -prøver. Et tilvalg, som Vixx slår til.",
} as const;

// Indstillinger → Moduler og adgang (kun admin).
export default async function ModulesPage() {
  const { membership } = await requireRole(["admin"]);
  const supabase = await createClient();
  const [{ data: modules }, { data: access }] = await Promise.all([
    supabase.from("school_modules").select("module, enabled").eq("school_id", membership.schoolId),
    supabase.from("area_access").select("role, area, allowed").eq("school_id", membership.schoolId),
  ]);
  const enabled = (m: string) => modules?.find((r) => r.module === m)?.enabled ?? true;
  const allowed = (role: string, area: string) => access?.find((r) => r.role === role && r.area === area)?.allowed ?? true;
  const check = "size-[18px] accent-accent";

  return (
    <>
      <header>
        <p className="text-sm text-muted">Indstillinger</p>
        <h1 className="text-[30px] font-bold">Moduler og adgang</h1>
      </header>
      <ActionForm action={saveModules} submitLabel="Gem" className="flex max-w-[720px] flex-col gap-[18px]">
        <Box title="Moduler i Undervisning">
          <div className="flex flex-col gap-3">
            {MODULES.map((m) => (
              <label key={m} className="flex items-start gap-3">
                <input type="checkbox" name={`module_${m}`} defaultChecked={enabled(m)} className={`${check} mt-0.5`} />
                <span>
                  <b>{MODULE_LABEL[m]}</b>
                  <span className="block text-[14px] text-muted">{MODULE_TEXT[m]}</span>
                </span>
              </label>
            ))}
          </div>
        </Box>
        <Box title="Adgang til områderne">
          <p className="mb-3 text-[14px] text-muted">Admin har altid adgang til begge områder. Elever har aldrig adgang.</p>
          <table className="w-full text-left text-[15px]">
            <thead>
              <tr className="text-[13px] text-muted">
                <th className="py-1.5 font-semibold">Rolle</th>
                {AREAS.map((a) => (
                  <th key={a} className="py-1.5 font-semibold">{AREA_LABEL[a]}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {AREA_ROLES.map((r) => (
                <tr key={r} className="border-t border-line">
                  <td className="py-2.5 font-semibold">{ROLE_LABEL[r]}</td>
                  {AREAS.map((a) => (
                    <td key={a} className="py-2.5">
                      <input type="checkbox" aria-label={`${ROLE_LABEL[r]}: ${AREA_LABEL[a]}`} name={`area_${r}_${a}`} defaultChecked={allowed(r, a)} className={check} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </Box>
      </ActionForm>
    </>
  );
}
