import { Suspense } from "react";
import Link from "next/link";
import { ArrowRight, BarChart3, Briefcase, Target } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { getCachedDashboardData } from "@/server/cache/dashboard";

const CORE_VIEWS = [
  {
    icon: BarChart3,
    title: "Market Demand",
    description:
      "See which skills appear most often across imported tech and data postings, filtered by role.",
    href: "/dashboard",
    cta: "Open Dashboard",
  },
  {
    icon: Target,
    title: "Role Skill Gap",
    description:
      "Compare your skills against Core, Important, and Nice-to-have requirements for your target role.",
    href: "/skill-gap",
    cta: "Check Skill Gap",
  },
  {
    icon: Briefcase,
    title: "Job Matching",
    description:
      "Browse postings ranked by weighted skill overlap, or pre-fill your profile from a PDF/DOCX CV.",
    href: "/jobs",
    cta: "Browse Jobs",
  },
];

const TRACKED_ROLES = [
  "Frontend Developer",
  "Backend Developer",
  "Full-stack Developer",
  "Mobile Developer",
  "DevOps Engineer",
  "QA Engineer",
  "Data Analyst",
  "Data Scientist",
  "ML Engineer",
];

async function LandingStats() {
  const { totals } = await getCachedDashboardData(undefined, "ALL");
  return (
    <div className="grid max-w-md grid-cols-3 gap-4 border-t pt-5">
      <div>
        <p className="text-2xl font-semibold tracking-tight">
          {totals.skillsTracked}
        </p>
        <p className="text-xs text-muted-foreground">Curated skills</p>
      </div>
      <div>
        <p className="text-2xl font-semibold tracking-tight">{totals.roles}</p>
        <p className="text-xs text-muted-foreground">Career tracks</p>
      </div>
      <div>
        <p className="text-2xl font-semibold tracking-tight">
          {totals.jobs.toLocaleString()}
        </p>
        <p className="text-xs text-muted-foreground">Indexed postings</p>
      </div>
    </div>
  );
}

export default function Home() {
  return (
    <div className="mx-auto max-w-6xl space-y-16 px-4 py-12 sm:px-6 sm:py-16">
      <section className="grid items-center gap-10 lg:grid-cols-[1.15fr_0.85fr]">
        <div className="space-y-6">
          <p className="text-xs font-medium uppercase tracking-widest text-muted-foreground">
            Tech &amp; Data Career Readiness
          </p>
          <h1 className="text-4xl font-semibold tracking-tight text-foreground sm:text-5xl">
            See which skills employers ask for—and where you stand.
          </h1>
          <p className="max-w-xl text-base leading-relaxed text-muted-foreground">
            SkillBridge maps tech and data job postings to 185+ curated skills,
            scores your readiness for a target role, and ranks jobs by weighted
            skill overlap.
          </p>

          <div className="flex flex-wrap items-center gap-3">
            <Link href="/login" className={buttonVariants({ size: "lg" })}>
              Sign in with Google
              <ArrowRight className="size-4" />
            </Link>
            <Link
              href="/dashboard"
              className={buttonVariants({ variant: "outline", size: "lg" })}
            >
              Explore Dashboard
            </Link>
            <Link
              href="/jobs"
              className={buttonVariants({ variant: "ghost", size: "lg" })}
            >
              Browse Jobs
            </Link>
          </div>

          <Suspense
            fallback={
              <div className="grid max-w-md grid-cols-3 gap-4 border-t pt-5">
                <div>
                  <p className="text-2xl font-semibold tracking-tight">—</p>
                  <p className="text-xs text-muted-foreground">Curated skills</p>
                </div>
                <div>
                  <p className="text-2xl font-semibold tracking-tight">—</p>
                  <p className="text-xs text-muted-foreground">Career tracks</p>
                </div>
                <div>
                  <p className="text-2xl font-semibold tracking-tight">—</p>
                  <p className="text-xs text-muted-foreground">Indexed postings</p>
                </div>
              </div>
            }
          >
            <LandingStats />
          </Suspense>
        </div>

        <div className="space-y-3 rounded-xl border bg-muted/20 p-4 sm:p-5">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span className="font-medium uppercase tracking-wider">
              Sample Skill Gap View
            </span>
            <span>Example</span>
          </div>

          <Card>
            <CardHeader className="pb-3">
              <div className="flex items-baseline justify-between gap-2">
                <div>
                  <CardDescription className="text-xs">
                    Target Role
                  </CardDescription>
                  <CardTitle className="text-lg">Backend Developer</CardTitle>
                </div>
                <span className="text-2xl font-bold tracking-tight">68%</span>
              </div>
              <Progress value={68} className="mt-2" />
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              <div className="space-y-1.5">
                <p className="font-medium text-muted-foreground">You have</p>
                <div className="flex flex-wrap gap-1.5">
                  {["Node.js", "TypeScript", "PostgreSQL", "REST APIs"].map(
                    (skill) => (
                      <Badge
                        key={skill}
                        variant="outline"
                        className="border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                      >
                        {skill}
                      </Badge>
                    )
                  )}
                </div>
              </div>
              <div className="space-y-1.5">
                <p className="font-medium text-muted-foreground">Missing</p>
                <div className="flex flex-wrap gap-1.5">
                  <Badge variant="secondary">Docker · Core</Badge>
                  <Badge variant="secondary">Redis · Important</Badge>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-2 py-3">
              <div>
                <CardTitle className="text-sm">Backend Engineer</CardTitle>
                <CardDescription className="text-xs">
                  Remote · Entry-level
                </CardDescription>
              </div>
              <Badge>84% match</Badge>
            </CardHeader>
          </Card>
        </div>
      </section>

      <section className="grid gap-4 md:grid-cols-3">
        {CORE_VIEWS.map((item) => {
          const Icon = item.icon;
          return (
            <Card
              key={item.title}
              className="flex flex-col justify-between transition-colors hover:border-foreground/25"
            >
              <CardHeader>
                <div className="mb-2 flex size-8 items-center justify-center rounded-md border bg-muted/40 text-foreground">
                  <Icon className="size-4" />
                </div>
                <CardTitle className="text-base">{item.title}</CardTitle>
                <CardDescription className="text-sm leading-relaxed">
                  {item.description}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Link
                  href={item.href}
                  className={buttonVariants({ variant: "outline", size: "sm" })}
                >
                  {item.cta}
                </Link>
              </CardContent>
            </Card>
          );
        })}
      </section>

      <section className="rounded-xl border bg-muted/20 p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold">Tracked Career Roles</h2>
            <p className="text-xs text-muted-foreground">
              Weighted skill profiles with transparent, rule-based scoring. Also
              supports privacy-first CV auto-fill and an English assistant.
            </p>
          </div>
          <div className="flex gap-2">
            <Link
              href="/profile"
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              Profile &amp; CV
            </Link>
            <Link
              href="/assistant"
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              Assistant
            </Link>
          </div>
        </div>
        <div className="mt-4 flex flex-wrap gap-1.5">
          {TRACKED_ROLES.map((role) => (
            <Badge key={role} variant="secondary">
              {role}
            </Badge>
          ))}
        </div>
      </section>
    </div>
  );
}
