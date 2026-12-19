import { TraineeList } from "@/modules/kurser/ui/trainees";

export default async function TraineesPage({ searchParams }: PageProps<"/undervisning/kurser/kursister">) {
  const { q } = await searchParams;
  return <TraineeList q={typeof q === "string" ? q : ""} />;
}
