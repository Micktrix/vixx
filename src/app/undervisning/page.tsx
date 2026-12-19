import { redirect } from "next/navigation";
import { requireArea } from "@/core/areas";

// I samme rækkefølge som menuen: Kurser først.
const HOME = { kurser: "/undervisning/kurser", vidensbank: "/undervisning/materialer", quiz: "/undervisning/quiz" } as const;
const ORDER = ["kurser", "vidensbank", "quiz"] as const;

// Undervisning har ingen forside endnu: man lander i det første modul, der er slået til.
export default async function TeachingHome() {
  const { access } = await requireArea("undervisning");
  const first = ORDER.find((m) => access.modules[m]);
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
