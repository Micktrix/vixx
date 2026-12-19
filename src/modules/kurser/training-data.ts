import "server-only";
import { createAdminClient } from "@/core/supabase/admin";
import { createClient } from "@/core/supabase/server";
import { todayDk } from "@/core/dates";

// Undervisning → Kurser: kategorien er kurset (kapitler og øveprøver), holdene ligger i kategorien.
// RLS sikrer, at kun skolens personale ser noget.

export type RunStatus = "planned" | "active" | "finished";

export function runStatus(run: { starts_on: string; finished_at: string | null }, today = todayDk()): RunStatus {
  if (run.finished_at) return "finished";
  return run.starts_on > today ? "planned" : "active";
}

const count = (v: unknown) => (v as { count: number }[] | null)?.[0]?.count ?? 0;

// Billeder ligger i fillageret "materials" og vises via et link, der virker en time.
export async function imageUrls(paths: (string | null | undefined)[]): Promise<Map<string, string>> {
  const unique = [...new Set(paths.filter((p): p is string => !!p))];
  if (!unique.length) return new Map();
  const { data } = await createAdminClient().storage.from("materials").createSignedUrls(unique, 3600);
  return new Map((data ?? []).filter((d) => d.path && d.signedUrl).map((d): [string, string] => [d.path!, d.signedUrl!]));
}

// ---------------------------------------------------------------------------
// Kategorier (fliserne)
// ---------------------------------------------------------------------------
export type Category = {
  id: string;
  name: string;
  active: boolean;
  imagePath: string | null;
  imageUrl: string | null;
  openRuns: number;
  runs: number;
};

export async function loadCategories(schoolId: string): Promise<Category[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("categories")
    .select("id, name, active, image_path, training_runs(starts_on, finished_at)")
    .eq("school_id", schoolId)
    .order("sort_order")
    .order("name");
  const urls = await imageUrls((data ?? []).map((c) => c.image_path));
  return (data ?? []).map((c) => {
    const runs = (c.training_runs ?? []) as { starts_on: string; finished_at: string | null }[];
    return {
      id: c.id,
      name: c.name,
      active: c.active,
      imagePath: c.image_path,
      imageUrl: c.image_path ? (urls.get(c.image_path) ?? null) : null,
      openRuns: runs.filter((r) => !r.finished_at).length,
      runs: runs.length,
    };
  });
}

// ---------------------------------------------------------------------------
// Kursets indhold
// ---------------------------------------------------------------------------
export type ChapterSummary = { id: string; title: string; position: number; pages: number };
export type TestSummary = { id: string; title: string; position: number; questions: number; attempts: number };

export async function loadContent(categoryId: string) {
  const supabase = await createClient();
  const [{ data: chapters }, { data: tests }] = await Promise.all([
    supabase.from("training_chapters").select("id, title, position, created_at, training_chapter_pages(count)").eq("category_id", categoryId),
    supabase.from("training_tests").select("id, title, position, created_at, training_questions(count), practice_attempts(count)").eq("category_id", categoryId),
  ]);
  const order = <T extends { position: number; created_at: string }>(a: T, b: T) => a.position - b.position || a.created_at.localeCompare(b.created_at);
  return {
    chapters: (chapters ?? []).sort(order).map((c): ChapterSummary => ({ id: c.id, title: c.title, position: c.position, pages: count(c.training_chapter_pages) })),
    tests: (tests ?? [])
      .sort(order)
      .map((t): TestSummary => ({ id: t.id, title: t.title, position: t.position, questions: count(t.training_questions), attempts: count(t.practice_attempts) })),
  };
}

export type ChapterPage = {
  id: string;
  position: number;
  heading: string;
  body: string;
  imagePath: string | null;
  imageUrl: string | null;
  videoId: string | null;
};

