import Link from "next/link";
import { ActionForm } from "@/core/ui/form";
import { Pill } from "@/core/ui/pill";
import { formatLongDate } from "@/core/dates";
import { formatDuration, formatSpan } from "@/modules/drift/schedule";
import { REASON_LABEL } from "../kontor/schedule-data";
import { deleteCanWork, deleteOwnLesson, deletePlannedLesson } from "./actions";
import { isLocked, STATUS_LABEL, type Teacher, type TeacherPeriod } from "./teacher-data";

const statusTone = { pending: "neutral", approved: "ok", rejected: "bad" } as const;
const bigButton = "flex h-12 w-full items-center justify-center rounded-full text-[15px] font-bold";

// Start- og sluttid over hinanden til venstre i lektionskortet ("08:00" fed, "09:30" dæmpet).
function TimeColumn({ span }: { span: string }) {
  const [from, to] = span.split("–");
  return (
    <span className="flex w-[52px] shrink-0 flex-col tabular-nums leading-tight">
      {/* Tankestregen er skjult, men læses op og holder teksten "08:00–09:30" samlet. */}
      <b className="text-[15px]">
        {from}
        {to && <span className="sr-only">–</span>}
      </b>
      {to && <span className="text-[13px] text-muted">{to}</span>}
    </span>
  );
}

