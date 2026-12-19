import "server-only";
import { todayDk } from "@/core/dates";
import { createClient } from "@/core/supabase/server";
import { loadStudents, type CourseInfo, type StudentInfo } from "./data";

// "Elever der skal køres" (trin E15, Michael 16. dec. 2026): elever, der er bagud i forhold til deres hold, på tværs af
// alle hold. Ingen fast tidsplan (kørekort og EU flyder sammen, og prøven tages, når eleven er klar): kun sammenligning
// med de andre på samme hold og forløb. Kørekort tælles i kørte lektioner (lektionsplanen) eller kørselslektioner (B),
// EU i køretimer. Handler om eleverne, ikke om at måle lærerne.

export type BehindRow = {
  studentId: string;
  name: string;
  teamId: string;
  teamName: string;
  what: string; // fx "C" eller "EU Gods"
  unit: string; // "lektioner", "kørselslektioner" eller "køretimer"
  mine: number;
  avg: number; // holdets gennemsnit (samme forløb)
  gap: number;
  nextPlanned: string | null; // næste planlagte lektion med eleven
  instructorIds: string[]; // elevens faste lærere
};

// Kørt indtil nu: lektionsplanens kørte lektioner, ellers kørselslektioner i modulerne (B).
function licenseDone(s: StudentInfo, course: CourseInfo) {
  if (course.lessons.length) return s.lessonSignoffs.filter((x) => course.lessons.some((l) => l.id === x.school_lesson_id)).length;
  return s.moduleCounts.filter((m) => m.kind === "driving").reduce((n, m) => n + m.lesson_count, 0);
}
const euDone = (s: StudentInfo) => s.euSignoffs.filter((x) => x.kind === "drive").length;

export async function loadBehind(schoolId: string): Promise<BehindRow[]> {
  const supabase = await createClient();
  const today = todayDk();
  const [{ teams, students, courses }, { data: fixed }, { data: planned }] = await Promise.all([
    loadStudents(schoolId),
    supabase.from("student_instructors").select("student_id, instructor_id").eq("school_id", schoolId),
    supabase.from("scheduled_lessons").select("lesson_date, student_ids").eq("school_id", schoolId).gte("lesson_date", today).order("lesson_date"),
  ]);
  const activeTeams = new Map(teams.filter((t) => t.active).map((t) => [t.id, t]));
  const onTeams = students.filter((s) => s.active && s.teamId && activeTeams.has(s.teamId));
  const next = new Map<string, string>();
  for (const l of planned ?? []) for (const id of (l.student_ids as string[]) ?? []) if (!next.has(id)) next.set(id, l.lesson_date);
  const courseById = new Map(courses.map((c) => [c.id, c]));

  const rows: BehindRow[] = [];
  // Én gruppe pr. hold og forløb; kun grupper med mindst to elever kan sammenlignes.
  const compare = (key: (s: StudentInfo) => string | null, done: (s: StudentInfo) => number, what: (s: StudentInfo) => string, unit: (s: StudentInfo) => string) => {
    const groups = new Map<string, StudentInfo[]>();
    for (const s of onTeams) {
      const k = key(s);
      if (k) groups.set(k, [...(groups.get(k) ?? []), s]);
    }
    for (const group of groups.values()) {
      if (group.length < 2) continue;
      const avg = group.reduce((n, s) => n + done(s), 0) / group.length;
      for (const s of group) {
        const gap = avg - done(s);
        if (gap < 1) continue;
        rows.push({
          studentId: s.id,
          name: s.name,
          teamId: s.teamId!,
          teamName: activeTeams.get(s.teamId!)!.name,
          what: what(s),
          unit: unit(s),
          mine: done(s),
          avg,
          gap,
          nextPlanned: next.get(s.id) ?? null,
          instructorIds: (fixed ?? []).filter((f) => f.student_id === s.id).map((f) => f.instructor_id as string),
        });
      }
    }
  };
  compare(
    (s) => (courseById.get(s.courseId) ? `${s.teamId}:${s.courseId}` : null),
    (s) => licenseDone(s, courseById.get(s.courseId)!),
    (s) => courseById.get(s.courseId)!.name,
    (s) => (courseById.get(s.courseId)!.lessons.length ? "lektioner" : "kørselslektioner"),
  );
  compare(
    (s) => (s.euCourseId ? `${s.teamId}:${s.euCourseId}` : null),
    euDone,
    (s) => courseById.get(s.euCourseId!)?.name ?? "EU",
    () => "køretimer",
  );
  // Mest bagud først; ved lige: dem uden noget planlagt først.
  return rows.sort((a, b) => b.gap - a.gap || Number(!!a.nextPlanned) - Number(!!b.nextPlanned) || a.name.localeCompare(b.name, "da"));
}
