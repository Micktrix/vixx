# Vixx

Planlægning og timeregistrering for køreskoler. Læs [CLAUDE.md](CLAUDE.md) og [docs/BYGGEPLAN.md](docs/BYGGEPLAN.md) først.

Drift: [docs/DRIFT.md](docs/DRIFT.md). Pilot: [docs/PILOT.md](docs/PILOT.md).

## Moduler

Én database, ét login og én kodebase, men koden er delt i moduler med klare grænser (19. dec. 2026).

**Indgange**

| Indgang | Hvem | Indhold |
|---|---|---|
| `app.vixx.dk` → Drift (`/kontor`) | admin, kontor, lærere | kalender, planlægning, registrering, godkendelser, fravær, lokaler/køretøjer, løn og Dataløn, beskeder, storskærm, elever/hold og forløb |
| `app.vixx.dk` → Undervisning (`/undervisning`) | admin, kontor, lærere | materialer (vidensbank), quiz, kurser |
| `app.vixx.dk` → lærer-appen (`/laerer`) | lærere | telefonen: skema, registrering, scanning m.m. (Materialer og Quiz under "Mere") |
| `elev.vixx.dk` (`/elev`) | elever | elevens app; "Mine kurser" (`/elev/kurser`) er tom indtil kursusmodulet |

Elevens indgang genkendes på `elev.` foran domænet (`elev.vixx.dk`, `elev.test.vixx.dk`, `elev.localhost`) i `src/proxy.ts`
og `src/core/hosts.ts`: der findes kun elevens sider, alt andet sendes til personalets indgang. Når miljøvariablen
`STUDENT_HOST` (fx `elev.vixx.dk`) er sat, sendes `/elev` på personalets indgang den anden vej. Uden den virker alt som før.

**Mapper**

```
src/
  core/              fælles kerne: auth og roller, skoler, supabase, ændringslog, datoer, telefon, beløb,
                     arbejdsområder og moduler (areas.ts), menuen (navigation.ts), indgange (hosts.ts), ui/ (fælles komponenter)
  modules/
    drift/           planlægning, tid, løn, elever og forløb (modulplan/, lektionsplan, EU), ui/
    vidensbank/      materialer, ui/
    quiz/            quiz og live-quiz, ui/
    kurser/          tomt (Prompt B)
  app/               sider (Next.js App Router): kontor/ (Drift), undervisning/, laerer/, elev/, api/ …
```

**Regler**

- `core` kender ingen moduler. Et modul bruger kun `core` og sig selv: ingen imports mellem drift og
  undervisningsmodulerne eller mellem to moduler. Sider i `src/app` må samle flere moduler. ESLint håndhæver det
  (`no-restricted-imports` i `eslint.config.mjs`).
- Arbejdsområder: vælgeren øverst i menuen skifter mellem Drift og Undervisning, hver med sin egen accentfarve
  (`.area-drift`/`.area-undervisning` i `globals.css`). Det sidst brugte område huskes pr. bruger (`member_preferences`), og man lander der efter login.
- Moduler slås til/fra pr. skole i `school_modules` (ingen række = slået til). Et slået-fra modul forsvinder fra
  menuerne, og dets sider giver 404 (`requireModule` i `src/core/areas.ts`).
- Adgang pr. område pr. rolle i `area_access` (ingen række = adgang). Admin har altid begge områder; elever har
  aldrig adgang til områderne. Databasen har samme regler (`public.area_allowed`, `public.module_enabled`).
- Admin styrer begge dele under Indstillinger → Moduler og adgang (`/kontor/moduler`).
- Migrationen kan rulles tilbage med `supabase/rollback/20261219100000_modules_and_areas.down.sql` (fjerner kun de nye tabeller).

## Kom i gang lokalt

Kræver Node 20+ og Docker Desktop (til lokal Supabase).

```bash
npm install
cp .env.example .env.local
npm run db:start   # starter Supabase lokalt og viser URL og nøgler
npm run dev        # http://localhost:3000
```

