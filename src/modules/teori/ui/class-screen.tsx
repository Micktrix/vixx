"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { setClassSessionStatus } from "@/modules/teori/class-session-actions";
import type { ClassSession, ClassStatement } from "@/modules/teori/staff-data";

const pill = "inline-flex h-11 items-center rounded-full px-5 text-[16px] font-bold";

// Klasseprøven på storskærmen. Under prøven: kode, QR-kode og antal (opdateres hvert 3. sekund).
// Gennemgang: spørgsmål for spørgsmål med rigtigt svar, forklaring og holdets svar uden navne.
export function ClassScreen({ session, joinUrl, qrSvg, closeHref }: { session: ClassSession; joinUrl: string; qrSvg: string; closeHref: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (session.status !== "open") return;
    const t = setInterval(() => router.refresh(), 3000);
    return () => clearInterval(t);
  }, [session.status, router]);

  function go(status: "review" | "closed") {
    start(async () => {
      const r = await setClassSessionStatus(session.id, status);
      if (r?.error) setError(r.error);
      else router.refresh();
    });
  }

  return (
    <div className="flex min-h-dvh flex-col bg-bg text-ink">
      <header className="flex items-center gap-4 border-b border-line bg-surface px-6 py-3">
        <b className="text-[18px]">{session.title}</b>
        <span className="text-muted">{session.status === "open" ? "Eleverne tager prøven" : "Gennemgang"}</span>
        <span className="ml-auto flex gap-2">
          {session.status === "review" && (
            <button type="button" disabled={pending} onClick={() => go("closed")} className={`${pill} border border-line bg-surface`}>
              Afslut runden
            </button>
          )}
          <Link href={closeHref} className={`${pill} border border-line bg-surface`}>
            Luk
          </Link>
        </span>
      </header>
      {error && <p className="bg-bad-bg px-6 py-2 font-semibold text-bad">{error}</p>}
      {session.status === "open" ? (
        <Waiting session={session} joinUrl={joinUrl} qrSvg={qrSvg} pending={pending} onReview={() => go("review")} />
      ) : (
        <Review session={session} />
      )}
    </div>
  );
}

function Waiting({ session, joinUrl, qrSvg, pending, onReview }: { session: ClassSession; joinUrl: string; qrSvg: string; pending: boolean; onReview: () => void }) {
  const missing = session.joined - session.finished;
  return (
    <main className="mx-auto flex w-full max-w-[1300px] flex-1 flex-col items-center justify-center gap-10 px-8 py-10 lg:flex-row lg:gap-16">
      <div className="flex flex-col items-center gap-4 text-center">
        <p className="text-[24px] text-muted">Log ind i Vixx, åbn Teori og skriv koden</p>
        <p className="text-[clamp(72px,11vw,150px)] leading-none font-bold tracking-[0.08em] whitespace-nowrap" data-testid="class-code">
          {session.code.slice(0, 3)} {session.code.slice(3)}
        </p>
        <div className="w-[min(36vh,300px)] rounded-[20px] bg-white p-4 shadow-card" dangerouslySetInnerHTML={{ __html: qrSvg }} />
        <p className="text-sm break-all text-muted">{joinUrl}</p>
      </div>
      <div className="flex w-full max-w-[460px] flex-col gap-5 rounded-[24px] bg-surface p-8 shadow-card">
        <p className="text-[clamp(40px,5vw,64px)] leading-none font-bold" data-testid="class-finished">
          {session.finished} af {session.joined}
        </p>
        <p className="text-[22px] text-muted">har afleveret</p>
        {missing > 0 && <p className="text-[18px]">{missing === 1 ? "1 elev er i gang." : `${missing} elever er i gang.`}</p>}
        <button
          type="button"
          disabled={pending || session.joined === 0}
          onClick={onReview}
          className="mt-2 h-14 rounded-full bg-accent px-6 text-[18px] font-bold text-on-accent disabled:opacity-40"
        >
          {pending ? "Starter …" : "Start gennemgang"}
        </button>
        {missing > 0 && <p className="text-sm text-muted">Starter du gennemgangen nu, afleveres de prøver, der ikke er afleveret.</p>}
      </div>
    </main>
  );
}