// Dagspanelet under lærerens kalender, som i prototypen.
export function DayPanel({
  teacher,
  period,
  date,
  today,
  lessonResources,
}: {
  teacher: Teacher;
  period: TeacherPeriod;
  date: string;
  today: string;
  lessonResources: Record<string, string>; // lektions-id → bil/lokale
}) {
  const locked = isLocked(period, date);
  const future = date > today;
  const regs = period.registrations.filter((r) => r.date === date);
  const registeredLessonIds = new Set(regs.map((r) => r.scheduledLessonId));
  const open = period.lessons.filter((l) => l.date === date && !registeredLessonIds.has(l.id));
  const absences = period.absences.filter((a) => a.date === date);
  const bookings = period.bookings.filter((b) => b.date === date);
  const holiday = period.holidays.find((h) => h.from <= date && date <= h.to);
  const canWork = period.canWork.filter((c) => c.date === date);
  const total = regs.filter((r) => r.status !== "rejected").reduce((n, r) => n + r.count, 0);

  return (
    <section className="flex flex-col gap-3 rounded-[20px] bg-surface shadow-card p-[18px]" data-testid="day-panel">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-lg font-bold">{formatLongDate(date)}</h2>
        <span className="text-sm text-muted">
          {total} lek.{total ? ` = ${formatDuration(total * teacher.lessonMinutes)}` : ""}
        </span>
      </div>

      {absences.map((a) => (
        <p key={a.id} className="rounded-xl bg-bad-bg px-3.5 py-2.5 text-sm text-bad">
          <b>
            Fravær {formatSpan(a)} · {REASON_LABEL[a.reason]}
          </b>
          <span className="block text-[13px]">Registreret af kontoret</span>
        </p>
      ))}
      {bookings.map((b) => (
        <p key={b.id} className="rounded-xl border border-line2 bg-soft px-3.5 py-2.5 text-sm" data-testid="own-booking">
          <b>
            {formatSpan(b)} · {b.title ? `${b.title} · ${b.resourceName}` : b.resourceName}
          </b>
          <span className="block text-[13px] text-muted">Booket. Du kan ikke planlægges i tidsrummet.</span>
        </p>
      ))}
      {holiday && (
        <p className="rounded-xl bg-soft px-3.5 py-2.5 text-sm">
          {holiday.status === "approved" ? "Du har ferie denne dag." : "Ferie anmodet. Afventer kontoret."}
        </p>
      )}
      {locked && <p className="rounded-xl bg-soft px-3.5 py-2.5 text-sm">Lønperioden er låst. Kontakt kontoret, hvis noget skal rettes.</p>}

      {teacher.onRequest && date >= today && holiday?.status !== "approved" && !locked && (
        <div className="flex flex-col gap-2 rounded-xl border border-ok/30 bg-ok-bg px-3.5 py-3">
          {canWork.map((c) => (
            <div key={c.id} className="flex items-center justify-between gap-2 text-sm">
              <b>Kan arbejde {formatSpan(c)}</b>
              <ActionForm action={deleteCanWork} submitLabel="Fjern" pendingLabel="…" primary={false} className="flex items-center gap-2">
                <input type="hidden" name="id" value={c.id} />
              </ActionForm>
            </div>
          ))}
          <Link href={`/laerer/kan-arbejde?dato=${date}`} className={`${bigButton} border border-ok/40 bg-surface text-ok`}>
            {canWork.length ? "+ Jeg kan arbejde i et andet tidsrum" : "Jeg kan arbejde"}
          </Link>
        </div>
      )}

      {regs.map((r) => {
        const editable = !locked && r.status !== "approved";
        const body = (
          <>
            <TimeColumn span={formatSpan(r)} />
            <span className="flex min-w-0 flex-1 flex-col">
              <b>{r.serviceName}</b>
              {!r.scheduledLessonId && (
                <span>
                  <Pill tone="accent">Uplanlagt</Pill>
                </span>
              )}
              {r.studentName && (
                <span className="text-[13px] text-muted">
                  {r.studentName.includes(",") ? "Elever" : "Elev"}: {r.studentName}
                </span>
              )}
              {r.note && <span className="text-[13px] text-muted">Note: {r.note}</span>}
              {r.status === "rejected" && r.comment && <span className="text-[13px] text-bad">Kontoret: {r.comment}</span>}
              {r.officeEdited && <span className="text-[13px] text-muted">Rettet af kontoret</span>}
              {editable && (
                <span className="text-[13px] font-semibold text-accent-ink">
                  {r.status === "rejected" ? "Tryk for at rette og sende igen" : "Tryk for at rette"}
                </span>
              )}
            </span>
            <span className="flex shrink-0 flex-col items-end gap-1 text-sm">
              {r.count} lek.
              <Pill tone={statusTone[r.status]}>{STATUS_LABEL[r.status]}</Pill>
            </span>
          </>
        );
        const cls = "flex items-start justify-between gap-3 rounded-2xl bg-bg px-3.5 py-3 text-[15px]";
        return editable ? (
          <Link key={r.id} href={`/laerer/registrer?id=${r.id}`} className={`${cls} hover:ring-2 hover:ring-accent/40`} data-testid="registration">
            {body}
          </Link>
        ) : (
          <div key={r.id} className={cls} data-testid="registration">
            {body}
          </div>
        );
      })}

      {open.map((l) => (
        <div
          key={l.id}
          className={`flex items-center justify-between gap-3 rounded-2xl px-3.5 py-3 ${
            l.origin === "instructor" ? "bg-bg" : "bg-accent-bg"
          }`}
          data-testid="planned"
        >
          <TimeColumn span={formatSpan(l)} />
          <span className="flex min-w-0 flex-1 flex-col text-[15px]">
            <span className="text-[12px] font-semibold text-muted">
              {l.planned ? "Planlagt" : l.origin === "instructor" ? "Planlagt af dig" : "Planlagt af kontoret"}
            </span>
            <span>
              <b>{l.serviceName}</b> · {l.count} lek.
              {lessonResources[l.id] && ` · ${lessonResources[l.id]}`}
            </span>
            {l.studentName && <span className="text-[13px] text-muted">{l.studentName.includes(",") ? "Elever" : "Elev"}: {l.studentName}</span>}
            {l.note && !l.planned && <span className="text-[13px] text-muted">Note: {l.note}</span>}
          </span>
          {!locked && !future && (
            <Link
              href={`/laerer/registrer?lektion=${l.id}`}
              className="inline-flex h-10 shrink-0 items-center rounded-full border border-accent bg-accent px-3 text-sm font-bold text-on-accent"
            >
              Til løn
            </Link>
          )}
          {!locked && future && l.planned && (
            <ActionForm action={deletePlannedLesson} submitLabel="Fjern" pendingLabel="…" primary={false} confirmText="Fjern lektionen?" className="flex flex-col items-end gap-1">
              <input type="hidden" name="id" value={l.id} />
            </ActionForm>
          )}
          {!locked && future && l.origin === "instructor" && !l.planned && (
            <span className="flex shrink-0 items-start gap-2">
              <Link
                href={`/laerer/planlaeg?id=${l.id}`}
                className="inline-flex h-10 items-center rounded-full border border-line2 bg-surface px-3 text-sm font-semibold"
              >
                Ret
              </Link>
              <ActionForm
                action={deleteOwnLesson}
                submitLabel="Fjern"
                pendingLabel="…"
                primary={false}
                confirmText="Fjern lektionen?"
                className="flex flex-col items-end gap-1"
              >
                <input type="hidden" name="id" value={l.id} />
              </ActionForm>
            </span>
          )}
        </div>
      ))}

      {!regs.length && !open.length && !holiday && !absences.length && (
        <p className="text-sm text-muted">Intet planlagt eller registreret.</p>
      )}

      {!locked && holiday?.status !== "approved" && (
        <>
          {!future && (
            <Link href={`/laerer/registrer?dato=${date}`} className={`${bigButton} border border-line2 bg-surface`}>
              + Lektioner til løn
            </Link>
          )}
          <p className="text-[13px] text-muted">
            {future
              ? "Planlagte lektioner ligger i kalenderen og tæller ikke i lønnen. Nye lektioner planlægges under \"Planlæg\" i menuen."
              : "Kørt en planlagt lektion? Tryk \"Til løn\" på den. \"Lektioner til løn\" er til det, der ikke var planlagt."}
          </p>
        </>
      )}
    </section>
  );
}
