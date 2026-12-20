// Naturlig stemme (trin E12 f): de tekster, der læses højt. Delt af serveren (lydfilerne) og browseren (Læs højt), så
// en lektionsside deles i de samme dele begge steder.

export const lessonParts = (heading: string, body: string) => [heading, ...body.split(/\n\s*\n/).filter((p) => p.trim())];

// Samme tekst = samme lydfil, uanset mellemrum og linjeskift.
export const speechText = (text: string) => text.replace(/\s+/g, " ").trim();
