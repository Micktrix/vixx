// Fremskridt og fejl på et kursusforløb. Rene funktioner (testes i progress.test.ts).
// Tallene måler kun eleverne, aldrig underviseren.

type Item = { id: string; kind: "chapter" | "document" | "practice"; refId: string; title: string };
type Attempt = { itemId: string; studentId: string | null; score: number | null; maxScore: number | null; finishedAt: string | null; id: string };
type View = { itemId: string; studentId: string; firstOpenedAt: string; readAt: string | null };
type Answer = { attemptId: string; questionId: string | null; correct: boolean };
type Question = { id: string; quizId: string; text: string; position: number };

export type PracticeResult = { itemId: string; attempts: number; best: number | null; latest: number | null; max: number | null };
export type StudentProgress = {
  studentId: string;
  chaptersRead: number;
  chapters: number;
  practicesTaken: number;
  practices: number;
  averageBest: number | null; // procent af bedste forsøg på de prøver, eleven har taget
  lastActive: string | null;
  results: PracticeResult[];
  read: Set<string>; // kapitler læst / dokumenter åbnet
  opened: Set<string>;
};

export function studentProgress(studentId: string, items: Item[], attempts: Attempt[], views: View[]): StudentProgress {
  const mine = attempts.filter((a) => a.studentId === studentId && a.finishedAt);
  const myViews = views.filter((v) => v.studentId === studentId);
  const chapters = items.filter((i) => i.kind === "chapter");
  const practices = items.filter((i) => i.kind === "practice");
  const read = new Set(myViews.filter((v) => v.readAt).map((v) => v.itemId));
  const opened = new Set(myViews.map((v) => v.itemId));

  const results = practices.map((p): PracticeResult => {
    const list = mine.filter((a) => a.itemId === p.id).sort((a, b) => (a.finishedAt ?? "").localeCompare(b.finishedAt ?? ""));
    const best = list.reduce<Attempt | null>((top, a) => (top === null || (a.score ?? 0) > (top.score ?? 0) ? a : top), null);
    return {
      itemId: p.id,
      attempts: list.length,
      best: best?.score ?? null,
      latest: list.at(-1)?.score ?? null,
      max: best?.maxScore ?? null,
    };
  });
  const taken = results.filter((r) => r.attempts > 0 && r.max);
  const averageBest = taken.length ? Math.round((taken.reduce((sum, r) => sum + (r.best ?? 0) / r.max!, 0) / taken.length) * 100) : null;
  const times = [...mine.map((a) => a.finishedAt!), ...myViews.map((v) => v.readAt ?? v.firstOpenedAt)].sort();

  return {
    studentId,
    chaptersRead: chapters.filter((c) => read.has(c.id)).length,
    chapters: chapters.length,
    practicesTaken: taken.length,
    practices: practices.length,
    averageBest,
    lastActive: times.at(-1) ?? null,
    results,
    read,
    opened,
  };
}

export type QuestionErrors = { questionId: string; text: string; wrong: number; answered: number };

// Hvilke spørgsmål på en øveprøve svares der forkert på? Hver elev tæller én gang pr. spørgsmål (seneste svar).
// studentId = null: hele holdet.
export function questionErrors(
  item: Item,
  questions: Question[],
  attempts: Attempt[],
  answers: Answer[],
  studentId: string | null = null,
): QuestionErrors[] {
  const relevant = attempts
    .filter((a) => a.itemId === item.id && a.finishedAt && a.studentId && (!studentId || a.studentId === studentId))
    .sort((a, b) => (a.finishedAt ?? "").localeCompare(b.finishedAt ?? ""));
  const attemptStudent = new Map(relevant.map((a) => [a.id, a.studentId!]));
  // seneste svar pr. elev pr. spørgsmål
  const latest = new Map<string, boolean>();
  const order = new Map(relevant.map((a, i) => [a.id, i]));
  const sorted = answers.filter((a) => a.questionId && attemptStudent.has(a.attemptId)).sort((a, b) => order.get(a.attemptId)! - order.get(b.attemptId)!);
  for (const a of sorted) latest.set(`${attemptStudent.get(a.attemptId)}|${a.questionId}`, a.correct);

  return questions
    .filter((q) => q.quizId === item.refId)
    .sort((a, b) => a.position - b.position)
    .map((q) => {
      const results = [...latest.entries()].filter(([key]) => key.endsWith(`|${q.id}`)).map(([, correct]) => correct);
      return { questionId: q.id, text: q.text, wrong: results.filter((c) => !c).length, answered: results.length };
    })
    .sort((a, b) => b.wrong - a.wrong || b.wrong / (b.answered || 1) - a.wrong / (a.answered || 1));
}

// "Navn, telefon" pr. linje → liste. Tomme linjer springes over; linjer uden telefon giver en fejl.
export function parseParticipantLines(input: string): { rows: { name: string; phone: string }[]; errors: string[] } {
  const rows: { name: string; phone: string }[] = [];
  const errors: string[] = [];
  input
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .forEach((line, i) => {
      const m = line.match(/^(.*?)[,;\t]\s*([+\d][\d\s-]*)$/) ?? line.match(/^(.*\D)\s+([+\d][\d\s-]{6,})$/);
      if (!m || !m[1].trim()) errors.push(`Linje ${i + 1}: skriv navn og telefon, fx "Jens Hansen, 20456789".`);
      else rows.push({ name: m[1].trim().replace(/[,;]$/, "").trim(), phone: m[2].replace(/[\s-]/g, "") });
    });
  return { rows, errors };
}
