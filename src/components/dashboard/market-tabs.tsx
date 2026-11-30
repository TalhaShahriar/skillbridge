"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Globe, MapPin, Scale, Layers } from "lucide-react";
import { Button } from "@/components/ui/button";

export type DashboardTab = "ALL" | "BD" | "GLOBAL" | "COMPARE";

export function MarketTabs({
  activeTab,
  totalCount,
  bdCount,
  globalCount,
}: {
  activeTab: DashboardTab;
  totalCount: number;
  bdCount: number;
  globalCount: number;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();

  function selectTab(tab: DashboardTab) {
    const next = new URLSearchParams(searchParams.toString());
    if (tab === "ALL") {
      next.delete("market");
      next.delete("view");
    } else if (tab === "COMPARE") {
      next.delete("market");
      next.set("view", "compare");
    } else {
      next.delete("view");
      next.set("market", tab);
    }
    const qs = next.toString();
    router.replace(qs ? `/dashboard?${qs}` : "/dashboard");
  }

  const tabs: {
    id: DashboardTab;
    label: string;
    count?: number;
    icon: React.ReactNode;
  }[] = [
    {
      id: "ALL",
      label: "All Markets",
      count: totalCount,
      icon: <Layers className="size-3.5" />,
    },
    {
      id: "BD",
      label: "Bangladesh (BD)",
      count: bdCount,
      icon: <MapPin className="size-3.5" />,
    },
    {
      id: "GLOBAL",
      label: "Global",
      count: globalCount,
      icon: <Globe className="size-3.5" />,
    },
    {
      id: "COMPARE",
      label: "Compare BD vs Global",
      icon: <Scale className="size-3.5" />,
    },
  ];

  return (
    <div
      role="tablist"
      aria-label="Dataset market section"
      className="flex flex-wrap gap-2"
    >
      {tabs.map((tab) => {
        const isActive = activeTab === tab.id;
        return (
          <Button
            key={tab.id}
            role="tab"
            aria-selected={isActive}
            type="button"
            variant={isActive ? "default" : "outline"}
            size="sm"
            onClick={() => selectTab(tab.id)}
            className="gap-1.5"
          >
            {tab.icon}
            <span>{tab.label}</span>
            {tab.count !== undefined && (
              <span
                className={`ml-0.5 rounded-full px-1.5 py-0.5 text-[11px] leading-none ${
                  isActive
                    ? "bg-primary-foreground/20 text-primary-foreground"
                    : "bg-muted text-muted-foreground"
                }`}
              >
                {tab.count}
              </span>
            )}
          </Button>
        );
      })}
    </div>
  );
}
