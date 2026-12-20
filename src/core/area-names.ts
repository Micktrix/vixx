// Navne på arbejdsområder og moduler. Uden serverkode, så menuen i browseren kan bruge dem (se areas.ts).
export type Area = "drift" | "undervisning";
// "teori" er et tilvalg, som kun platformejeren slår til (school_addons); de andre slår skolens admin til og fra.
export type ModuleName = "vidensbank" | "quiz" | "kurser" | "teori";

export const AREA_LABEL: Record<Area, string> = { drift: "Drift", undervisning: "Undervisning" };
export const AREA_HOME: Record<Area, string> = { drift: "/kontor", undervisning: "/undervisning" };
export const MODULE_LABEL: Record<ModuleName, string> = { vidensbank: "Materialer", quiz: "Quiz", kurser: "Kurser", teori: "Teori" };
// Modulerne, skolens admin selv slår til og fra.
export const MODULES: ModuleName[] = ["vidensbank", "quiz", "kurser"];
export const AREAS: Area[] = ["drift", "undervisning"];
// Roller, hvis adgang til områderne admin kan styre (admin har altid begge).
export const AREA_ROLES = ["office", "instructor"] as const;
