import { TemplateEditor } from "@/modules/kurser/ui/templates";

export default async function TemplatePage({ params }: PageProps<"/undervisning/kurser/skabeloner/[id]">) {
  const { id } = await params;
  return <TemplateEditor id={id} />;
}
