import { NextRequest } from "next/server";
import { requireSession } from "@/modules/auth/session";
import { availabilityService } from "@/modules/availability/availability.service";
import { handleApiError, okResponse } from "@/shared/utils/api-response";

export async function POST(req: NextRequest) {
  try {
    const session = await requireSession();
    const body = await req.json();
    const unavailableDate = await availabilityService.addUnavailableDate(
      session.userId,
      body,
    );
    return okResponse({ unavailableDate }, 201);
  } catch (err) {
    return handleApiError(err, "POST /api/availability/unavailable-dates");
  }
}
