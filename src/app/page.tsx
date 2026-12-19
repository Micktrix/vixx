import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { isStudentHost } from "@/core/hosts";
import { AuthShell } from "@/core/ui/auth-shell";
import { getCurrentUser, homePath } from "@/core/auth/session";
import { LoginForm } from "./login-form";

export default async function LoginPage() {
  const user = await getCurrentUser();
  if (user) redirect(await homePath(user));
  const student = isStudentHost(((await headers()).get("host") ?? "").split(":")[0]);

  return (
    <AuthShell caption="Vixx" title={student ? "Elev" : "Timeregistrering"}>
      <h1 className="text-[22px] font-bold">Log ind</h1>
      <LoginForm />
      <p className="text-[13.5px] text-muted">Første gang? Din kode er dit telefonnummer. Derefter vælger du din egen kode.</p>
      <p className="text-[13.5px] text-muted">Glemt kode? Kontakt kontoret.</p>
    </AuthShell>
  );
}