Supabase Studio (databasen i browseren): http://127.0.0.1:54323

## Scripts

| Script | Gør |
|---|---|
| `npm run dev` | Udviklingsserver |
| `npm run check` | ESLint + typecheck |
| `npm run build` | Produktionsbuild |
| `npm run db:start` / `db:stop` | Start/stop lokal Supabase |
| `npm run db:reset` | Kør alle migrationer forfra og indlæs `supabase/seed.sql` |
| `npm run db:new <navn>` | Ny migration i `supabase/migrations/` |
| `npm run db:test` | RLS- og regeltests (pgTAP) i `supabase/tests/` |
| `npm test` | Unit-tests (Vitest) |
| `npm run test:e2e` | Browsertests (Playwright). Kræver lokal Supabase med seed og læser `.env.local` til opsætning. Første gang: `npx playwright install chromium` |

## Login

- Brugernavn er telefonnummeret. Internt logger vi ind med en afledt adresse (`4520456789@login.vixx.dk`), fordi Supabase kræver en SMS-udbyder til rigtig telefon-login. Alt om login-metoden ligger i `src/core/auth/login-identity.ts`, så SMS-engangskode kan sættes ind senere uden at ændre brugere.
- Første kode er personens telefonnummer (`firstPassword` i `src/core/auth/login-identity.ts`). Ved første login skal man vælge sin egen (mindst 8 tegn, ikke telefonnummeret).
- En person kan have flere roller på samme skole: Admin, Kontor og Lærer vælges som afkrydsning. Admin + Kontor er det samme som Admin. Med både kontor og lærer skifter man mellem delene med en knap.
- Kontoret håndterer lærere; kun admin giver adgang til kontoret og ændrer roller.
- Deaktiveret, eller gæst efter "aktiv til": kan ikke logge ind eller planlægges. Historik og løn bevares.
- "Log ud af alle enheder" sletter brugerens sessioner, og appen tjekker ved hver side, at sessionen stadig findes.
- `SUPABASE_SECRET_KEY` bruges kun på serveren (`src/core/supabase/admin.ts`).

## Testdata

`supabase/seed.sql` opretter Testkøreskolen med opdigtede personer. Alle testbrugere har koden `Test1234!`.

| Telefon | Navn | Rolle |
|---|---|---|
| +45 20 00 00 01 | Anne Admin | admin og lærer |
| +45 20 00 00 02 | Ole Kontor | kontor |
| +45 20 00 00 11–19 | Lars Jensen m.fl. | lærere (18 = "Efter aftale", 19 = gæst) |

## Database

