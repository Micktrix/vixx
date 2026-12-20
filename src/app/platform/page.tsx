import Link from "next/link";
import { LogoMark } from "@/core/ui/logo-mark";
import { Pill } from "@/core/ui/pill";
import { signOut } from "@/core/auth/actions";
import { requirePlatformOwner } from "@/core/auth/session";
import { formatDate } from "@/core/dates";
import { createClient } from "@/core/supabase/server";
import { joinSchool, openSchool, setTheoryAddon } from "./actions";

export const metadata = { title: "Platform · Vixx" };

type SchoolRow = {
  id: string;
  name: string;
  created_at: string;
  school_members: { role: "admin" | "office" | "instructor"; active: boolean }[];
  school_addons: { addon: string }[];
};

const button = "inline-flex h-9 items-center rounded-full border border-line2 bg-surface px-3 text-sm font-semibold";

// Platform-ejerens oversigt: alle skoler, opret ny skole, gå ind på en skole.
export default async function PlatformPage() {
  const user = await requirePlatformOwner();
  const supabase = await createClient();
  const { data } = await supabase
    .from("schools")
    .select("id, name, created_at, school_members(role, active), school_addons(addon)")
    .order("name");
  const schools = (data ?? []) as unknown as SchoolRow[];
  const theoryOn = (s: SchoolRow) => s.school_addons.some((a) => a.addon === "teori");
  const count = (s: SchoolRow, role: string) => s.school_members.filter((m) => m.active && m.role === role).length;

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[1000px] flex-col gap-5 p-[clamp(16px,4vw,44px)]">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <LogoMark />
          <div>
            <p className="text-sm text-muted">Platform · {user.fullName}</p>
            <h1 className="text-[30px] font-bold">Skoler</h1>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Link
            href="/platform/ny"
            className="inline-flex h-11 items-center rounded-full border border-accent bg-accent px-4 text-[15px] font-bold text-on-accent"
          >
            + Ny skole
          </Link>
          <form action={signOut}>
            <button type="submit" className="text-sm font-semibold text-muted hover:text-ink">
              Log ud
            </button>
          </form>
        </div>
      </header>

      <section className="overflow-x-auto rounded-[20px] bg-surface shadow-card">
        <table className="w-full min-w-[780px] text-left text-[15px]">
          <thead className="text-[13px] text-muted">
            <tr>
              <th className="py-2.5 pr-3 pl-[18px] font-semibold">Skole</th>
              <th className="px-3 py-2.5 text-right font-semibold">Admin</th>
              <th className="px-3 py-2.5 text-right font-semibold">Kontor</th>
              <th className="px-3 py-2.5 text-right font-semibold">Lærere</th>
              <th className="px-3 py-2.5 font-semibold">Oprettet</th>
              <th className="px-3 py-2.5 font-semibold">Teori (tilvalg)</th>
              <th className="py-2.5 pr-[18px] pl-3" />
            </tr>
          </thead>
          <tbody>
            {schools.map((s) => {
              const mine = user.memberships.find((m) => m.schoolId === s.id);
              return (
                <tr key={s.id} className="border-t border-line" data-testid="school-row">
                  <td className="py-3 pr-3 pl-[18px]">
                    <b>{s.name}</b>
                    {mine && (
                      <span className="ml-2">
                        <Pill>Du er {mine.role === "admin" ? "admin" : mine.role === "office" ? "kontor" : "lærer"}</Pill>
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-3 text-right">{count(s, "admin")}</td>
                  <td className="px-3 py-3 text-right">{count(s, "office")}</td>
                  <td className="px-3 py-3 text-right">{count(s, "instructor")}</td>
                  <td className="px-3 py-3 whitespace-nowrap">{formatDate(s.created_at.slice(0, 10))}</td>
                  <td className="px-3 py-3">
                    <form action={setTheoryAddon} className="flex items-center gap-2" data-testid="theory-addon">
                      <input type="hidden" name="schoolId" value={s.id} />
                      <input type="hidden" name="on" value={theoryOn(s) ? "0" : "1"} />
                      {theoryOn(s) ? <Pill tone="ok">Slået til</Pill> : <span className="text-sm text-muted">Fra</span>}
                      <button type="submit" className={button}>
                        {theoryOn(s) ? "Slå fra" : "Slå til"}
                      </button>
                    </form>
                  </td>
                  <td className="py-3 pr-[18px] pl-3 text-right">
                    {mine && mine.role !== "instructor" ? (
                      <form action={openSchool}>
                        <input type="hidden" name="schoolId" value={s.id} />
                        <button type="submit" className={button}>
                          Åbn
                        </button>
                      </form>
                    ) : (
                      <form action={joinSchool}>
                        <input type="hidden" name="schoolId" value={s.id} />
                        <button type="submit" className={button} title="Du bliver admin på skolen. Det kan ses af skolen og står i ændringsloggen.">
                          Gå ind som admin
                        </button>
                      </form>
                    )}
                  </td>
                </tr>
              );
            })}
            {!schools.length && (
              <tr>
                <td colSpan={7} className="px-[18px] py-4 text-muted">
                  Ingen skoler endnu.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </section>
      <p className="text-[13px] text-muted">
        &quot;Gå ind som admin&quot; gør dig til admin på skolen, så du kan hjælpe. Det kan ses under skolens undervisere og står i
        ændringsloggen. Du kan fjerne dig selv igen ved at blive deaktiveret af skolens admin.
      </p>
    </main>
  );
}
