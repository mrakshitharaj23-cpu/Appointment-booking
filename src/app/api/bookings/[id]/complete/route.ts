import { NextRequest } from "next/server";
import { requireSession } from "@/modules/auth/session";
import { bookingsService } from "@/modules/bookings/bookings.service";
import { handleApiError, okResponse } from "@/shared/utils/api-response";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function POST(_req: NextRequest, context: RouteContext) {
  try {
    const session = await requireSession();
    const { id } = await context.params;
    const booking = await bookingsService.completeBooking(session.userId, id);
    return okResponse({ booking });
  } catch (err) {
    return handleApiError(err, "POST /api/bookings/[id]/complete");
  }
}
