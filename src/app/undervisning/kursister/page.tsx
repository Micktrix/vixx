import { requireModule } from "@/core/areas";
import { TraineeList } from "@/modules/kurser/ui/trainees";

export default async function TraineesPage({ searchParams }: PageProps<"/undervisning/kursister">) {
  await requireModule("kurser");
  const { q } = await searchParams;
  return <TraineeList q={Array.isArray(q) ? q[0] : q} />;
}
