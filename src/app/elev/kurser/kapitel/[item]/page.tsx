import { notFound } from "next/navigation";
import { requireRole } from "@/core/auth/session";
import { findItem, loadStudentChapter, loadStudentCourses } from "@/modules/kurser/student-data";
import { ChapterReader } from "@/modules/kurser/ui/chapter-reader";
import { Screen } from "@/app/laerer/screen";

// Et kapitel side for side (?side=2). Sidste side markerer kapitlet som læst.
export default async function StudentChapterPage({ params, searchParams }: PageProps<"/elev/kurser/kapitel/[item]">) {
  const { membership } = await requireRole(["student"]);
  const [{ item }, sp] = await Promise.all([params, searchParams]);
  const found = findItem(await loadStudentCourses(membership.schoolId), item);
  const chapter = found ? await loadStudentChapter(item) : null;
  if (!found || !chapter) notFound();
  const back = {
    href: `/elev/kurser/${found.course.id}`,
    label: found.course.name,
  };
  if (!chapter.pages.length) {
    return (
      <Screen title={chapter.title} sub="Kapitel" back={back}>
        <p className="rounded-[20px] bg-surface p-[18px] text-muted shadow-card">Kapitlet har ingen sider endnu.</p>
      </Screen>
    );
  }
  const index = Math.min(Math.max(Number(sp.side) || 1, 1), chapter.pages.length) - 1;
  return (
    <Screen title={chapter.title} sub="Kapitel" back={back}>
      <ChapterReader
        itemId={item}
        page={chapter.pages[index]}
        index={index}
        total={chapter.pages.length}
        pageBase={`/elev/kurser/kapitel/${item}`}
        doneHref={back.href}
      />
    </Screen>
  );
}
