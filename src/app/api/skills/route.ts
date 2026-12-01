import { NextResponse, type NextRequest } from "next/server";
import { apiErrorResponse } from "@/server/lib/api-error";
import { SearchQueryParamSchema } from "@/server/schemas";
import { searchSkills } from "@/server/services/catalog";

export async function GET(request: NextRequest) {
  try {
    const { q } = SearchQueryParamSchema.parse({
      q: request.nextUrl.searchParams.get("q") ?? undefined,
    });

    const skills = await searchSkills(q);
    return NextResponse.json({ skills });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
