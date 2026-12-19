"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { ActionState } from "@/core/action-state";
import { authFieldsForPhone, firstPassword } from "@/core/auth/login-identity";
import { requireRole } from "@/core/auth/session";
import { parseDateInput, todayDk } from "@/core/dates";
import { normalizePhone } from "@/core/phone";
import { createAdminClient } from "@/core/supabase/admin";
import { createClient } from "@/core/supabase/server";
import type { Span } from "@/modules/drift/schedule";
import { getDay } from "../planlaeg/actions";

// Hold og elever. Kontoret (admin og office) opretter og retter; RLS håndhæver det også.

const PAGE = "/kontor/elever";
const text = (formData: FormData, key: string) => String(formData.get(key) ?? "").trim();

export async function saveTeam(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { membership } = await requireRole(["admin", "office"]);
  const id = text(formData, "id") || null;
  const name = text(formData, "name");
  if (!name) return { error: "Skriv holdets navn." };
  if (name.length > 80) return { error: "Navnet er for langt." };
  const startsRaw = text(formData, "startsOn");
  const startsOn = startsRaw ? parseDateInput(startsRaw) : null;
  if (startsRaw && !startsOn) return { error: "Startdatoen er ikke gyldig." };
  const values = {
    name,
    course_id: text(formData, "courseId") || null,
    starts_on: startsOn,
    ...(id ? { active: formData.get("active") === "on" } : {}),
  };

  const supabase = await createClient();
  const { data, error } = id
    ? await supabase.from("teams").update(values).eq("id", id).eq("school_id", membership.schoolId).select("id").single()
    : await supabase.from("teams").insert({ ...values, school_id: membership.schoolId }).select("id").single();
  if (error?.code === "23505") return { error: `Holdet "${name}" findes allerede.` };
  if (error || !data) return { error: "Holdet kunne ikke gemmes. Prøv igen." };
  revalidatePath(PAGE, "layout");
  if (!id) redirect(`${PAGE}/hold/${data.id}`);
  return { message: "Holdet er gemt." };
}

// "Undervisende kørelærere" på holdet (alle holdets elever) eller på eleven uden hold. De kommer øverst på
// elevens modulplan med navn og gemt underskrift. Listen erstattes af det valgte.
export async function savePlanTeachers(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { membership } = await requireRole(["admin", "office"]);
  const column = text(formData, "target") === "team" ? "team_id" : "student_id";
  const id = text(formData, "id");
  const chosen = [...new Set(formData.getAll("planTeachers").map(String).filter(Boolean))];
  const supabase = await createClient();
  const { error: delError } = await supabase.from("plan_teachers").delete().eq(column, id).eq("school_id", membership.schoolId);
  const { error } = chosen.length
    ? await supabase.from("plan_teachers").insert(chosen.map((instructor_id) => ({ school_id: membership.schoolId, [column]: id, instructor_id })))
    : { error: null };
  if (delError || error) return { error: "Kørelærerne kunne ikke gemmes. Prøv igen." };
  revalidatePath(PAGE, "layout");
  return { message: "Undervisende kørelærere er gemt." };
}

// Afslut eller genåbn et hold. Et afsluttet hold kan ikke få nye elever (databasen).
export async function setTeamActive(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { membership } = await requireRole(["admin", "office"]);
  const active = text(formData, "active") === "true";
  const supabase = await createClient();
  const { error } = await supabase.from("teams").update({ active }).eq("id", text(formData, "id")).eq("school_id", membership.schoolId);
  if (error) return { error: "Holdet kunne ikke gemmes. Prøv igen." };
  revalidatePath(PAGE, "layout");
  return undefined;
}

