import "server-only";
import { createAdminClient } from "@/core/supabase/admin";
import { createClient } from "@/core/supabase/server";
import { todayDk } from "@/core/dates";

// Kursusmodulet (Prompt B): data til Undervisning → Kurser. RLS sikrer, at kun skolens personale ser noget.

export type ItemKind = "chapter" | "document" | "practice";
export type Category = { id: string; name: string; active: boolean };
export type ContentItem = { id: string; kind: ItemKind; refId: string; title: string; position: number; day: number | null; locked: boolean };
export type RunStatus = "planned" | "active" | "finished";

type ItemRow = {
  id: string;
  kind: ItemKind;
  chapter_id: string | null;
  material_id: string | null;
  quiz_id: string | null;
  position: number;
  day: number | null;
  locked: boolean;
  training_chapters: { title: string } | null;
  materials: { title: string } | null;
  quizzes: { title: string } | null;
};
const ITEM_SELECT = "id, kind, chapter_id, material_id, quiz_id, position, day, locked, training_chapters(title), materials(title), quizzes(title)";

function toItem(r: ItemRow): ContentItem {
  return {
    id: r.id,
    kind: r.kind,
    refId: (r.chapter_id ?? r.material_id ?? r.quiz_id)!,
    title: r.training_chapters?.title ?? r.materials?.title ?? r.quizzes?.title ?? "",
    position: r.position,
    day: r.day,
    locked: r.locked,
  };
}

const byPosition = <T extends { position: number; day: number | null }>(a: T, b: T) =>
  (a.day ?? 0) - (b.day ?? 0) || a.position - b.position;

export function runStatus(run: { starts_on: string; finished_at: string | null }, today = todayDk()): RunStatus {
  if (run.finished_at) return "finished";
  return run.starts_on > today ? "planned" : "active";
}

export async function loadCategories(schoolId: string): Promise<Category[]> {
  const supabase = await createClient();
  const { data } = await supabase.from("categories").select("id, name, active").eq("school_id", schoolId).order("sort_order").order("name");
  return data ?? [];
}

// ---------------------------------------------------------------------------
// Kapitler
// ---------------------------------------------------------------------------
export type ChapterSummary = { id: string; title: string; categoryId: string | null; pages: number; used: number };
export type ChapterPage = { id: string; position: number; heading: string; body: string; imagePath: string | null; imageUrl: string | null };

export async function loadChapters(schoolId: string): Promise<ChapterSummary[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("training_chapters")
    .select("id, title, category_id, training_chapter_pages(count), training_template_items(count)")
    .eq("school_id", schoolId)
    .order("title");
  const count = (v: unknown) => (v as { count: number }[] | null)?.[0]?.count ?? 0;
  return (data ?? []).map((c) => ({
    id: c.id,
    title: c.title,
    categoryId: c.category_id,
    pages: count(c.training_chapter_pages),
    used: count(c.training_template_items),
  }));
}

export async function loadChapter(id: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("training_chapters")
    .select("id, title, category_id, training_chapter_pages(id, position, heading, body, image_path, created_at)")
    .eq("id", id)
    .maybeSingle();
  if (!data) return null;
  type Row = { id: string; position: number; heading: string; body: string; image_path: string | null; created_at: string };
  const rows = ((data.training_chapter_pages ?? []) as Row[]).sort((a, b) => a.position - b.position || a.created_at.localeCompare(b.created_at));
  const pages: ChapterPage[] = await Promise.all(
    rows.map(async (p) => ({ id: p.id, position: p.position, heading: p.heading, body: p.body, imagePath: p.image_path, imageUrl: await imageUrl(p.image_path) })),
  );
  return { id: data.id, title: data.title, categoryId: data.category_id as string | null, pages };
}

// Billeder ligger i fillageret "materials" og vises via et link, der virker en time.
export async function imageUrl(path: string | null | undefined): Promise<string | null> {
  if (!path) return null;
  const { data } = await createAdminClient().storage.from("materials").createSignedUrl(path, 3600);
  return data?.signedUrl ?? null;
}

// ---------------------------------------------------------------------------
// Skabeloner
// ---------------------------------------------------------------------------
export type TemplateSummary = { id: string; name: string; categoryId: string | null; days: number; active: boolean; items: number };

