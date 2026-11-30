import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { getAuthResolution, getNavLinksForRole } from "@/server/auth";
import { NavLinks } from "@/components/layout/nav-links";
import { BlockedSignOutButton, UserMenu } from "@/components/layout/user-menu";

export async function Navbar() {
  const auth = await getAuthResolution();
  const user = auth.status === "authenticated" ? auth.user : null;
  const links = getNavLinksForRole(user?.role ?? null);

  return (
    <header className="border-b bg-background">
      <div className="mx-auto flex min-h-14 max-w-6xl items-center justify-between gap-3 px-4 py-2 sm:px-6">
        <div className="flex items-center gap-x-6">
          <Link
            href="/"
            className="text-lg font-semibold tracking-tight text-foreground"
          >
            SkillBridge
          </Link>
          <NavLinks links={links} />
        </div>

        <div className="flex items-center">
          {auth.status === "authenticated" ? (
            <UserMenu
              name={auth.user.name}
              email={auth.user.email}
              avatarUrl={auth.user.avatarUrl}
            />
          ) : auth.status === "blocked" ? (
            <BlockedSignOutButton />
          ) : (
            <Link
              href="/login"
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              Sign in
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
