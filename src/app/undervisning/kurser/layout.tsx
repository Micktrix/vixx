import { requireModule } from "@/core/areas";

// Undervisning → Kurser: fliser med kategorierne; hver kategori har sine hold og sit indhold.
export default async function CoursesLayout({ children }: LayoutProps<"/undervisning/kurser">) {
  await requireModule("kurser");
  return <>{children}</>;
}
