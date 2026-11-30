import { authService } from "@/modules/auth/auth.service";
import { handleApiError, okResponse } from "@/shared/utils/api-response";

export async function POST() {
  try {
    await authService.logout();
    return okResponse({ loggedOut: true });
  } catch (err) {
    return handleApiError(err, "POST /api/auth/logout");
  }
}
