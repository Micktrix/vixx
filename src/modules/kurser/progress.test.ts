import { describe, expect, it } from "vitest";
import { ownProgress, questionErrors, studentProgress } from "./progress";

const items = [
  { id: "c1", kind: "chapter" as const, refId: "ch1", title: "Lastsikring" },
  { id: "c2", kind: "chapter" as const, refId: "ch2", title: "Trailer" },
  { id: "p1", kind: "practice" as const, refId: "q1", title: "Prøve 1" },
  { id: "p2", kind: "practice" as const, refId: "q2", title: "Prøve 2" },
];
const attempts = [
  { id: "a1", itemId: "p1", studentId: "s1", score: 5, maxScore: 10, finishedAt: "2026-12-19T09:00:00Z" },
  { id: "a2", itemId: "p1", studentId: "s1", score: 9, maxScore: 10, finishedAt: "2026-12-19T10:00:00Z" },
  { id: "a3", itemId: "p1", studentId: "s1", score: 7, maxScore: 10, finishedAt: "2026-12-19T11:00:00Z" },
  { id: "a4", itemId: "p1", studentId: "s2", score: 2, maxScore: 10, finishedAt: "2026-12-19T09:30:00Z" },
  { id: "a5", itemId: "p2", studentId: "s1", score: null, maxScore: 4, finishedAt: null }, // ikke afleveret
];
const views = [
  { itemId: "c1", studentId: "s1", firstOpenedAt: "2026-12-19T08:00:00Z", readAt: "2026-12-19T08:20:00Z" },
  { itemId: "c2", studentId: "s1", firstOpenedAt: "2026-12-19T08:30:00Z", readAt: null },
];

describe("studentProgress", () => {
  it("tæller læste kapitler, tagne prøver, bedste og seneste score", () => {
    const p = studentProgress("s1", items, attempts, views);
    expect(p.chaptersRead).toBe(1);
    expect(p.chapters).toBe(2);
    expect(p.practicesTaken).toBe(1);
    expect(p.results[0]).toMatchObject({ attempts: 3, best: 9, latest: 7, max: 10 });
    expect(p.results[1].attempts).toBe(0); // et forsøg, der ikke er afleveret, tæller ikke
    expect(p.averageBest).toBe(90);
    expect(p.lastActive).toBe("2026-12-19T11:00:00Z");
  });

  it("en elev uden aktivitet har intet", () => {
    const p = studentProgress("s3", items, attempts, views);
    expect(p).toMatchObject({ chaptersRead: 0, practicesTaken: 0, averageBest: null, lastActive: null });
  });
});

describe("questionErrors", () => {
  const questions = [
    { id: "x", quizId: "q1", text: "Hvor skal tungt gods stå?", position: 1 },
    { id: "y", quizId: "q1", text: "Hvornår surres godset?", position: 2 },
  ];
  const answers = [
    { attemptId: "a1", questionId: "x", correct: false },
    { attemptId: "a1", questionId: "y", correct: false },
    { attemptId: "a3", questionId: "x", correct: true }, // s1s seneste svar på x er rigtigt
    { attemptId: "a3", questionId: "y", correct: false },
    { attemptId: "a4", questionId: "x", correct: false },
  ];

  it("tæller hver elevs seneste svar og sorterer efter flest fejl", () => {
    const errors = questionErrors(items[2], questions, attempts, answers);
    expect(errors.map((e) => [e.questionId, e.wrong, e.answered])).toEqual([
      ["y", 1, 1],
      ["x", 1, 2],
    ]);
  });

  it("kan vise én elevs fejl", () => {
    const errors = questionErrors(items[2], questions, attempts, answers, "s2");
    expect(errors.find((e) => e.questionId === "x")).toMatchObject({ wrong: 1, answered: 1 });
  });
});

describe("ownProgress", () => {
  const ch = (id: string, opened: boolean, read: boolean) => ({ id, title: id, opened, read });
  const t = (id: string, open: boolean, attempts: number) => ({ id, title: id, open, attempts });

  it("foreslår første ulæste kapitel før prøverne", () => {
    const p = ownProgress({ chapters: [ch("a", true, true), ch("b", true, false)], tests: [t("p", true, 0)] });
    expect(p.next).toEqual({ kind: "chapter", id: "b", title: "b", started: true });
    expect(p.percent).toBe(33);
  });

  it("foreslår første åbne prøve, der ikke er taget, når alt er læst", () => {
    const p = ownProgress({ chapters: [ch("a", true, true)], tests: [t("p1", true, 1), t("p2", false, 0), t("p3", true, 0)] });
    expect(p.next).toEqual({ kind: "test", id: "p3", title: "p3" });
  });

  it("venter på underviseren, når kun låste prøver er tilbage", () => {
    const p = ownProgress({ chapters: [ch("a", true, true)], tests: [t("p1", true, 2), t("p2", false, 0)] });
    expect(p.next).toBeNull();
    expect(p.waiting).toBe(true);
    expect(p.percent).toBe(67);
  });

  it("er færdig, når alt er læst og taget", () => {
    const p = ownProgress({ chapters: [ch("a", true, true)], tests: [t("p1", true, 1)] });
    expect(p).toMatchObject({ next: null, waiting: false, percent: 100 });
  });
});
