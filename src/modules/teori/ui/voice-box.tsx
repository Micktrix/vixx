import { ActionForm } from "@/core/ui/form";
import { makeMissingAudio } from "@/modules/teori/bank-actions";
import { box } from "@/modules/teori/ui/parts";
import { voiceConfigured } from "@/modules/teori/voice-server";

// Naturlig stemme (kun platformejeren): status og "Lav lyd" til tekster uden lydfil.
export function VoiceBox() {
  const on = voiceConfigured();
  return (
    <section className={box} data-testid="voice-box">
      <div>
        <h2 className="text-lg font-bold">Naturlig stemme</h2>
        <p className="text-sm text-muted">
          Lektionssider og påstande læses op med Azures danske stemme Christel. Lyden laves, når teksten gemmes. Tekster uden lyd læses med
          browserens stemme.
        </p>
      </div>
      {on ? (
        <ActionForm action={makeMissingAudio} submitLabel="Lav lyd til tekster uden lyd" pendingLabel="Laver lyd …" primary={false} className="flex flex-col gap-2">
          <p className="text-sm font-bold text-ok">Slået til</p>
        </ActionForm>
      ) : (
        <p className="text-sm">
          <b>Ikke sat op endnu.</b> Læg Azure-nøglen i Vercel som AZURE_SPEECH_KEY og regionen som AZURE_SPEECH_REGION (fx northeurope).
        </p>
      )}
    </section>
  );
}
