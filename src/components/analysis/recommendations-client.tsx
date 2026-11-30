import Link from "next/link";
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
import { formatMarketLabel } from "@/lib/format";

interface SkillChip {
  id: string;
  name: string;
  category: string;
}

export interface RecommendedJobCard {
  id: string;
  title: string;
  company: string | null;
  location: string | null;
  workMode: string;
  level: string;
  market: "BD" | "GLOBAL";
  source: string;
  role: { id: string; name: string; slug: string } | null;
  matchPct: number;
  matching: SkillChip[];
  missing: SkillChip[];
}

export function RecommendationsClient({
  hasSkills,
  targetRole,
  jobs,
  selectedMarket = "ALL",
}: {
  hasSkills: boolean;
  targetRole: { id: string; name: string; slug: string } | null;
  jobs: RecommendedJobCard[];
  selectedMarket?: "ALL" | "BD" | "GLOBAL";
}) {
  if (!hasSkills) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Add skills to get recommendations</CardTitle>
          <CardDescription>
            We match jobs based on the skills in your profile. Add at least one
            skill to see your top matches.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Link href="/profile" className={buttonVariants()}>
            Go to Profile &amp; Skills
          </Link>
        </CardContent>
      </Card>
    );
  }

  const marketTabs = (
    <div className="flex flex-wrap gap-2">
      {(
        [
          { id: "ALL", label: "All Markets", href: "/recommendations" },
          {
            id: "BD",
            label: "Bangladesh (BD)",
            href: "/recommendations?market=BD",
          },
          {
            id: "GLOBAL",
            label: "Global",
            href: "/recommendations?market=GLOBAL",
          },
        ] as const
      ).map((tab) => (
        <Link
          key={tab.id}
          href={tab.href}
          className={buttonVariants({
            variant: selectedMarket === tab.id ? "default" : "outline",
            size: "sm",
          })}
        >
          {tab.label}
        </Link>
      ))}
    </div>
  );

  if (jobs.length === 0) {
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground">
            0 recommendations
            {targetRole ? ` for ${targetRole.name}` : " across all roles"}.
          </p>
          {marketTabs}
        </div>
        <Card>
          <CardHeader>
            <CardTitle>No matching jobs found yet</CardTitle>
            <CardDescription>
              {targetRole
                ? `No imported jobs found for ${targetRole.name} in this market yet.`
                : "No jobs with matched skills have been imported in this market yet."}
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            {selectedMarket !== "ALL" && (
              <Link
                href="/recommendations"
                className={buttonVariants({ variant: "default" })}
              >
                Show All Markets
              </Link>
            )}
            <Link
              href="/jobs"
              className={buttonVariants({ variant: "outline" })}
            >
              Browse All Jobs
            </Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {!targetRole && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-muted/40 px-4 py-2.5 text-sm">
          <span className="text-muted-foreground">
            Set a target role for weighted matches tailored to your career goal.
          </span>
          <Link
            href="/skill-gap"
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            Choose Target Role
          </Link>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          Showing top {jobs.length} recommendations
          {targetRole ? ` for ${targetRole.name}` : " across all roles"}.
        </p>
        {marketTabs}
      </div>

      <div className="space-y-4">
        {jobs.map((job) => (
          <Card key={job.id}>
            <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    href={`/jobs/${job.id}`}
                    className="text-lg font-semibold hover:underline"
                  >
                    {job.title}
                  </Link>
                  <Badge variant={job.market === "BD" ? "default" : "outline"}>
                    {formatMarketLabel(job.market)}
                  </Badge>
                  {job.source === "sample" && (
                    <Badge variant="outline">Sample</Badge>
                  )}
                </div>
                <CardDescription>
                  {[job.company, job.location, job.workMode]
                    .filter(Boolean)
                    .join(" · ")}
                </CardDescription>
              </div>

              <div className="flex flex-col items-start gap-1.5 sm:items-end">
                <Badge variant="default" className="text-sm">
                  {job.matchPct}% match
                </Badge>
                <div className="w-28">
                  <Progress value={job.matchPct} />
                </div>
              </div>
            </CardHeader>

            <CardContent className="space-y-3">
              {job.matching.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="mr-1 text-xs font-medium text-muted-foreground">
                    Matching:
                  </span>
                  {job.matching.map((skill) => (
                    <Badge
                      key={skill.id}
                      variant="outline"
                      className="border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                    >
                      {skill.name}
                    </Badge>
                  ))}
                </div>
              )}

              {job.missing.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="mr-1 text-xs font-medium text-muted-foreground">
                    Missing:
                  </span>
                  {job.missing.map((skill) => (
                    <Badge
                      key={skill.id}
                      variant="secondary"
                      className="text-muted-foreground"
                    >
                      {skill.name}
                    </Badge>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