export async function loadTemplates(schoolId: string): Promise<TemplateSummary[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("training_templates")
    .select("id, name, category_id, days, active, training_template_items(count)")
    .eq("school_id", schoolId)
    .order("name");
  return (data ?? []).map((t) => ({
    id: t.id,
    name: t.name,
    categoryId: t.category_id,
    days: t.days,
    active: t.active,
    items: (t.training_template_items as unknown as { count: number }[])?.[0]?.count ?? 0,
  }));
}

export async function loadTemplate(id: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("training_templates")
    .select(`id, name, category_id, description, days, active, training_template_items(${ITEM_SELECT})`)
    .eq("id", id)
    .maybeSingle();
  if (!data) return null;
  const items = ((data.training_template_items ?? []) as unknown as ItemRow[]).map(toItem).sort(byPosition);
  return {
    id: data.id,
    name: data.name,
    categoryId: data.category_id as string | null,
    description: (data.description ?? "") as string,
    days: data.days as number,
    active: data.active as boolean,
    items,
  };
}

// Det, der kan lægges i en skabelon: skolens kapitler, delte materialer og delte quizzer.
export async function loadContentChoices(schoolId: string) {
  const supabase = await createClient();
  const [{ data: chapters }, { data: materials }, { data: quizzes }] = await Promise.all([
    supabase.from("training_chapters").select("id, title").eq("school_id", schoolId).order("title"),
    supabase.from("materials").select("id, title").eq("school_id", schoolId).not("folder_id", "is", null).eq("ready", true).order("title"),
    supabase.from("quizzes").select("id, title, quiz_questions(count)").eq("school_id", schoolId).eq("shared", true).order("title"),
  ]);
  return {
    chapters: (chapters ?? []).map((c) => ({ id: c.id, title: c.title })),
    materials: (materials ?? []).map((m) => ({ id: m.id, title: m.title })),
    quizzes: (quizzes ?? []).map((q) => ({
      id: q.id,
      title: `${q.title} (${(q.quiz_questions as unknown as { count: number }[])?.[0]?.count ?? 0} spørgsmål)`,
    })),
  };
}

// ---------------------------------------------------------------------------
// Forløb
// ---------------------------------------------------------------------------
export type RunSummary = {
  id: string;
  name: string;
  templateName: string;
  categoryId: string | null;
  startsOn: string;
  endsOn: string;
  status: RunStatus;
  participants: number;
};

export async function loadRuns(schoolId: string): Promise<RunSummary[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("training_runs")
    .select("id, name, starts_on, ends_on, finished_at, training_templates(name, category_id), training_participants(count)")
    .eq("school_id", schoolId)
    .order("starts_on", { ascending: false });
  return (data ?? []).map((r) => {
    const t = r.training_templates as unknown as { name: string; category_id: string | null } | null;
    return {
      id: r.id,
      name: r.name,
      templateName: t?.name ?? "",
      categoryId: t?.category_id ?? null,
      startsOn: r.starts_on,
      endsOn: r.ends_on,
      status: runStatus(r),
      participants: (r.training_participants as unknown as { count: number }[])?.[0]?.count ?? 0,
    };
  });
}

export type RunItem = ContentItem & { unlockedAt: string | null; unlockedByName: string | null; open: boolean };
export type Participant = { id: string; studentId: string; name: string; phone: string; active: boolean };
export type Attempt = { id: string; itemId: string; studentId: string | null; score: number | null; maxScore: number | null; finishedAt: string | null };
export type View = { itemId: string; studentId: string; firstOpenedAt: string; readAt: string | null };
export type Answer = { attemptId: string; questionId: string | null; correct: boolean };
export type Question = { id: string; quizId: string; text: string; position: number };

