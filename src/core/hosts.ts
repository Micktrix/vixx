// Indgangene (19. dec. 2026): app.vixx.dk er personalets app (Drift og Undervisning), elev.vixx.dk er elevernes.
// Samme kodebase, database og login; proxyen (src/proxy.ts) sender hver side til den rigtige indgang.
// Elevens indgang genkendes på "elev." foran: elev.vixx.dk (drift), elev.test.vixx.dk (test), elev.localhost.

export const isStudentHost = (host: string) => host.startsWith("elev.");

// Personalets indgang, der hører til en elev-indgang: elev.vixx.dk → app.vixx.dk, elev.test.vixx.dk → test.vixx.dk.
export function staffHostFor(studentHost: string) {
  const rest = studentHost.slice("elev.".length);
  return rest === "vixx.dk" ? "app.vixx.dk" : rest;
}

// Sider, eleven kan bruge på elevens indgang. Alt andet hører til personalets indgang.
const STUDENT_PATHS = ["/elev", "/ny-kode", "/vaelg-skole", "/ingen-skole", "/q", "/kalender", "/api", "/app-icon", "/manifest.webmanifest"];
export const isStudentPath = (path: string) => path === "/" || STUDENT_PATHS.some((p) => path === p || path.startsWith(`${p}/`));

// Elevens sider på personalets indgang flyttes kun, når elevens indgang er sat op (miljøvariablen STUDENT_HOST).
export const isStudentOnlyPath = (path: string) => path === "/elev" || path.startsWith("/elev/");
