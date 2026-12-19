import { requireModule } from "@/core/areas";
import { QuizList } from "@/modules/quiz/ui/quiz-pages";
import { Screen } from "../screen";

// Lærer-appen → Quiz.
export default async function TeacherQuizPage() {
  await requireModule("quiz");
  return (
    <Screen
      title="Quiz"
      sub="Til teoriholdene"
      back={{ href: "/laerer", label: "Kalender" }}
    >
      <QuizList base="/laerer/quiz" />
    </Screen>
  );
}