function Review({ session }: { session: ClassSession }) {
  const [index, setIndex] = useState(0);
  const cards = session.cards;
  const card = cards[Math.min(index, cards.length - 1)];

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "ArrowRight" || e.key === " " || e.key === "PageDown") {
        e.preventDefault();
        setIndex((i) => Math.min(i + 1, cards.length - 1));
      } else if (e.key === "ArrowLeft" || e.key === "PageUp") {
        e.preventDefault();
        setIndex((i) => Math.max(i - 1, 0));
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [cards.length]);

  if (!card) return <p className="p-10 text-center text-[22px] text-muted">Ingen elever tog prøven.</p>;
  const total = session.joined;

  return (
    <>
      <div className="flex items-center gap-4 px-6 pt-4 text-[17px]">
        <b>
          Spørgsmål {index + 1} af {cards.length}
        </b>
        <span className="text-muted">
          {total === 1 ? "1 elev" : `${total} elever`}
          {session.hasLimit && ` · ${session.passed} bestået`}
        </span>
      </div>
      <main className="flex flex-1 items-center px-6 py-5">
        <div className={`mx-auto grid w-full gap-8 ${card.imageUrl ? "max-w-[1600px] lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]" : "max-w-[1100px]"}`}>
          {card.imageUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={card.imageUrl} alt="" className="max-h-[68vh] w-full rounded-[18px] object-contain" />
          )}
          <ol className="flex flex-col gap-4" data-testid="class-review">
            {card.statements.map((s) => (
              <ReviewStatement key={s.position} s={s} total={total} />
            ))}
          </ol>
        </div>
      </main>
      <footer className="flex items-center gap-3 border-t border-line bg-surface px-6 py-3">
        <button type="button" disabled={index === 0} onClick={() => setIndex(index - 1)} className={`${pill} border border-line disabled:opacity-30`}>
          ← Forrige
        </button>
        <span className="flex-1 text-center text-sm text-muted">Piletaster eller mellemrum skifter spørgsmål</span>
        <button
          type="button"
          disabled={index >= cards.length - 1}
          onClick={() => setIndex(index + 1)}
          className={`${pill} bg-accent text-on-accent disabled:opacity-30`}
        >
          Næste →
        </button>
      </footer>
    </>
  );
}

function ReviewStatement({ s, total }: { s: ClassStatement; total: number }) {
  const right = s.correct ? s.yes : s.no;
  const pct = (n: number) => (total ? `${Math.round((n / total) * 100)}%` : "0%");
  return (
    <li className="flex flex-col gap-2 rounded-[18px] bg-surface p-5 shadow-card">
      <div className="flex items-start gap-3">
        <p className="flex-1 text-[clamp(20px,1.8vw,28px)] leading-snug font-semibold">{s.text}</p>
        <span className={`shrink-0 rounded-full px-4 py-1.5 text-[18px] font-bold ${s.correct ? "bg-ok-bg text-ok" : "bg-bad-bg text-bad"}`}>
          {s.correct ? "Ja" : "Nej"}
        </span>
      </div>
      {s.explanation && <p className="text-[clamp(16px,1.3vw,20px)] text-muted">{s.explanation}</p>}
      <div className="flex h-3 overflow-hidden rounded-full bg-soft" aria-hidden>
        <span className="bg-ok" style={{ width: pct(right) }} />
        <span className="bg-bad" style={{ width: pct(total - right - s.blank) }} />
      </div>
      <p className="text-[15px]">
        <b className="text-ok">{right} svarede rigtigt</b>
        <span className="text-muted">
          {" "}
          · {total - right - s.blank} forkert{s.blank > 0 && ` · ${s.blank} ikke svaret`}
        </span>
      </p>
    </li>
  );
}
