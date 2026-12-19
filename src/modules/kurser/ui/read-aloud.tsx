"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";

// "Læs højt" til ordblinde: browserens indbyggede oplæsning (gratis; teksten forlader ikke enheden).
// Teksten læses afsnit for afsnit, så det aktuelle afsnit kan fremhæves (onPart), og så lange tekster
// ikke bliver afbrudt (Chrome stopper lange enkelt-oplæsninger).

const RATES = [
  { value: 0.8, label: "Langsom" },
  { value: 1, label: "Normal" },
  { value: 1.2, label: "Hurtig" },
];
const RATE_KEY = "vixx-laes-hoejt-tempo";

const subscribeNothing = () => () => {};
const useSupported = () =>
  useSyncExternalStore(
    subscribeNothing,
    () => typeof window !== "undefined" && "speechSynthesis" in window,
    () => false,
  );

function useDanishVoice(supported: boolean) {
  const [state, setState] = useState<{ loaded: boolean; voice: SpeechSynthesisVoice | null }>({ loaded: false, voice: null });
  useEffect(() => {
    if (!supported) return;
    const pick = () => {
      const voices = window.speechSynthesis.getVoices();
      if (voices.length) setState({ loaded: true, voice: voices.find((v) => v.lang.toLowerCase().startsWith("da")) ?? null });
    };
    pick();
    window.speechSynthesis.addEventListener("voiceschanged", pick);
    return () => window.speechSynthesis.removeEventListener("voiceschanged", pick);
  }, [supported]);
  return state;
}

const pill = "inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-bold";

export function ReadAloud({ parts, onPart }: { parts: string[]; onPart?: (index: number | null) => void }) {
  const supported = useSupported();
  const { loaded, voice } = useDanishVoice(supported);
  const [status, setStatus] = useState<"idle" | "playing" | "paused">("idle");
  const [rate, setRate] = useState(() => (typeof window === "undefined" ? 1 : Number(window.localStorage.getItem(RATE_KEY)) || 1));
  const token = useRef(0); // nyt tal for hver oplæsning; gamle tilbagekald ignoreres
  const onPartRef = useRef(onPart);
  useEffect(() => {
    onPartRef.current = onPart;
  });

  // Stop oplæsningen, når eleven forlader siden eller spørgsmålet (komponenten får en ny key).
  useEffect(
    () => () => {
      token.current++;
      if ("speechSynthesis" in window) window.speechSynthesis.cancel();
      onPartRef.current?.(null);
    },
    [],
  );

  if (!supported) return null;

  const finish = () => {
    setStatus("idle");
    onPartRef.current?.(null);
  };

  const speakFrom = (i: number, t: number) => {
    if (t !== token.current) return;
    if (i >= parts.length) return finish();
    const u = new SpeechSynthesisUtterance(parts[i]);
    u.lang = "da-DK";
    if (voice) u.voice = voice;
    u.rate = rate;
    u.onstart = () => {
      if (t === token.current) onPartRef.current?.(i);
    };
    u.onend = () => speakFrom(i + 1, t);
    u.onerror = (e) => {
      if (t === token.current && e.error !== "interrupted" && e.error !== "canceled") finish();
    };
    window.speechSynthesis.speak(u);
  };

  const start = () => {
    window.speechSynthesis.cancel();
    const t = ++token.current;
    setStatus("playing");
    speakFrom(0, t);
  };
  const stop = () => {
    token.current++;
    window.speechSynthesis.cancel();
    finish();
  };
  const pause = () => {
    window.speechSynthesis.pause();
    setStatus("paused");
  };
  const resume = () => {
    window.speechSynthesis.resume();
    setStatus("playing");
  };
  const chooseRate = (value: number) => {
    setRate(value);
    window.localStorage.setItem(RATE_KEY, String(value));
    if (status !== "idle") stop(); // nyt tempo gælder fra næste tryk på "Læs højt"
  };

  return (
    <div className="flex flex-wrap items-center gap-2" data-testid="read-aloud">
      {status === "idle" ? (
        <button type="button" onClick={start} className={`${pill} bg-accent-bg text-accent-ink hover:bg-accent-line`}>
          <span aria-hidden>🔊</span> Læs højt
        </button>
      ) : (
        <>
          {status === "playing" ? (
            <button type="button" onClick={pause} className={`${pill} bg-accent text-on-accent`}>
              <span aria-hidden>⏸</span> Pause
            </button>
          ) : (
            <button type="button" onClick={resume} className={`${pill} bg-accent text-on-accent`}>
              <span aria-hidden>▶</span> Fortsæt
            </button>
          )}
          <button type="button" onClick={stop} className={`${pill} bg-soft text-ink`}>
            <span aria-hidden>■</span> Stop
          </button>
        </>
      )}
      <div role="group" aria-label="Tempo" className="flex rounded-full bg-soft p-0.5">
        {RATES.map((r) => (
          <button
            key={r.value}
            type="button"
            aria-pressed={rate === r.value}
            onClick={() => chooseRate(r.value)}
            className={`rounded-full px-3 py-1.5 text-[13px] font-semibold ${rate === r.value ? "bg-surface text-ink shadow-card" : "text-muted"}`}
          >
            {r.label}
          </button>
        ))}
      </div>
      {loaded && !voice && <span className="basis-full text-[12px] text-muted">Din enhed har ingen dansk stemme, så udtalen kan være forkert.</span>}
    </div>
  );
}
