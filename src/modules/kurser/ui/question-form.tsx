"use client";

import { ResultBox, useFormAction } from "@/core/ui/form";
import { inputClass, primaryButtonClass } from "@/core/ui/styles";
import { saveQuestion } from "@/modules/kurser/training-actions";
import type { TestQuestion } from "@/modules/kurser/training-data";
import { ImagePicker, useCourseImage } from "@/modules/kurser/ui/course-image";

const LETTERS = ["A", "B", "C", "D"];

function AnswerRow({ index, categoryId, initial }: { index: number; categoryId: string; initial?: TestQuestion }) {
  const letter = LETTERS[index];
  const start = initial?.answerImages[index];
  const img = useCourseImage(categoryId, start?.path && start.url ? { path: start.path, url: start.url } : null);
  return (
    <div className="flex flex-col gap-2 rounded-xl border border-line p-2.5" data-testid={`answer-${letter}`}>
      <label className="flex items-center gap-2">
        <input
          type="radio"
          name="correct"
          value={index}
          defaultChecked={(initial?.correct ?? 0) === index}
          required
          className="size-[20px] accent-accent"
          aria-label={`${letter} er rigtigt`}
        />
        <span className="grid size-8 shrink-0 place-items-center rounded-full bg-accent-bg text-sm font-bold text-accent-ink">{letter}</span>
        <input
          name="answers"
          defaultValue={initial?.answers[index] ?? ""}
          maxLength={120}
          placeholder={index < 2 ? `Svar ${letter}` : `Svar ${letter} (valgfrit)`}
          aria-label={`Svar ${letter}`}
          className={inputClass}
        />
      </label>
      <input type="hidden" name="answerImages" value={img.image?.path ?? ""} />
      <div className="pl-[68px]">
        <ImagePicker img={img} label={`Billede til svar ${letter}`} size="h-12" />
      </div>
    </div>
  );
}

// Ét spørgsmål: tekst, evt. billede, 2–4 svar (tekst og/eller billede) og det rigtige svar.
export function QuestionForm({ categoryId, testId, position, initial }: { categoryId: string; testId: string; position: number; initial?: TestQuestion }) {
  const { state, onSubmit, pending } = useFormAction(saveQuestion);
  const img = useCourseImage(categoryId, initial?.imagePath && initial.imageUrl ? { path: initial.imagePath, url: initial.imageUrl } : null);

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-3" data-testid="question-form">
      <input type="hidden" name="testId" value={testId} />
      <input type="hidden" name="position" value={position} />
      {initial && <input type="hidden" name="id" value={initial.id} />}
      <input type="hidden" name="imagePath" value={img.image?.path ?? ""} />
      <label className="flex flex-col gap-1.5 text-sm font-bold">
        Spørgsmål
        <input name="text" required maxLength={300} defaultValue={initial?.text} placeholder="Fx Hvor skal det tungeste gods stå?" className={inputClass} />
      </label>
      <ImagePicker img={img} label="Billede til spørgsmålet (valgfrit)" />
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-bold">Svar (sæt prik ved det rigtige)</legend>
        {LETTERS.map((letter, i) => (
          <AnswerRow key={letter} index={i} categoryId={categoryId} initial={initial} />
        ))}
      </fieldset>
      <div>
        <button type="submit" disabled={pending || img.uploading} className={primaryButtonClass}>
          {pending ? "Gemmer …" : initial ? "Gem spørgsmålet" : "Tilføj spørgsmålet"}
        </button>
      </div>
      <ResultBox state={state} />
    </form>
  );
}
