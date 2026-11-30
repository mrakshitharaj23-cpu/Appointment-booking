import { redirect } from "next/navigation";
import { DashboardShell } from "@/components/dashboard-shell";
import { getSessionFromCookies } from "@/modules/auth/session";
import { usersService } from "@/modules/users/users.service";

export const dynamic = "force-dynamic";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getSessionFromCookies();
  if (!session) {
    redirect("/login");
  }

  let profile;
  try {
    profile = await usersService.getHostProfile(session.userId);
  } catch {
    redirect("/login");
  }

  return (
    <DashboardShell
      user={{
        fullName: profile.fullName,
        username: profile.username,
        email: profile.email,
      }}
    >
      {children}
    </DashboardShell>
  );
}
