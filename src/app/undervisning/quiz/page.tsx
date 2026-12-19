import { requireModule } from "@/core/areas";
import { QuizList } from "@/modules/quiz/ui/quiz-pages";

// Undervisning → Quiz: quizzer til teoriholdene, som køres live på storskærmen.
export default async function OfficeQuizPage() {
  await requireModule("quiz");
  return (
    <>
      <header>
        <p className="text-sm text-muted">Undervisning</p>
        <h1 className="text-[30px] font-bold">Quiz</h1>
      </header>
      <div className="max-w-[860px]">
        <QuizList base="/undervisning/quiz" />
      </div>
    </>
  );
}
