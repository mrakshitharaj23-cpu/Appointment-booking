import { NextRequest } from "next/server";
import { requireSession } from "@/modules/auth/session";
import { availabilityService } from "@/modules/availability/availability.service";
import { handleApiError, okResponse } from "@/shared/utils/api-response";

export async function GET() {
  try {
    const session = await requireSession();
    const availability = await availabilityService.getHostAvailability(session.userId);
    return okResponse({ availability });
  } catch (err) {
    return handleApiError(err, "GET /api/availability");
  }
}

export async function PUT(req: NextRequest) {
  try {
    const session = await requireSession();
    const body = await req.json();
    const availability = await availabilityService.updateHostAvailability(
      session.userId,
      body,
    );
    return okResponse({ availability });
  } catch (err) {
    return handleApiError(err, "PUT /api/availability");
  }
}
