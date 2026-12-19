import { requireModule } from "@/core/areas";
import { CourseTabs } from "@/modules/kurser/ui/course-tabs";
import { PageHeader } from "@/modules/kurser/ui/parts";

// Undervisning → Kurser (Prompt B): forløb, kursister, skabeloner og kapitler.
export default async function CoursesLayout({ children }: LayoutProps<"/undervisning/kurser">) {
  await requireModule("kurser");
  return (
    <>
      <PageHeader title="Kurser" sub="Undervisning" />
      <CourseTabs />
      {children}
    </>
  );
}
