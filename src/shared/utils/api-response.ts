import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { ConfigurationError } from "@/config/env";
import { AppError } from "@/shared/errors/app-error";
import { logger } from "@/shared/utils/logger";

export function okResponse<T>(data: T, status = 200) {
  return NextResponse.json({ ok: true, data }, { status });
}

export function handleApiError(error: unknown, context?: string) {
  if (error instanceof AppError) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: error.code,
          message: error.message,
          details: error.details,
        },
      },
      { status: error.statusCode },
    );
  }

  if (error instanceof ZodError) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "VALIDATION_ERROR",
          message: "Request validation failed",
          details: error.flatten().fieldErrors,
        },
      },
      { status: 400 },
    );
  }

  if (error instanceof ConfigurationError) {
    logger.error("Configuration error", { context, error: error.message });
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "CONFIGURATION_ERROR",
          message: error.message,
        },
      },
      { status: 503 },
    );
  }

  const message = error instanceof Error ? error.message : "Internal server error";
  logger.error("Unhandled API error", { context, error: message });

  return NextResponse.json(
    {
      ok: false,
      error: {
        code: "INTERNAL_SERVER_ERROR",
        message: "An unexpected error occurred",
      },
    },
    { status: 500 },
  );
}
