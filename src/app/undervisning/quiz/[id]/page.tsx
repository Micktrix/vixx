import { requireModule } from "@/core/areas";
import { QuizEditor } from "@/modules/quiz/ui/quiz-pages";

export default async function OfficeQuizEditPage({ params }: PageProps<"/undervisning/quiz/[id]">) {
  await requireModule("quiz");
  const { id } = await params;
  return (
    <div className="max-w-[860px]">
      <QuizEditor base="/undervisning/quiz" id={id} />
    </div>
  );
}
