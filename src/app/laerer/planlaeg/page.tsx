import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { inputClass } from "@/core/ui/styles";
import { StudentMissing } from "../../kontor/elever/student-missing";
import { busyByResource, loadBookings, loadResources } from "@/modules/drift/booking-data";
import { addDays, formatLongDate, parseDateInput, todayDk } from "@/core/dates";
import { loadStudentOptions } from "@/modules/drift/student-options";
import { createClient } from "@/core/supabase/server";
import { saveOwnLesson } from "../lesson-actions";
import { TeacherLessonForm } from "../lesson-form";
import { Screen } from "../screen";
import { allowedServices, getTeacher, loadTeacherPeriod } from "../teacher-data";

// "Planlæg" i lærerens app (Michael 27. nov. 2026): vælg eleven, se hvad eleven mangler i lektionsplanen (og EU), og
// planlæg det med dato og tid. Lektionen kommer i kalenderen, men tæller ikke i lønnen; den sendes "Til løn", når den er
// kørt. "Anden lektion" (med ydelse, uden lektionsplan) og rettelser bruger den gamle formular.
export default async function PlanOwnLessonPage({ searchParams }: PageProps<"/laerer/planlaeg">) {
  const teacher = await getTeacher();
  const students = await loadStudentOptions(teacher.membership.schoolId, teacher.instructorId);
  const sp = await searchParams;
  const supabase = await createClient();
  const today = todayDk();

  const id = typeof sp.id === "string" ? sp.id : undefined;
  const { data: lesson } = id
    ? await supabase
        .from("scheduled_lessons")
        .select("id, lesson_date, start_time, lesson_count, service_id, student_ids, student_name, note")
        .eq("id", id)
        .eq("origin", "instructor")
        .maybeSingle()
    : { data: null };
  if (id && !lesson) notFound();

  const other = sp.anden === "1" || !!lesson;
  const chosenDate = parseDateInput(typeof sp.dato === "string" ? sp.dato : "");
  if (!other) return <PlanForStudent teacher={teacher} date={chosenDate && chosenDate >= today ? chosenDate : today} studentId={typeof sp.elev === "string" ? sp.elev : ""} />;

  const date = lesson?.lesson_date ?? chosenDate ?? addDays(today, 1);
  if (date <= today) redirect(`/laerer/registrer?dato=${date}`);

  const [period, services, resources, bookings] = await Promise.all([
    loadTeacherPeriod(teacher, date, date),
    allowedServices(teacher),
    loadResources(teacher.membership.schoolId),
    loadBookings(teacher.membership.schoolId, date, date),
  ]);
  const lessonBooking = lesson ? bookings.find((b) => b.lessonId === lesson.id) : undefined;
  const back = `/laerer?dag=${date}`;
  if (period.holidays.some((h) => h.status === "approved")) redirect(back);
  const busy = [...period.lessons.filter((l) => l.id !== lesson?.id), ...period.absences, ...period.bookings];

  return (
    <Screen
      title={lesson ? "Ret planlagt lektion" : "Anden lektion"}
      sub={formatLongDate(date)}
      back={lesson ? { href: back, label: "Kalender" } : { href: "/laerer/bagud", label: "Planlæg" }}
    >
      {!lesson && (
        // Datoen vælges her (før kom den fra kalenderen).
        <form className="flex items-end gap-2" data-testid="other-date">
          <input type="hidden" name="anden" value="1" />
          <label className="flex flex-1 flex-col gap-1.5 text-sm font-bold">
            Dato
            <input type="date" name="dato" min={addDays(today, 1)} defaultValue={date} required className={inputClass} />
          </label>
          <button type="submit" className="h-11 rounded-full border border-line2 bg-surface px-4 text-[15px] font-semibold">
            Vælg
          </button>
        </form>
      )}
      <section className="flex flex-col gap-3 rounded-[20px] bg-surface shadow-card p-[18px]">
        <p className="rounded-xl bg-soft px-3.5 py-2.5 text-sm">
          Lektionen lægges i kalenderen, så kontoret kan se, at du er optaget. Den tæller først med i lønnen, når du har
          trykket &quot;Til løn&quot;.
        </p>
        <TeacherLessonForm
          action={saveOwnLesson}
          submitLabel={lesson ? "Gem ændringer" : "Planlæg"}
          services={services}
          plan={teacher.plan}
          students={students}
          busy={busy}
          hiddenFields={{ date, ...(lesson ? { id: lesson.id } : {}) }}
          resources={resources}
          resourceBusy={busyByResource(bookings, lesson?.id)}
          initial={{
            serviceId: lesson?.service_id,
            count: lesson?.lesson_count,
            start: lesson?.start_time.slice(0, 5),
            studentIds: lesson?.student_ids ?? [],
            studentName: lesson?.student_name ?? undefined,
            note: lesson?.note ?? undefined,
            resourceId: lessonBooking?.resourceId,
          }}
        />
      </section>
    </Screen>
  );
}

// Vælg eleven og planlæg det, eleven mangler: lektion 1–9 og KTA i lektionsplanen og EU-køretimerne.
async function PlanForStudent({ teacher, date, studentId }: { teacher: Awaited<ReturnType<typeof getTeacher>>; date: string; studentId: string }) {
  const schoolId = teacher.membership.schoolId;
  const options = await loadStudentOptions(schoolId, teacher.instructorId);
  const mine = options.filter((o) => o.mine);
  const others = options.filter((o) => !o.mine);

  return (
    <Screen title="Planlæg undervisning" sub={formatLongDate(date)} back={{ href: "/laerer/bagud", label: "Planlæg" }}>
      <form className="flex flex-col gap-2 rounded-[20px] bg-surface shadow-card p-[18px]" data-testid="plan-student">
        <input type="hidden" name="dato" value={date} />
        <label className="flex flex-col gap-1.5 text-sm font-bold">
          Elev
          <select name="elev" defaultValue={studentId} className={inputClass}>
            <option value="">Vælg elev</option>
            {mine.length > 0 && (
              <optgroup label="Mine elever">
                {mine.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
              </optgroup>
            )}
            <optgroup label={mine.length ? "Andre elever" : "Elever"}>
              {others.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
            </optgroup>
          </select>
        </label>
        <button type="submit" className="h-11 rounded-full border border-line2 bg-surface text-[15px] font-semibold">Vis hvad eleven mangler</button>
      </form>

      {studentId && (
        <StudentMissing
          schoolId={schoolId}
          studentId={studentId}
          teachers={[{ id: teacher.instructorId, name: teacher.user.fullName }]}
          plan={teacher.plan}
          instructorId={teacher.instructorId}
          date={date}
          note={'Lektionen kommer i din og elevens kalender. Den tæller ikke i lønnen; tryk "Til løn", når den er kørt.'}
        />
      )}

      {date > todayDk() && (
        <Link href={`/laerer/planlaeg?anden=1&dato=${date}`} className="text-center text-sm font-semibold text-accent-ink underline underline-offset-[3px]">
          Anden lektion (uden lektionsplan)
        </Link>
      )}
    </Screen>
  );
}
