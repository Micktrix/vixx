import { requireModule } from "@/core/areas";
import { MaterialsView } from "@/modules/vidensbank/ui/materials-view";

// Undervisning → Materialer: skolens vidensbank.
export default async function OfficeMaterialsPage({ searchParams }: PageProps<"/undervisning/materialer">) {
  await requireModule("vidensbank");
  return (
    <>
      <header>
        <p className="text-sm text-muted">Undervisning</p>
        <h1 className="text-[30px] font-bold">Materialer</h1>
      </header>
      <div className="max-w-[860px]">
        <MaterialsView base="/undervisning/materialer" params={await searchParams} />
      </div>
    </>
  );
}
