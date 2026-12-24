import "server-only";
import { metric } from "@vercel/functions";
import { StorageUnavailableError } from "@/server/http/errors";
import { ValidationError } from "@/server/tenancy/errors";

function uploadOutcome(error: unknown): "invalid" | "unconfigured" | "error" {
  if (error instanceof ValidationError) {
    return "invalid";
  }
  return error instanceof StorageUnavailableError ? "unconfigured" : "error";
}

function record(outcome: string, startedAt: number) {
  metric("account.image_upload", 1, { outcome });
  metric("account.image_upload.duration_ms", performance.now() - startedAt, { outcome });
}

export async function withUploadMetric<T>(file: File | undefined, run: () => Promise<T>): Promise<T> {
  if (!file) {
    return run();
  }
  const startedAt = performance.now();
  try {
    const result = await run();
    record("success", startedAt);
    return result;
  } catch (error) {
    record(uploadOutcome(error), startedAt);
    throw error;
  }
}
