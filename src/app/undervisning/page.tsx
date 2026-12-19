import { redirect } from "next/navigation";
import { requireArea, MODULES } from "@/core/areas";

const HOME = { vidensbank: "/undervisning/materialer", quiz: "/undervisning/quiz", kurser: "/undervisning/kurser" } as const;

// Undervisning har ingen forside endnu: man lander i det første modul, der er slået til.
export default async function TeachingHome() {
  const { access } = await requireArea("undervisning");
  const first = MODULES.find((m) => access.modules[m]);
  if (first) redirect(HOME[first]);
  return (
    <>
      <header>
        <p className="text-sm text-muted">Undervisning</p>
        <h1 className="text-[30px] font-bold">Ingen moduler</h1>
      </header>
      <p className="text-muted">Skolen har slået alle moduler i Undervisning fra. Admin kan slå dem til under Indstillinger → Moduler og adgang.</p>
    </>
  );
}
