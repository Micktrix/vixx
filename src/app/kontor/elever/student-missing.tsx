import { todayDk } from "@/core/dates";
import { lengthText, lessonLabel } from "@/modules/drift/lesson-plan";
import type { LessonPlan } from "@/modules/drift/schedule";
import { createClient } from "@/core/supabase/server";
import { PlanCell, PlannerProvider } from "./board-planner";
import { loadBoardPlans, loadEuHours, loadStudents } from "./data";

// Det, eleven mangler (lektion 1–9, KTA og EU-køretimer), hver med planlæg-boksen (som holdtavlen). Bruges af lærerens
// "Planlæg undervisning" og af "Elever der skal køres" på computeren (Michael 16. dec. 2026).
export async function StudentMissing({
  schoolId,
  studentId,
  teachers,
  plan,
  instructorId,
  date,
  note,
}: {
  schoolId: string;
  studentId: string;
  teachers: { id: string; name: string }[];
  plan: LessonPlan;
  instructorId?: string; // valgt på forhånd (læreren selv)
  date?: string;
  note: string;
}) {
  const [{ students, courses }, euHours, planned] = await Promise.all([loadStudents(schoolId), loadEuHours(schoolId), loadBoardPlans(schoolId, todayDk())]);
  const student = students.find((s) => s.id === studentId && s.active);
  if (!student) return null;
  const course = courses.find((c) => c.id === student.courseId);
  const eu = student.euCourseId ? euHours.get(student.euCourseId) : undefined;
  const missing = (course?.lessons ?? []).filter((l) => !student.lessonSignoffs.some((x) => x.school_lesson_id === l.id));
  const drives = (eu?.driveList ?? []).filter((d) => !student.euSignoffs.some((x) => x.kind === "drive" && x.eu_topic_id === d.id));
  const row = "flex w-full items-center justify-between gap-3 rounded-xl border border-line px-3.5 py-2.5 text-left text-[15px] hover:border-accent";
  const status = (ref: string) => {
    const on = planned.get(`${studentId}:${ref}`);
    return on ? (
      <span className="shrink-0 rounded-full bg-warn-bg px-2 py-0.5 text-[12px] font-semibold text-warn">
        Planlagt {Number(on.date.slice(8, 10))}/{Number(on.date.slice(5, 7))} kl. {on.start}
      </span>
    ) : (
      <span className="shrink-0 text-sm font-semibold text-accent-ink">Planlæg ›</span>
    );
  };

  return (
    <PlannerProvider teachers={teachers} plan={plan} today={todayDk()} instructorId={instructorId} date={date}>
      <section className="flex flex-col gap-2 rounded-[20px] bg-surface shadow-card p-[18px]" data-testid="plan-missing">
        <h2 className="text-lg font-bold">{student.name} mangler</h2>
        {course && !course.lessons.length && <p className="text-sm text-muted">{course.name} har ingen lektionsplan. Brug &quot;Anden lektion&quot;.</p>}
        {course && course.lessons.length > 0 && !missing.length && <p className="text-sm text-muted">Alle lektioner i lektionsplanen er kørt.</p>}
        {missing.map((l) => (
          <PlanCell
            key={l.id}
            studentId={student.id}
            studentName={student.name}
            className={row}
            target={{ type: "lesson", schoolLessonId: l.id, count: l.units.length || 1, label: l.kind === "kta" ? "KTA" : lessonLabel(l), anyTime: l.kind === "dark" }}
            planned={planned.get(`${student.id}:${l.id}`)}
          >
            <span className="flex flex-col">
              <b>{l.kind === "kta" ? "KTA (køreteknisk anlæg)" : lessonLabel(l)}</b>
              <span className="text-[13px] text-muted">{lengthText(l)}</span>
            </span>
            {status(l.id)}
          </PlanCell>
        ))}
        {drives.length > 0 && <h3 className="mt-2 text-[15px] font-bold">{eu!.name}</h3>}
        {drives.map((d) => (
          <PlanCell
            key={d.id}
            studentId={student.id}
            studentName={student.name}
            className={row}
            target={{ type: "eu", euTopicId: d.id, count: d.lessons, label: d.title }}
            planned={planned.get(`${student.id}:${d.id}`)}
          >
            <span className="flex flex-col">
              <b>{d.title}</b>
              <span className="text-[13px] text-muted">
                {d.lessons} {d.lessons === 1 ? "lektion" : "lektioner"}
              </span>
            </span>
            {status(d.id)}
          </PlanCell>
        ))}
        <p className="text-[13px] text-muted">{note}</p>
      </section>
    </PlannerProvider>
  );
}

// Skolens aktive undervisere (til planlæg-boksen på computeren).
export async function loadActiveTeachers(schoolId: string) {
  const supabase = await createClient();
  const { data } = await supabase.from("instructors").select("id, active_until, school_members(active, profiles(full_name))").eq("school_id", schoolId);
  return (data ?? [])
    .filter((i) => {
      const m = i.school_members as unknown as { active: boolean } | null;
      return !!m?.active && (!i.active_until || i.active_until >= todayDk());
    })
    .map((i) => ({ id: i.id, name: (i.school_members as unknown as { profiles: { full_name: string } | null }).profiles?.full_name ?? "" }))
    .sort((a, b) => a.name.localeCompare(b.name, "da"));
}