// Elevens faste lærere og om eleven selv må anmode om kørelektioner hos dem.
export async function saveStudentTeachers(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { membership } = await requireRole(["admin", "office"]);
  const studentId = text(formData, "id");
  const chosen = new Set(formData.getAll("instructors").map(String));
  const supabase = await createClient();
  const { error } = await supabase
    .from("students")
    .update({ can_request: formData.get("canRequest") === "on" })
    .eq("id", studentId)
    .eq("school_id", membership.schoolId);
  if (error) return { error: "Eleven kunne ikke gemmes. Prøv igen." };

  const { data: current } = await supabase.from("student_instructors").select("instructor_id").eq("student_id", studentId);
  const had = new Set((current ?? []).map((c) => c.instructor_id));
  const removed = [...had].filter((id) => !chosen.has(id));
  const added = [...chosen].filter((id) => !had.has(id));
  if (removed.length) {
    const { error: e } = await supabase.from("student_instructors").delete().eq("student_id", studentId).in("instructor_id", removed);
    if (e) return { error: "De faste lærere kunne ikke gemmes. Prøv igen." };
  }
  if (added.length) {
    const { error: e } = await supabase
      .from("student_instructors")
      .insert(added.map((instructor_id) => ({ school_id: membership.schoolId, student_id: studentId, instructor_id })));
    if (e) return { error: "De faste lærere kunne ikke gemmes. Prøv igen." };
  }
  revalidatePath(PAGE, "layout");
  revalidatePath("/elev", "layout");
  revalidatePath("/kontor/demo-elev");
  return { message: "Gemt." };
}

// Afslut elevens forløb (fx bestået køreprøve): eleven bliver inaktiv og logges ud. Intet slettes, så
// kvitteringer og lektioner kan findes til dokumentation.
export async function finishStudent(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { membership } = await requireRole(["admin", "office"]);
  const reason = text(formData, "reason");
  const date = parseDateInput(text(formData, "date"));
  const note = text(formData, "note") || null;
  if (!["passed", "stopped", "other"].includes(reason)) return { error: "Vælg en årsag." };
  if (!date || date > todayDk()) return { error: "Vælg en dato, der ikke ligger frem i tiden." };
  if (note && note.length > 300) return { error: "Noten er for lang." };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("students")
    .update({ active: false, finished_on: date, finish_reason: reason, finish_note: note })
    .eq("id", text(formData, "id"))
    .eq("school_id", membership.schoolId)
    .select("user_id")
    .single();
  if (error || !data) return { error: "Forløbet kunne ikke afsluttes. Prøv igen." };
  await createAdminClient().rpc("revoke_user_sessions", { p_user: data.user_id });
  revalidatePath(PAGE, "layout");
  return { message: "Forløbet er afsluttet. Eleven kan ikke længere logge ind." };
}

export async function reopenStudent(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { membership } = await requireRole(["admin", "office"]);
  const supabase = await createClient();
  const { error } = await supabase
    .from("students")
    .update({ active: true, finished_on: null, finish_reason: null, finish_note: null })
    .eq("id", text(formData, "id"))
    .eq("school_id", membership.schoolId);
  if (error) return { error: "Eleven kunne ikke genåbnes. Prøv igen." };
  revalidatePath(PAGE, "layout");
  return { message: "Eleven er aktiv igen og kan logge ind." };
}

function readStudent(formData: FormData) {
  const courseId = text(formData, "courseId");
  if (!courseId) return { error: "Vælg et forløb." } as const;
  const address = text(formData, "address");
  if (address.length > 200) return { error: "Adressen er for lang." } as const;
  const startRaw = text(formData, "courseStartOn");
  const courseStartOn = startRaw ? parseDateInput(startRaw) : null;
  if (startRaw && !courseStartOn) return { error: "Startdatoen er ikke gyldig." } as const;
  return {
    address: address || null,
    manual_gear: formData.get("manualGear") === "on",
    eu_course_id: text(formData, "euCourseId") || null,
    course_start_on: courseStartOn,
    course_id: courseId,
    team_id: text(formData, "teamId") || null,
    service_id: text(formData, "serviceId") || null,
  } as const;
}

