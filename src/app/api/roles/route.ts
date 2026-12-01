import { NextResponse } from "next/server";
import { apiErrorResponse } from "@/server/lib/api-error";
import { listRoles } from "@/server/services/catalog";

export async function GET() {
  try {
    const roles = await listRoles();
    return NextResponse.json({ roles });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
