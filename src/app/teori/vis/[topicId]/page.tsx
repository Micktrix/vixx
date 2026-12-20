import { notFound } from "next/navigation";
import { requireRole } from "@/core/auth/session";
import { STAFF_TEORI } from "@/modules/teori/paths";
import { loadStaffLesson } from "@/modules/teori/staff-data";
import { LessonShow } from "@/modules/teori/ui/lesson-show";

export const metadata = { title: "Teori på storskærm · Vixx" };

// En teorilektion på storskærmen i teorilokalet (fuld skærm, uden menu). Funktionen tjekker adgangen.
export default async function LessonShowPage({ params, searchParams }: PageProps<"/teori/vis/[topicId]">) {
  const { membership } = await requireRole(["admin", "office"]);
  const { topicId } = await params;
  const sp = await searchParams;
  const category = typeof sp.kategori === "string" ? sp.kategori : "C";
  const lesson = await loadStaffLesson(membership.schoolId, topicId, category);
  if (!lesson || !lesson.pages.length) notFound();
  return <LessonShow lesson={lesson} closeHref={`${STAFF_TEORI}?kategori=${category}`} />;
}
