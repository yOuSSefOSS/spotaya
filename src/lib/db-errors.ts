/** Extracts a Postgres SQLSTATE code (e.g. "23505") from Drizzle/postgres.js/PGlite errors. */
export function getPgErrorCode(err: unknown): string | null {
  if (!err || typeof err !== "object") return null;
  const obj = err as { code?: unknown; cause?: unknown };
  if (typeof obj.code === "string") return obj.code;
  if (obj.cause && typeof obj.cause === "object") {
    const cause = obj.cause as { code?: unknown };
    if (typeof cause.code === "string") return cause.code;
  }
  return null;
}

/** Extracts constraint name when available from Postgres errors. */
export function getPgConstraintName(err: unknown): string | null {
  if (!err || typeof err !== "object") return null;
  const obj = err as { constraint?: unknown; constraint_name?: unknown; cause?: unknown };
  if (typeof obj.constraint === "string") return obj.constraint;
  if (typeof obj.constraint_name === "string") return obj.constraint_name;
  if (obj.cause && typeof obj.cause === "object") {
    const cause = obj.cause as { constraint?: unknown; constraint_name?: unknown };
    if (typeof cause.constraint === "string") return cause.constraint;
    if (typeof cause.constraint_name === "string") return cause.constraint_name;
  }
  return null;
}

/**
 * Sanitizes database/server errors so raw SQL details, column names, or stack traces
 * are never leaked in HTTP API responses.
 */
export function sanitizeDbError(
  err: unknown,
  opts?: {
    uniqueMessage?: string;
    fallbackMessage?: string;
  },
): { status: number; message: string } {
  const code = getPgErrorCode(err);

  if (code === "23505") {
    return {
      status: 409,
      message: opts?.uniqueMessage ?? "A record with this unique value already exists.",
    };
  }
  if (code === "23503") {
    return {
      status: 409,
      message: "This record is referenced elsewhere and cannot be modified or deleted.",
    };
  }
  if (code === "23514") {
    return {
      status: 400,
      message: "Value violates data constraints (e.g. negative stock or count).",
    };
  }
  if (code === "22P02") {
    return {
      status: 400,
      message: "Invalid input format.",
    };
  }

  console.error("[spotaya] Database write error:", err);
  return {
    status: 500,
    message: opts?.fallbackMessage ?? "An unexpected error occurred. Please try again.",
  };
}
