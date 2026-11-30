import { revalidateTag, unstable_cache } from "next/cache";
import {
  type DashboardMarket,
  getDashboardData,
} from "@/server/services/dashboard";

export const getCachedDashboardData = unstable_cache(
  async (roleId?: string, market: DashboardMarket = "ALL") =>
    getDashboardData(roleId, market),
  ["dashboard-data"],
  {
    revalidate: 3600,
    tags: ["dashboard"],
  }
);

export function revalidateDashboardCache() {
  revalidateTag("dashboard", { expire: 0 });
}
