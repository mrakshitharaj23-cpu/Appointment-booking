import { NextRequest } from "next/server";
import { checkRateLimit } from "@/infrastructure/valkey/rate-limit";
import { requireSession } from "@/modules/auth/session";
import { bookingsService } from "@/modules/bookings/bookings.service";
import { RateLimitError } from "@/shared/errors/app-error";
import { handleApiError, okResponse } from "@/shared/utils/api-response";

export async function GET(req: NextRequest) {
  try {
    const session = await requireSession();
    const status = req.nextUrl.searchParams.get("status") ?? undefined;
    const bookings = await bookingsService.listHostBookings(session.userId, status);
    return okResponse({ bookings });
  } catch (err) {
    return handleApiError(err, "GET /api/bookings");
  }
}

export async function POST(req: NextRequest) {
  try {
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
    const rl = await checkRateLimit("public-bookings", ip, 20, 60);
    if (!rl.allowed) {
      throw new RateLimitError("Too many booking attempts. Please wait a minute.");
    }

    const body = (await req.json()) as Record<string, unknown>;
    const headerKey = req.headers.get("idempotency-key")?.trim();
    const booking = await bookingsService.createPublicBooking({
      ...(body as Parameters<typeof bookingsService.createPublicBooking>[0]),
      idempotencyKey:
        (typeof body.idempotencyKey === "string" && body.idempotencyKey.trim()) ||
        headerKey ||
        undefined,
    });

    return okResponse({ booking }, 201);
  } catch (err) {
    return handleApiError(err, "POST /api/bookings");
  }
}
