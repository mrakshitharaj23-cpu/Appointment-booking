import { NextRequest } from "next/server";
import { checkRateLimit } from "@/infrastructure/valkey/rate-limit";
import { availabilityService } from "@/modules/availability/availability.service";
import { RateLimitError } from "@/shared/errors/app-error";
import { handleApiError, okResponse } from "@/shared/utils/api-response";

export async function GET(req: NextRequest) {
  try {
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
    const rl = await checkRateLimit("public-slots", ip, 120, 60);
    if (!rl.allowed) {
      throw new RateLimitError();
    }

    const search = req.nextUrl.searchParams;
    const result = await availabilityService.getPublicAvailableSlots({
      username: search.get("username") ?? "",
      appointmentTypeId: search.get("appointmentTypeId") ?? "",
      date: search.get("date") ?? "",
    });

    return okResponse(result);
  } catch (err) {
    return handleApiError(err, "GET /api/availability/slots");
  }
}
