import { NextRequest } from "next/server";
import { requireSession } from "@/modules/auth/session";
import { usersService } from "@/modules/users/users.service";
import { handleApiError, okResponse } from "@/shared/utils/api-response";

export async function GET() {
  try {
    const session = await requireSession();
    const profile = await usersService.getHostProfile(session.userId);
    return okResponse({ profile });
  } catch (err) {
    return handleApiError(err, "GET /api/profile");
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const session = await requireSession();
    const body = await req.json();
    const profile = await usersService.updateHostProfile(session.userId, body);
    return okResponse({ profile });
  } catch (err) {
    return handleApiError(err, "PATCH /api/profile");
  }
}
