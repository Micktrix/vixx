import { notFound } from "next/navigation";
import { requireRole } from "@/core/auth/session";
import { loadStudentChapter, loadStudentCourses } from "@/modules/kurser/student-data";
import { ChapterReader } from "@/modules/kurser/ui/chapter-reader";
import { CourseScreen } from "@/modules/kurser/ui/student-screen";

// Et kapitel side for side (?side=2). Sidste side markerer kapitlet som læst.
export default async function StudentChapterPage({ params, searchParams }: PageProps<"/elev/kurser/[run]/kapitel/[chapter]">) {
  const { membership } = await requireRole(["student"]);
  const [{ run, chapter: chapterId }, sp] = await Promise.all([params, searchParams]);
  const course = (await loadStudentCourses(membership.schoolId)).find((c) => c.id === run);
  const chapter = course ? await loadStudentChapter(run, chapterId) : null;
  if (!course || !chapter) notFound();
  const back = { href: `/elev/kurser/${course.id}`, label: `Tilbage til ${course.name}` };
  if (!chapter.pages.length) {
    return (
      <CourseScreen title={chapter.title} sub="Kapitel" back={back}>
        <p className="rounded-[20px] bg-surface p-[18px] text-muted shadow-card">Kapitlet har ingen sider endnu.</p>
      </CourseScreen>
    );
  }
  const index = Math.min(Math.max(Number(sp.side) || 1, 1), chapter.pages.length) - 1;
  return (
    <CourseScreen title={chapter.title} sub="Kapitel" back={back}>
      <ChapterReader
        runId={run}
        itemId={chapterId}
        page={chapter.pages[index]}
        index={index}
        total={chapter.pages.length}
        pageBase={`/elev/kurser/${run}/kapitel/${chapterId}`}
        doneHref={back.href}
      />
    </CourseScreen>
  );
}
