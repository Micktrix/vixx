import { notFound } from "next/navigation";
import { requireRole } from "@/core/auth/session";
import { CourseScreen } from "@/core/ui/student-screen";
import { STUDENT_TEORI } from "@/modules/teori/paths";
import { loadAttempt } from "@/modules/teori/student-data";
import { StartAgain } from "@/modules/teori/ui/start-again";
import { TheoryReview } from "@/modules/teori/ui/theory-review";
import { TheoryRunner } from "@/modules/teori/ui/theory-runner";

export const metadata = { title: "Teoriprøve · Vixx" };

// En prøve: i gang (svar) eller afleveret (gennemgang).
export default async function TheoryAttemptPage({ params }: PageProps<"/elev/teori/[attempt]">) {
  const { membership } = await requireRole(["student"]);
  const { attempt: id } = await params;
  const attempt = await loadAttempt(membership.schoolId, id);
  if (!attempt) notFound();
  const title = attempt.kind === "normal" ? "Normalprøve" : `Emneprøve · ${attempt.topicTitle ?? ""}`;
  return (
    <CourseScreen back={{ href: `${STUDENT_TEORI}?vis=proever`, label: "Tilbage til prøver" }} title={title} sub={attempt.finishedAt ? "Gennemgang" : "Teoriprøve"}>
      {attempt.finishedAt ? (
        <>
          <TheoryReview attempt={attempt} />
          <StartAgain topicId={attempt.topicId} />
        </>
      ) : (
        <TheoryRunner attempt={attempt} />
      )}
    </CourseScreen>
  );
}
