import { notFound } from "next/navigation";
import QRCode from "qrcode";
import { requireModule } from "@/core/areas";
import { siteOrigin } from "@/core/site-url";
import { STAFF_TEORI, STUDENT_KLASSE } from "@/modules/teori/paths";
import { loadClassSession } from "@/modules/teori/staff-data";
import { ClassScreen } from "@/modules/teori/ui/class-screen";

export const metadata = { title: "Klasseprøve på storskærm · Vixx" };

// En klasseprøve på storskærmen: kode og antal under prøven, bagefter gennemgangen. Funktionen tjekker adgangen.
export default async function ClassSessionPage({ params }: PageProps<"/teori/klasse/[session]">) {
  const { membership } = await requireModule("teori");
  const { session: id } = await params;
  const session = await loadClassSession(membership.schoolId, id);
  if (!session || session.status === "closed") notFound();
  const joinUrl = `${await siteOrigin()}${STUDENT_KLASSE}?kode=${session.code}`;
  const qr = session.status === "open" ? await QRCode.toString(joinUrl, { type: "svg", margin: 1 }) : "";
  return <ClassScreen session={session} joinUrl={joinUrl} qrSvg={qr} closeHref={STAFF_TEORI} />;
}