export async function loadChapter(id: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("training_chapters")
    .select("id, title, category_id, training_chapter_pages(id, position, heading, body, image_path, video_id, created_at)")
    .eq("id", id)
    .maybeSingle();
  if (!data) return null;
  type Row = { id: string; position: number; heading: string; body: string; image_path: string | null; video_id: string | null; created_at: string };
  const rows = ((data.training_chapter_pages ?? []) as Row[]).sort((a, b) => a.position - b.position || a.created_at.localeCompare(b.created_at));
  const urls = await imageUrls(rows.map((p) => p.image_path));
  const pages = rows.map(
    (p): ChapterPage => ({
      id: p.id,
      position: p.position,
      heading: p.heading,
      body: p.body,
      imagePath: p.image_path,
      imageUrl: p.image_path ? (urls.get(p.image_path) ?? null) : null,
      videoId: p.video_id,
    }),
  );
  return { id: data.id, title: data.title, categoryId: data.category_id as string, pages };
}

export type TestQuestion = {
  id: string;
  position: number;
  text: string;
  answers: string[];
  correct: number;
  imagePath: string | null;
  imageUrl: string | null;
  answerImages: { path: string; url: string | null }[];
};

export async function loadTest(id: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("training_tests")
    .select("id, title, category_id, training_questions(id, position, text, answers, correct, image_path, answer_images, created_at)")
    .eq("id", id)
    .maybeSingle();
  if (!data) return null;
  type Row = { id: string; position: number; text: string; answers: string[]; correct: number; image_path: string | null; answer_images: string[] | null; created_at: string };
  const rows = ((data.training_questions ?? []) as Row[]).sort((a, b) => a.position - b.position || a.created_at.localeCompare(b.created_at));
  const urls = await imageUrls(rows.flatMap((q) => [q.image_path, ...(q.answer_images ?? [])]));
  const url = (p: string | null | undefined) => (p ? (urls.get(p) ?? null) : null);
  const questions = rows.map(
    (q): TestQuestion => ({
      id: q.id,
      position: q.position,
      text: q.text,
      answers: q.answers,
      correct: q.correct,
      imagePath: q.image_path,
      imageUrl: url(q.image_path),
      answerImages: q.answers.map((_, i) => ({ path: q.answer_images?.[i] ?? "", url: url(q.answer_images?.[i]) })),
    }),
  );
  return { id: data.id, title: data.title, categoryId: data.category_id as string, questions };
}

// ---------------------------------------------------------------------------
// Hold
// ---------------------------------------------------------------------------
export type RunSummary = { id: string; name: string; categoryId: string; startsOn: string; endsOn: string; status: RunStatus; participants: number };

export async function loadRuns(schoolId: string, categoryId?: string): Promise<RunSummary[]> {
  const supabase = await createClient();
  let query = supabase
    .from("training_runs")
    .select("id, name, category_id, starts_on, ends_on, finished_at, training_participants(count)")
    .eq("school_id", schoolId)
    .order("starts_on", { ascending: false });
  if (categoryId) query = query.eq("category_id", categoryId);
  const { data } = await query;
  return (data ?? []).map((r) => ({
    id: r.id,
    name: r.name,
    categoryId: r.category_id,
    startsOn: r.starts_on,
    endsOn: r.ends_on,
    status: runStatus(r),
    participants: count(r.training_participants),
  }));
}

export type Item = { id: string; kind: "chapter" | "practice"; refId: string; title: string };
export type RunTest = Item & { open: boolean; unlockedAt: string | null; unlockedByName: string | null; questions: number };
export type Participant = { id: string; studentId: string; name: string; phone: string; active: boolean };
export type Attempt = { id: string; itemId: string; studentId: string | null; score: number | null; maxScore: number | null; finishedAt: string | null };
export type View = { itemId: string; studentId: string; firstOpenedAt: string; readAt: string | null };
export type Answer = { attemptId: string; questionId: string | null; correct: boolean };
export type Question = { id: string; quizId: string; text: string; position: number };

