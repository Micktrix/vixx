import { requireModule } from "@/core/areas";

// Undervisning → Kurser. Tomt indtil kursusmodulet (Prompt B) bygges.
export default async function CoursesPage() {
  await requireModule("kurser");
  return (
    <>
      <header>
        <p className="text-sm text-muted">Undervisning</p>
        <h1 className="text-[30px] font-bold">Kurser</h1>
      </header>
      <p className="text-muted">Her kommer kursusskabeloner og kursusforløb. Modulet er ikke bygget endnu.</p>
    </>
  );
}