// Opretter en elev med login. Findes telefonnummeret allerede i Vixx, bruges den eksisterende login.
export async function createStudent(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { membership } = await requireRole(["admin", "office"]);
  const fullName = text(formData, "fullName");
  const phone = normalizePhone(text(formData, "phone"));
  if (!fullName) return { error: "Skriv elevens navn." };
  if (!phone) return { error: "Skriv et gyldigt telefonnummer, fx 20 45 67 89." };
  const values = readStudent(formData);
  if ("error" in values) return { error: values.error as string };

  const admin = createAdminClient();
  const supabase = await createClient();
  const schoolId = membership.schoolId;

  const { data: existing } = await admin.from("profiles").select("id, full_name").eq("phone", phone).maybeSingle();
  let userId: string;
  let tempPassword: string | undefined;
  if (existing) {
    userId = existing.id;
  } else {
    tempPassword = firstPassword(phone);
    const { data, error } = await admin.auth.admin.createUser({ ...authFieldsForPhone(phone), password: tempPassword });
    if (error || !data.user) return { error: "Eleven kunne ikke oprettes. Prøv igen." };
    userId = data.user.id;
    const { error: profileError } = await admin
      .from("profiles")
      .insert({ id: userId, full_name: fullName, phone, must_change_password: true });
    if (profileError) {
      await admin.auth.admin.deleteUser(userId);
      return { error: "Eleven kunne ikke oprettes. Prøv igen." };
    }
  }

  // Som den indloggede bruger, så RLS og ændringsloggen gælder.
  const { data: student, error } = await supabase
    .from("students")
    .insert({ ...values, school_id: schoolId, user_id: userId })
    .select("id")
    .single();
  if (error || !student) {
    if (!existing) await admin.auth.admin.deleteUser(userId);
    return { error: error?.code === "23505" ? `${existing?.full_name ?? fullName} er allerede elev på skolen.` : "Eleven kunne ikke oprettes. Prøv igen." };
  }

  revalidatePath(PAGE, "layout");
  const name = existing?.full_name ?? fullName;
  return existing
    ? { message: `${name} findes allerede i Vixx og er nu elev på skolen. Eleven logger ind med sin nuværende kode.`, href: `${PAGE}/${student.id}`, hrefLabel: `Åbn ${name}` }
    : {
        message: `${name} er oprettet. Første login er telefonnummeret som både brugernavn og kode. Derefter vælger eleven sin egen kode.`,
        tempPassword,
        href: `${PAGE}/${student.id}`,
        hrefLabel: `Åbn ${name}`,
      };
}

export async function updateStudent(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { membership } = await requireRole(["admin", "office"]);
  const values = readStudent(formData);
  if ("error" in values) return { error: values.error as string };
  const fullName = text(formData, "fullName");
  if (!fullName) return { error: "Skriv elevens navn." };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("students")
    .update(values)
    .eq("id", text(formData, "id"))
    .eq("school_id", membership.schoolId)
    .select("user_id")
    .single();
  if (error || !data) return { error: "Eleven kunne ikke gemmes. Prøv igen." };
  const { error: nameError } = await supabase.from("profiles").update({ full_name: fullName }).eq("id", data.user_id);
  if (nameError) return { error: "Navnet kunne ikke gemmes. Prøv igen." };
  revalidatePath(PAGE, "layout");
  return { message: "Eleven er gemt." };
}

// Nulstil elevens kode til telefonnummeret og log eleven ud.
export async function resetStudentPassword(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { membership } = await requireRole(["admin", "office"]);
  const supabase = await createClient();
  const { data: student } = await supabase
    .from("students")
    .select("user_id, profiles(phone)")
    .eq("id", text(formData, "id"))
    .eq("school_id", membership.schoolId)
    .single();
  const phone = (student?.profiles as unknown as { phone: string } | null)?.phone;
  if (!student || !phone) return { error: "Koden kunne ikke nulstilles. Prøv igen." };

  const admin = createAdminClient();
  const tempPassword = firstPassword(phone);
  const { error } = await admin.auth.admin.updateUserById(student.user_id, { password: tempPassword });
  if (error) return { error: "Koden kunne ikke nulstilles. Prøv igen." };
  await supabase.from("profiles").update({ must_change_password: true }).eq("id", student.user_id);
  await admin.rpc("revoke_user_sessions", { p_user: student.user_id });
  return { message: "Koden er nulstillet til telefonnummeret. Eleven er logget ud.", tempPassword };
}