export async function loadRun(id: string) {
  const supabase = await createClient();
  const { data: run } = await supabase
    .from("training_runs")
    .select("id, school_id, name, category_id, starts_on, ends_on, finished_at, finished_by_name, categories(name)")
    .eq("id", id)
    .maybeSingle();
  if (!run) return null;
  const [content, { data: unlocks }, { data: participants }, { data: attempts }, { data: views }, { data: questions }] = await Promise.all([
    loadContent(run.category_id),
    supabase.from("training_unlocks").select("test_id, unlocked_at, unlocked_by_name").eq("run_id", id),
    supabase.from("training_participants").select("id, student_id, students(active, profiles(full_name, phone))").eq("run_id", id),
    supabase.from("practice_attempts").select("id, test_id, student_id, score, max_score, finished_at").eq("run_id", id),
    supabase.from("training_chapter_views").select("chapter_id, student_id, first_opened_at, read_at").eq("run_id", id),
    supabase.from("training_questions").select("id, test_id, text, position, training_tests!inner(category_id)").eq("training_tests.category_id", run.category_id),
  ]);
  const attemptIds = (attempts ?? []).filter((a) => a.finished_at).map((a) => a.id);
  const { data: answers } = attemptIds.length
    ? await supabase.from("practice_answers").select("attempt_id, question_id, correct").in("attempt_id", attemptIds)
    : { data: [] as { attempt_id: string; question_id: string | null; correct: boolean }[] };
  const unlocked = new Map((unlocks ?? []).map((u) => [u.test_id, u]));

  const chapters: Item[] = content.chapters.map((c) => ({ id: c.id, kind: "chapter", refId: c.id, title: c.title }));
  const tests: RunTest[] = content.tests.map((t) => ({
    id: t.id,
    kind: "practice",
    refId: t.id,
    title: t.title,
    questions: t.questions,
    open: unlocked.has(t.id),
    unlockedAt: unlocked.get(t.id)?.unlocked_at ?? null,
    unlockedByName: unlocked.get(t.id)?.unlocked_by_name ?? null,
  }));
  return {
    id: run.id,
    schoolId: run.school_id as string,
    name: run.name as string,
    categoryId: run.category_id as string,
    categoryName: (run.categories as unknown as { name: string } | null)?.name ?? "",
    startsOn: run.starts_on as string,
    endsOn: run.ends_on as string,
    finishedAt: run.finished_at as string | null,
    finishedByName: run.finished_by_name as string | null,
    status: runStatus(run),
    chapters,
    tests,
    items: [...chapters, ...tests] as Item[],
    participants: (participants ?? [])
      .map((p): Participant => {
        const st = p.students as unknown as { active: boolean; profiles: { full_name: string; phone: string } | null } | null;
        return { id: p.id, studentId: p.student_id, name: st?.profiles?.full_name ?? "", phone: st?.profiles?.phone ?? "", active: st?.active ?? false };
      })
      .sort((a, b) => a.name.localeCompare(b.name, "da")),
    attempts: (attempts ?? []).map((a): Attempt => ({ id: a.id, itemId: a.test_id, studentId: a.student_id, score: a.score, maxScore: a.max_score, finishedAt: a.finished_at })),
    views: (views ?? []).map((v): View => ({ itemId: v.chapter_id, studentId: v.student_id, firstOpenedAt: v.first_opened_at, readAt: v.read_at })),
    answers: (answers ?? []).map((a): Answer => ({ attemptId: a.attempt_id, questionId: a.question_id, correct: a.correct })),
    questions: (questions ?? []).map((q): Question => ({ id: q.id, quizId: q.test_id, text: q.text, position: q.position })),
  };
}

export type RunData = NonNullable<Awaited<ReturnType<typeof loadRun>>>;

// ---------------------------------------------------------------------------
// Kursister: elever på skolens hold (og alle elever til søgning).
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
