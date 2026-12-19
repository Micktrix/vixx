import { CategoryView } from "@/modules/kurser/ui/categories";

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export default async function CategoryPage({ params, searchParams }: PageProps<"/undervisning/kurser/[kategori]">) {
  const [{ kategori }, sp] = await Promise.all([params, searchParams]);
  return <CategoryView id={kategori} params={{ tab: one(sp.fane), kapitel: one(sp.kapitel), proeve: one(sp.proeve), side: one(sp.side) }} />;
}
