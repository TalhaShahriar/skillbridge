import { parse } from "csv-parse/sync";
import { NextResponse } from "next/server";
import { z } from "zod";
import { SOURCE_REGISTRY } from "@/lib/format";
import importConfig from "@/../data/seed/import-config.json";
import sampleJobs from "@/../data/seed/sample-jobs.json";
import { requireAdmin } from "@/server/auth";
import { revalidateDashboardCache } from "@/server/cache/dashboard";
import { apiErrorResponse } from "@/server/lib/api-error";
import { AdminServiceError } from "@/server/services/admin";
import {
  detectCsvColumnMapping,
  ImportColumnMappingSchema,
  importJobs,
} from "@/server/services/jobImport";

export const maxDuration = 60;

const MAX_CSV_BYTES = 4 * 1024 * 1024; // 4 MB (Vercel body limit)

const SampleBodySchema = z.object({
  mode: z.literal("sample"),
});

export async function POST(request: Request) {
  try {
    await requireAdmin();
    const contentType = request.headers.get("content-type") ?? "";

    if (contentType.includes("application/json")) {
      const body = await request.json();
      SampleBodySchema.parse(body);

      const rows = sampleJobs as Record<string, unknown>[];

      const summary = await importJobs(rows, { source: "sample" });
      revalidateDashboardCache();
      return NextResponse.json({ summary });
    }

    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      const file = formData.get("file");
      const sourceRaw = formData.get("source");
      const marketRaw = formData.get("market");
      const source =
        typeof sourceRaw === "string" && sourceRaw.trim()
          ? sourceRaw.trim()
          : "kaggle:upload";
      if (!/^[a-z0-9:_-]{1,40}$/i.test(source)) {
        throw new AdminServiceError(
          "Source label must be 1–40 characters (letters, numbers, :, _, -)",
          400
        );
      }
      if (source in SOURCE_REGISTRY) {
        throw new AdminServiceError(
          `Source "${source}" is a reserved built-in dataset key`,
          400
        );
      }
      const market =
        typeof marketRaw === "string" && marketRaw.toUpperCase() === "BD"
          ? "BD"
          : "GLOBAL";

      if (!(file instanceof File)) {
        throw new AdminServiceError("CSV file is required", 400);
      }
      if (file.size > MAX_CSV_BYTES) {
        throw new AdminServiceError(
          "CSV file exceeds 4 MB limit. Use the CLI for larger imports.",
          400
        );
      }

      const csvText = await file.text();
      let rows: Record<string, unknown>[];
      try {
        rows = parse(csvText, {
          columns: true,
          skip_empty_lines: true,
          trim: true,
          relax_quotes: true,
        }) as Record<string, unknown>[];
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Invalid CSV format";
        throw new AdminServiceError(`CSV parse error: ${msg}`, 400);
      }

      const fallbackConfig = ImportColumnMappingSchema.parse(importConfig);
      const config =
        rows.length > 0
          ? detectCsvColumnMapping(rows[0], fallbackConfig)
          : fallbackConfig;

      const summary = await importJobs(rows, {
        source,
        market,
        config,
        limit: 1000,
      });
      revalidateDashboardCache();
      return NextResponse.json({ summary });
    }

    throw new AdminServiceError("Unsupported content type", 400);
  } catch (error) {
    return apiErrorResponse(error);
  }
}
