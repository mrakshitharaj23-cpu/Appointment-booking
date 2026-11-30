import { authService } from "@/modules/auth/auth.service";
import { requireSession } from "@/modules/auth/session";
import { handleApiError, okResponse } from "@/shared/utils/api-response";

export async function GET() {
  try {
    const session = await requireSession();
    const user = await authService.getAuthenticatedUser(session.userId);
    return okResponse({ user });
  } catch (err) {
    return handleApiError(err, "GET /api/auth/me");
  }
}
