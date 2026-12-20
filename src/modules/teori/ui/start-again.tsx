import { ActionForm } from "@/core/ui/form";
import { startTheory } from "@/modules/teori/student-actions";

// En ny prøve af samme slags (normalprøve eller samme emne).
export function StartAgain({ topicId }: { topicId: string | null }) {
  return (
    <ActionForm action={startTheory} submitLabel={topicId ? "Øv emnet igen" : "Tag en ny normalprøve"} pendingLabel="Starter …" className="flex flex-col gap-1">
      {topicId && <input type="hidden" name="topicId" value={topicId} />}
    </ActionForm>
  );
}
