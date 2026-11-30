import { Suspense } from "react";
import { redirect } from "next/navigation";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { GoogleSignInButton } from "@/components/auth/google-sign-in-button";
import { safeNextPath } from "@/lib/navigation";
import { getCurrentUser } from "@/server/auth";

async function LoginContent({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[] }>;
}) {
  const user = await getCurrentUser();
  if (user) {
    const raw = await searchParams;
    const nextParam = Array.isArray(raw.next) ? raw.next[0] : raw.next;
    redirect(safeNextPath(nextParam) ?? "/profile");
  }

  return <GoogleSignInButton />;
}

export default function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[] }>;
}) {
  return (
    <section className="mx-auto flex max-w-md flex-col justify-center px-4 py-20 sm:px-6">
      <Card>
        <CardHeader className="text-center">
          <CardTitle className="text-2xl">Sign in to SkillBridge</CardTitle>
          <CardDescription>
            Use your Google account to save your skill profile, track readiness,
            and get job recommendations.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Suspense fallback={<Skeleton className="h-9 w-full" />}>
            <LoginContent searchParams={searchParams} />
          </Suspense>
        </CardContent>
      </Card>
    </section>
  );
}
