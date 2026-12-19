import { requireModule } from "@/core/areas";
import { MaterialsView } from "@/modules/vidensbank/ui/materials-view";
import { Screen } from "../screen";

// Lærer-appen → Materialer: skolens vidensbank og egne materialer.
export default async function TeacherMaterialsPage({ searchParams }: PageProps<"/laerer/materialer">) {
  await requireModule("vidensbank");
  return (
    <Screen
      title="Materialer"
      sub="Vidensbank"
      back={{ href: "/laerer", label: "Kalender" }}
    >
      <MaterialsView base="/laerer/materialer" params={await searchParams} />
    </Screen>
  );
}