- Beløb gemmes i øre (heltal). Dato og tid er dansk lokaltid.
- Én person (telefonnummer) kan høre til flere skoler via `school_members`.
- Lektionsplan: `schools.lesson_starts` er dagens faste starttider. Databasen udfylder `span_minutes` (samlet længde inkl. pauser, `private.lesson_span`) på lektioner og registreringer, og overlap/bookinger bruger den. Samme regel i `planSpan` i `src/modules/drift/schedule.ts`. Appens brugere kan kun starte på planens tider.
- Hver lektion husker sin lektionslængde og samlede længde, så ændringer på skolen ikke flytter gamle lektioner.
- Ydelser, lærere, lokaler og køretøjer har ingen kategorier eller typer. Kørekortkategorierne (`license_categories`) står kun som opslagstabel til elevdelen.
- Lærerrollen er `instructors.active`; rækken slettes aldrig, så historik bevares.
- Satser: `public.unit_price_ore(registrering)` giver låst sats → lærerens egen sats → ydelsens sats på lektionens dato (`service_price_on`; tabellen hedder `service_prices`). Løndelen til Dataløn er `services.payroll_code`. Samme regel i `src/modules/drift/prices.ts` til visning.
- Planlægning: databasen afviser overlap for en lærer (lektion/lektion, lektion/fravær, fravær/fravær, lektion i godkendt ferie) med en lås pr. lærer (`private.instructor_conflict`). Alle aktive lærere kan alle ydelser i brug (`private.check_service`). Ferie kan ikke godkendes med lektioner i perioden. Samme regler i `src/modules/drift/schedule.ts` til visning.
- Registreringer: en planlagt lektion kan kun registreres én gang; registreringer (ikke afviste) kan ikke overlappe; intet kan oprettes, rettes eller slettes i en låst lønperiode (gælder appens brugere).
- Godkendelse: databasen låser prisen (lærerens egen → ydelsens pris på datoen) og gemmer hvem/hvornår; klienten kan ikke sende en pris. En afvisning kræver kommentar. Kontorets rettelser markeres, og læreren får besked i appen.
- Lønperioder: kontor og admin kan låse; kun admin kan låse op (logges). Lønberegning og Dataløn-CSV i `src/modules/drift/payroll.ts` (kolonner i `DATALON_COLUMNS`, tilpasses skolens importfil). Gæster er ikke med i eksporten.
- Ændringslog: `public.search_audit` søger i ændringer, i hvem der ændrede og på lærerens navn; `src/core/audit.ts` oversætter til dansk.
- Lokaler og køretøjer: kun navn og "i brug". Alle kan bookes til alle lektioner. Ubrugte kan slettes; brugte kun slås fra.
- Booking: et lokale/køretøj kan ikke dobbeltbookes (lås pr. ressource). En lektions booking følger lektionen (`private.follow_lesson_bookings`) og kan kun ændres af kontoret. Lærere booker kun til sig selv, fra i dag og frem.
- En brugt ydelse kan skifte navn og løndel og slås fra, men ikke slettes. En ydelse har altid mindst én sats.
- RLS er slået til på alle tabeller. Hjælpefunktioner ligger i skemaet `private`.
- Alle ændringer logges automatisk i `audit_log` uden følsomme værdier.

## Sider

- `/` – login
- `/kontor` – kalender (dag/uge/måned, `?vis=&dato=&laerer=`)
- `/kontor/planlaeg`, `/kontor/fravaer`, `/kontor/find`, `/kontor/ferie` – planlæg/ret lektion, fravær, find ledig underviser, godkend ferie
- `/kontor/godkendelser` – godkend, godkend alle der matcher, afvis, ret (`/ret?id=`)
- `/kontor/loen` – lønoverblik pr. periode, lås/lås op; `/kontor/loen/eksport?periode=` henter Dataløn-CSV
- `/kontor/beskeder` – beskeder til alle/én lærer med læst-status; `/kontor/log` – ændringslog med søgning
- `/kontor/lokaler`, `/kontor/koeretoejer`, `/kontor/booking` – kalendere og booking; `/laerer/book` – lærerens booking
- `/storskaerm` – dagens overblik til en skærm på kontoret (opdaterer sig selv hvert minut, ingen elevnavne)
- Påmindelser: tal i kontorets menu (godkendelser, ferie), "Send påmindelse" under Godkendelser, og i lærer-appen "Du mangler at registrere" og afviste lektioner
- `/kontor/undervisere` – undervisere og brugere; `/ny` opretter, `/<bruger-id>` er personens side
- `/kontor/ydelser` – ydelser med sats og løndel (kun admin retter)
- `/kontor/indstillinger` – skolen, lokaler og køretøjer
- `/kontor/moduler` – moduler og adgang til områderne (kun admin)
- `/undervisning/materialer`, `/undervisning/quiz`, `/undervisning/kurser` – Undervisning (de gamle adresser `/kontor/materialer` og `/kontor/quiz` sender videre)
- `/laerer` – lærerens kalender for lønperioden med dagspanel ("Udført", tilføj, planlæg egen lektion)
- `/laerer/registrer`, `/laerer/planlaeg`, `/laerer/kan-arbejde`, `/laerer/ferie`, `/laerer/overblik`, `/laerer/beskeder`, `/laerer/oplysninger`
- Appen kan lægges på hjemmeskærmen (PWA): `src/app/manifest.ts`, ikoner i `src/app/app-icon/`