export async function loadRun(id: string) {
  const supabase = await createClient();
  const { data: run } = await supabase
    .from("training_runs")
    .select("id, school_id, name, starts_on, ends_on, finished_at, finished_by_name, template_id, training_templates(name, category_id)")
    .eq("id", id)
    .maybeSingle();
  if (!run) return null;
  const [{ data: items }, { data: participants }, { data: attempts }, { data: views }] = await Promise.all([
    supabase.from("training_run_items").select(`${ITEM_SELECT}, unlocked_at, unlocked_by_name`).eq("run_id", id),
    supabase.from("training_participants").select("id, student_id, students(active, profiles(full_name, phone))").eq("run_id", id),
    supabase.from("practice_attempts").select("id, run_item_id, student_id, score, max_score, finished_at").eq("run_id", id),
    supabase.from("training_item_views").select("run_item_id, student_id, first_opened_at, read_at, training_run_items!inner(run_id)").eq("training_run_items.run_id", id),
  ]);
  const attemptIds = (attempts ?? []).filter((a) => a.finished_at).map((a) => a.id);
  const quizIds = [...new Set((items ?? []).map((i) => i.quiz_id).filter(Boolean))] as string[];
  const [{ data: answers }, { data: questions }] = await Promise.all([
    attemptIds.length
      ? supabase.from("practice_answers").select("attempt_id, question_id, correct").in("attempt_id", attemptIds)
      : Promise.resolve({ data: [] as { attempt_id: string; question_id: string | null; correct: boolean }[] }),
    quizIds.length
      ? supabase.from("quiz_questions").select("id, quiz_id, text, position").in("quiz_id", quizIds)
      : Promise.resolve({ data: [] as { id: string; quiz_id: string; text: string; position: number }[] }),
  ]);

  const template = run.training_templates as unknown as { name: string; category_id: string | null } | null;
  const runItems: RunItem[] = ((items ?? []) as unknown as (ItemRow & { unlocked_at: string | null; unlocked_by_name: string | null })[])
    .map((r) => ({ ...toItem(r), unlockedAt: r.unlocked_at, unlockedByName: r.unlocked_by_name, open: !r.locked || !!r.unlocked_at }))
    .sort(byPosition);
  return {
    id: run.id,
    schoolId: run.school_id as string,
    name: run.name as string,
    templateId: run.template_id as string,
    templateName: template?.name ?? "",
    categoryId: template?.category_id ?? null,
    startsOn: run.starts_on as string,
    endsOn: run.ends_on as string,
    finishedAt: run.finished_at as string | null,
    finishedByName: run.finished_by_name as string | null,
    status: runStatus(run),
    items: runItems,
    participants: (participants ?? [])
      .map((p): Participant => {
        const st = p.students as unknown as { active: boolean; profiles: { full_name: string; phone: string } | null } | null;
        return { id: p.id, studentId: p.student_id, name: st?.profiles?.full_name ?? "", phone: st?.profiles?.phone ?? "", active: st?.active ?? false };
      })
      .sort((a, b) => a.name.localeCompare(b.name, "da")),
    attempts: (attempts ?? []).map((a): Attempt => ({ id: a.id, itemId: a.run_item_id, studentId: a.student_id, score: a.score, maxScore: a.max_score, finishedAt: a.finished_at })),
    views: (views ?? []).map((v): View => ({ itemId: v.run_item_id, studentId: v.student_id, firstOpenedAt: v.first_opened_at, readAt: v.read_at })),
    answers: (answers ?? []).map((a): Answer => ({ attemptId: a.attempt_id, questionId: a.question_id, correct: a.correct })),
    questions: (questions ?? []).map((q): Question => ({ id: q.id, quizId: q.quiz_id, text: q.text, position: q.position })),
  };
}

export type RunData = NonNullable<Awaited<ReturnType<typeof loadRun>>>;

// ---------------------------------------------------------------------------
// Kursister: elever på skolens kursusforløb (og alle elever til søgning).
// ---------------------------------------------------------------------------
export type Trainee = { studentId: string; name: string; phone: string; active: boolean; driving: boolean; runIds: string[] };

export async function loadTrainees(schoolId: string): Promise<Trainee[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("students")
    .select("id, active, course_id, profiles(full_name, phone), training_participants(run_id)")
    .eq("school_id", schoolId)
    .eq("is_demo", false);
  return (data ?? [])
    .map((s) => {
      const p = s.profiles as unknown as { full_name: string; phone: string } | null;
      return {
        studentId: s.id,
        name: p?.full_name ?? "",
        phone: p?.phone ?? "",
        active: s.active,
        driving: !!s.course_id,
        runIds: ((s.training_participants ?? []) as { run_id: string }[]).map((t) => t.run_id),
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name, "da"));
}
