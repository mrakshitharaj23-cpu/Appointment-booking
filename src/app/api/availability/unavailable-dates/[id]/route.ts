import { NextRequest } from "next/server";
import { requireSession } from "@/modules/auth/session";
import { availabilityService } from "@/modules/availability/availability.service";
import { handleApiError, okResponse } from "@/shared/utils/api-response";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function DELETE(_req: NextRequest, context: RouteContext) {
  try {
    const session = await requireSession();
    const { id } = await context.params;
    await availabilityService.removeUnavailableDate(session.userId, id);
    return okResponse({ deleted: true });
  } catch (err) {
    return handleApiError(err, "DELETE /api/availability/unavailable-dates/[id]");
  }
}