// Afslut modul fra computeren (21. nov. 2026, erstatter gæstelærer-afslutningen): den indloggede lærer afslutter
// det aktuelle modul uden ny scanning, med sin egen gemte underskrift. Samme regler som ved scanning (record_scan):
// minimum, mørke (7.19), teori, rækkefølge, erklæring og underskrift tjekkes af databasen.
export async function completeModule(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireRole(["instructor"]);
  const theory = text(formData, "theoryLessons");
  const started = text(formData, "startedOn");
  if (formData.get("declaration") !== "on") return { error: "Sæt flueben ved erklæringen." };
  if (text(formData, "selfStudy").length > 500) return { error: "Selvstudie er for langt." };
  if (started && started > todayDk()) return { error: "Startdatoen kan ikke ligge frem i tiden." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("record_scan", {
    p_student: text(formData, "studentId"),
    p_module: text(formData, "moduleId"),
    p_kind: "driving",
    p_count: 0,
    p_skipped: null,
    p_dark: false,
    p_manual_gear: false,
    p_complete: true,
    p_theory_lessons: theory ? Number(theory) : null,
    p_started_on: started || null,
    p_self_study: text(formData, "selfStudy") || null,
    p_transferred: formData.get("transferred") === "on",
  });
  if (error?.code === "23505") return { error: "Modulet er allerede afsluttet." };
  if (["23514", "P0001"].includes(error?.code ?? "")) return { error: error!.message };
  if (error?.code === "42501") return { error: "Du har ikke adgang til at afslutte modulet for denne elev." };
  if (error) return { error: "Modulet kunne ikke afsluttes. Prøv igen." };
  revalidatePath(PAGE, "layout");
  revalidatePath("/laerer", "layout");
  revalidatePath("/elev", "layout");
  return { message: "Modulet er afsluttet." };
}

// Admin annullerer en fejlagtig afslutning med begrundelse. Den slettes ikke, men markeres annulleret og
// logges, og modulet er åbent igen. Kun det seneste afsluttede modul (databasen).
export async function annulModuleCompletion(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { membership } = await requireRole(["admin"]);
  const reason = text(formData, "reason");
  if (!reason) return { error: "Skriv hvorfor afslutningen annulleres." };
  if (reason.length > 500) return { error: "Begrundelsen er for lang." };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("module_completions")
    .update({ annul_reason: reason })
    .eq("id", text(formData, "id"))
    .eq("school_id", membership.schoolId)
    .select("module_number");
  if (error?.code === "23514") return { error: error.message };
  if (error || !data?.length) return { error: "Afslutningen kunne ikke annulleres. Prøv igen." };
  revalidatePath(PAGE, "layout");
  revalidatePath("/elev", "layout");
  revalidatePath("/laerer", "layout");
  return { message: `Afslutningen af modul ${data[0].module_number} er annulleret. Modulet er åbent igen.` };
}

// Admin flytter en elev til en anden version af modulplanen (fx en ny version fra Færdselsstyrelsen).
// Databasen sikrer, at det er en version i brug af elevens eget forløb.
export async function moveStudentPlanVersion(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { membership } = await requireRole(["admin"]);
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("students")
    .update({ plan_template_id: text(formData, "templateId") })
    .eq("id", text(formData, "studentId"))
    .eq("school_id", membership.schoolId)
    .select("id");
  if (error?.code === "23514" || error?.code === "42501") return { error: error.message };
  if (error || !data?.length) return { error: "Eleven kunne ikke flyttes. Prøv igen." };
  revalidatePath(PAGE, "layout");
  return { message: "Eleven er flyttet til den valgte version." };
}

// Aftaler på eleven (21. nov. 2026): KTA, mørkekørsel, teoriprøve og køreprøve. Lærere og kontor. Blandes ikke med
// lærernes skema eller timer.
const KINDS = ["kta", "dark", "theory_test", "driving_test", "lastsikring", "multitest"];

function appointmentDone(error: { code?: string; message: string } | null, message: string): ActionState {
  if (error?.code === "23514") return { error: error.message };
  if (error) return { error: "Aftalen kunne ikke gemmes. Prøv igen." };
  revalidatePath(PAGE, "layout");
  revalidatePath("/laerer", "layout");
  revalidatePath("/elev", "layout");
  return { message };
}

export async function addAppointment(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { membership } = await requireRole(["admin", "office"]);
  const kind = text(formData, "kind");
  const date = parseDateInput(text(formData, "date"));
  const time = text(formData, "time");
  const address = text(formData, "address");
  if (!KINDS.includes(kind)) return { error: "Vælg hvad aftalen gælder." };
  if (!date) return { error: "Vælg datoen." };
  if (time && !/^\d{2}:\d{2}$/.test(time)) return { error: "Skriv klokkeslættet som 12:00." };
  if (address.length > 200) return { error: "Adressen er for lang." };
  const supabase = await createClient();
  const { error } = await supabase.from("student_appointments").insert({
    school_id: membership.schoolId,
    student_id: text(formData, "studentId"),
    kind,
    on_date: date,
    at_time: time || null,
    address: address || null,
  });
  return appointmentDone(error, "Aftalen er gemt.");
}

// Bestået / ikke bestået (eller gennemført) på en booket aftale. Kan ikke ændres bagefter.
export async function setAppointmentStatus(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireRole(["admin", "office"]);
  const status = text(formData, "status");
  if (status !== "passed" && status !== "failed") return { error: "Vælg udfaldet." };
  const supabase = await createClient();
  const id = text(formData, "id");
  const today = todayDk();
  // Markeres den før datoen, er den overstået i dag.
  const { data: row } = await supabase.from("student_appointments").select("on_date").eq("id", id).maybeSingle();
  const change = row && row.on_date > today ? { status, on_date: today } : { status };
  const { error } = await supabase.from("student_appointments").update(change).eq("id", id);
  return appointmentDone(error, status === "passed" ? "Markeret som bestået." : "Markeret som ikke bestået. Tast en ny dato, når prøven er bestilt.");
}

export async function deleteAppointment(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireRole(["admin", "office"]);
  const supabase = await createClient();
  const { data, error } = await supabase.from("student_appointments").delete().eq("id", text(formData, "id")).select("id");
  if (!error && !data?.length) return { error: "Kun en booket aftale kan slettes." };
  return appointmentDone(error, "Aftalen er slettet.");
}

// KTA eller mørke markeret gennemført manuelt (når det ikke er scannet): en gennemført aftale i dag.
export async function markFactDone(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { membership } = await requireRole(["admin", "office"]);
  const kind = text(formData, "kind");
  if (kind !== "kta" && kind !== "dark") return { error: "Kun KTA og mørkekørsel kan markeres gennemført." };
  const date = parseDateInput(text(formData, "date")) ?? todayDk();
  const supabase = await createClient();
  const { error } = await supabase.from("student_appointments").insert({
    school_id: membership.schoolId,
    student_id: text(formData, "studentId"),
    kind,
    on_date: date,
    status: "passed",
  });
  return appointmentDone(error, "Markeret som gennemført.");
}

// EU fra computeren (trin E9c): læreren krydser gennemførte EU-emner og evt. én køretime af på elevens side med valgt
// dato (i dag eller tidligere). Navn og gemt underskrift sættes på som ved scanning.
export async function signEu(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireRole(["instructor"]);
  const topics = formData.getAll("topic").map(String);
  const drive = text(formData, "drive");
  const title = text(formData, "driveTitle");
  const lessons = Number(text(formData, "driveLessons") || "0");
  const date = parseDateInput(text(formData, "date"));
  if (!date) return { error: "Vælg datoen." };
  if (date > todayDk()) return { error: "Datoen kan ikke ligge frem i tiden." };
  if (drive === "other" && (!title || title.length > 80)) return { error: "Skriv køretimens emne." };
  if (drive === "other" && (!Number.isInteger(lessons) || lessons < 1 || lessons > 8)) return { error: "Vælg antal køretimer." };
  if (!topics.length && !drive) return { error: "Vælg mindst ét emne eller en køretime." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("record_eu_signoffs", {
    p_students: [text(formData, "studentId")],
    p_topics: topics,
    p_drive: drive && drive !== "other" ? drive : null,
    p_drive_title: drive === "other" ? title : null,
    p_drive_lessons: drive === "other" ? lessons : null,
    p_date: date,
  });
  if (error?.code === "23514") return { error: error.message };
  if (error?.code === "42501") return { error: "Du har ikke adgang til at bekræfte EU for denne elev." };
  if (error) return { error: "EU kunne ikke gemmes. Prøv igen." };
  revalidatePath(PAGE, "layout");
  revalidatePath("/laerer", "layout");
  revalidatePath("/elev", "layout");
  return { message: "EU er bekræftet." };
}

// Planlæg fra holdtavlen (trin E11): en manglende lektion (1–9, KTA) eller EU-køretime bliver en planlagt lektion i
// lærerens og elevens kalender. Adskilt fra lønnen: ingen ydelse; læreren registrerer selv timerne. Har læreren
// allerede samme lektion på samme tidspunkt (fx KTA med flere elever), sættes eleven på den i stedet.
export async function planFromBoard(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { user, membership } = await requireRole(["admin", "office"]);
  const studentId = text(formData, "studentId");
  const instructorId = text(formData, "instructorId");
  const date = parseDateInput(text(formData, "date"));
  const start = text(formData, "start");
  const schoolLessonId = text(formData, "schoolLessonId") || null;
  const euTopicId = text(formData, "euTopicId") || null;
  const label = text(formData, "label").slice(0, 80);
  if (!instructorId) return { error: "Vælg en underviser." };
  if (!date) return { error: "Vælg en dato." };
  if (date < todayDk()) return { error: "Der kan kun planlægges fra i dag og frem." };
  if (!/^\d{2}:\d{2}$/.test(start)) return { error: "Vælg et starttidspunkt." };
  if (!schoolLessonId && !euTopicId) return { error: "Lektionen mangler." };
  const supabase = await createClient();

  // Antal lektioner á 45 min. følger lektionen.
  let count = 1;
  if (schoolLessonId) {
    const { data } = await supabase.from("school_lessons").select("units").eq("id", schoolLessonId).single();
    count = (data?.units as number[] | undefined)?.length ?? 1;
  } else {
    const { data } = await supabase.from("eu_topics").select("lessons").eq("id", euTopicId!).single();
    count = data?.lessons ?? 1;
  }

  // Samme lektion hos samme lærer på samme tid: sæt eleven på (flere elever på KTA og EU-ture).
  let same = supabase
    .from("scheduled_lessons")
    .select("id, student_ids")
    .eq("school_id", membership.schoolId)
    .eq("instructor_id", instructorId)
    .eq("lesson_date", date)
    .eq("start_time", start);
  same = schoolLessonId ? same.eq("school_lesson_id", schoolLessonId) : same.eq("eu_topic_id", euTopicId!);
  const { data: existing } = await same.maybeSingle();
  if (existing) {
    const ids = (existing.student_ids as string[]) ?? [];
    if (ids.includes(studentId)) return { error: "Eleven er allerede på den lektion." };
    const { error } = await supabase.from("scheduled_lessons").update({ student_ids: [...ids, studentId] }).eq("id", existing.id);
    if (error?.code === "23514") return { error: error.message };
    if (error) return { error: "Eleven kunne ikke sættes på lektionen. Prøv igen." };
  } else {
    const { error } = await supabase.from("scheduled_lessons").insert({
      school_id: membership.schoolId,
      instructor_id: instructorId,
      lesson_date: date,
      start_time: start,
      lesson_count: count,
      service_id: null,
      student_ids: [studentId],
      note: label || null,
      origin: "office",
      created_by: user.id,
      school_lesson_id: schoolLessonId,
      eu_topic_id: euTopicId,
    });
    if (error?.code === "23P01" || error?.code === "23514") return { error: error.message };
    if (error?.code === "42501") return { error: "Du har ikke adgang til at planlægge for denne lærer." };
    if (error) return { error: "Lektionen kunne ikke planlægges. Prøv igen." };
  }
  revalidatePath(PAGE, "layout");
  revalidatePath("/kontor", "layout");
  revalidatePath("/laerer", "layout");
  revalidatePath("/elev", "layout");
  return { message: existing ? "Eleven er sat på den planlagte lektion." : "Lektionen er planlagt og ligger i lærerens kalender." };
}

// Lærerens dag til holdtavlens planlæg-boks: optagede tider, ferie og de starttider, hvor læreren allerede har
// samme lektion (dér kan eleven sættes på, fx KTA med flere elever).
export async function boardDay(
  instructorId: string,
  date: string,
  ref: { schoolLessonId?: string; euTopicId?: string },
): Promise<{ busy: Span[]; join: string[]; holiday: boolean } | null> {
  const { membership } = await requireRole(["admin", "office"]);
  if (!parseDateInput(date)) return null;
  const day = await getDay(instructorId, date);
  if (!day) return null;
  const supabase = await createClient();
  let q = supabase
    .from("scheduled_lessons")
    .select("start_time")
    .eq("school_id", membership.schoolId)
    .eq("instructor_id", instructorId)
    .eq("lesson_date", date);
  q = ref.schoolLessonId ? q.eq("school_lesson_id", ref.schoolLessonId) : q.eq("eu_topic_id", ref.euTopicId ?? "");
  const { data } = await q;
  return {
    busy: [...day.lessons, ...day.absences, ...day.bookings],
    join: (data ?? []).map((l) => String(l.start_time).slice(0, 5)),
    holiday: day.holiday === "approved",
  };
}

// Aflys en planlagt lektion fra holdtavlen for eleven (fx læreren er syg). Er eleven den eneste på lektionen, fjernes
// lektionen fra kalenderen; ellers tages kun eleven af (KTA med flere elever).
export async function cancelBoardPlan(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { membership } = await requireRole(["admin", "office"]);
  const lessonId = text(formData, "lessonId");
  const studentId = text(formData, "studentId");
  const supabase = await createClient();
  const { data: lesson } = await supabase
    .from("scheduled_lessons")
    .select("id, student_ids, school_lesson_id, eu_topic_id")
    .eq("id", lessonId)
    .eq("school_id", membership.schoolId)
    .maybeSingle();
  if (!lesson || (!lesson.school_lesson_id && !lesson.eu_topic_id)) return { error: "Lektionen findes ikke længere." };
  const rest = ((lesson.student_ids as string[]) ?? []).filter((s) => s !== studentId);
  const { error } = rest.length
    ? await supabase.from("scheduled_lessons").update({ student_ids: rest }).eq("id", lesson.id)
    : await supabase.from("scheduled_lessons").delete().eq("id", lesson.id);
  if (error?.code === "23514") return { error: error.message };
  if (error) return { error: "Lektionen kunne ikke aflyses. Prøv igen." };
  revalidatePath(PAGE, "layout");
  revalidatePath("/kontor", "layout");
  revalidatePath("/laerer", "layout");
  revalidatePath("/elev", "layout");
  return { message: rest.length ? "Eleven er taget af lektionen." : "Lektionen er aflyst og fjernet fra kalenderen." };
}
