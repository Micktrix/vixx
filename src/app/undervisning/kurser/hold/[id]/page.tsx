import { RunView } from "@/modules/kurser/ui/runs";

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export default async function RunPage({ params, searchParams }: PageProps<"/undervisning/kurser/hold/[id]">) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  return <RunView id={id} tab={one(sp.fane)} studentId={one(sp.elev)} />;
}
