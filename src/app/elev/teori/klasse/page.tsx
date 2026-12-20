import { requireRole } from "@/core/auth/session";
import { CourseScreen } from "@/core/ui/student-screen";
import { STUDENT_TEORI } from "@/modules/teori/paths";
import { ClassJoinForm } from "@/modules/teori/ui/class-join";

export const metadata = { title: "Klasseprøve · Vixx" };

// Eleven går ind i en klasseprøve med koden fra storskærmen (QR-koden udfylder den).
export default async function StudentClassJoinPage({ searchParams }: PageProps<"/elev/teori/klasse">) {
  await requireRole(["student"]);
  const sp = await searchParams;
  const code = typeof sp.kode === "string" ? sp.kode.replace(/\D/g, "").slice(0, 6) : "";
  return (
    <CourseScreen back={{ href: `${STUDENT_TEORI}?vis=proever`, label: "Tilbage til prøver" }} title="Klasseprøve">
      <ClassJoinForm code={code} />
    </CourseScreen>
  );
}
