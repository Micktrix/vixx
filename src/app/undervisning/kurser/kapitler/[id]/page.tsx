import { ChapterEditor } from "@/modules/kurser/ui/chapters";

export default async function ChapterPage({ params }: PageProps<"/undervisning/kurser/kapitler/[id]">) {
  const { id } = await params;
  return <ChapterEditor id={id} />;
}
