import { notFound } from "next/navigation";
import { requireRole } from "@/core/auth/session";
import { CourseScreen } from "@/core/ui/student-screen";
import { STUDENT_TEORI, studentLessonHref } from "@/modules/teori/paths";
import { loadStudentLesson, loadStudentTheory } from "@/modules/teori/student-data";
import { topicLabel } from "@/modules/teori/topics";
import { LessonReader } from "@/modules/teori/ui/lesson-reader";
import { StartButton } from "@/modules/teori/ui/student-theory";

export const metadata = { title: "Lektion · Teori · Vixx" };

// En lektion side for side; sidste side giver flueben og "Øv emnet nu".
export default async function StudentLessonPage({ params, searchParams }: PageProps<"/elev/teori/lektion/[topicId]">) {
  const { membership } = await requireRole(["student"]);
  const { topicId } = await params;
  const sp = await searchParams;
  const [lesson, theory] = await Promise.all([loadStudentLesson(membership.schoolId, topicId), loadStudentTheory(membership.schoolId)]);
  if (!lesson || !lesson.pages.length || !theory) notFound();
  const n = Math.min(Math.max(1, Number(sp.side) || 1), lesson.pages.length) - 1;
  const questions = theory.topics.filter((t) => t.id === topicId || t.parentId === topicId).reduce((s, t) => s + t.questions, 0);
  const back = `${STUDENT_TEORI}?vis=undervisning`;

  return (
    <CourseScreen back={{ href: back, label: "Tilbage til undervisning" }} title={topicLabel(lesson)} sub="Undervisning">
      <LessonReader
        lessonId={lesson.lessonId}
        page={lesson.pages[n]}
        index={n}
        total={lesson.pages.length}
        pageBase={studentLessonHref(topicId)}
        backHref={back}
        practice={questions > 0 ? <StartButton topicId={topicId} label="Øv emnet nu" /> : null}
      />
    </CourseScreen>
  );
}
