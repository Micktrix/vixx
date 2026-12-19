import { RunView } from "@/modules/kurser/ui/runs";

export default async function RunPage({ params, searchParams }: PageProps<"/undervisning/kurser/forloeb/[id]">) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  return <RunView id={id} tab={typeof sp.fane === "string" ? sp.fane : undefined} studentId={typeof sp.elev === "string" ? sp.elev : undefined} />;
}
