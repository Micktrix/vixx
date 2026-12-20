import { requireArea } from "@/core/areas";
import { AppSidebar } from "@/core/ui/app-sidebar";

// Arbejdsområdet Undervisning (computer): vidensbank, quiz og kurser. Egen menu og egen accentfarve.
export default async function TeachingLayout({ children }: LayoutProps<"/undervisning">) {
  const { user, membership, access } = await requireArea("undervisning");

  return (
    <div className="area-undervisning flex flex-1 flex-col min-[860px]:flex-row">
      <AppSidebar
        area="undervisning"
        areas={access.areas}
        modules={access.modules}
        schoolName={membership.schoolName}
        schoolLogo={membership.schoolLogo}
        userName={user.fullName}
        canSwitchSchool={user.memberships.length > 1}
        teaches={membership.teaches}
        isAdmin={membership.role === "admin"}
        badges={{}}
        isPlatformOwner={user.isPlatformOwner}
        isTheoryEditor={user.isTheoryEditor}
      />
      <main className="flex w-full max-w-[1240px] min-w-0 flex-col gap-[18px] px-[clamp(16px,4vw,44px)] pt-8 pb-12">
        {children}
      </main>
    </div>
  );
}
