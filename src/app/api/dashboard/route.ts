import { requireSession } from "@/modules/auth/session";
import { bookingsService } from "@/modules/bookings/bookings.service";
import { notificationsService } from "@/modules/notifications/notifications.service";
import { handleApiError, okResponse } from "@/shared/utils/api-response";

export async function GET() {
  try {
    const session = await requireSession();
    const [overview, notifications] = await Promise.all([
      bookingsService.getDashboardOverview(session.userId),
      notificationsService.listHostNotifications(session.userId),
    ]);
    return okResponse({ ...overview, notifications });
  } catch (err) {
    return handleApiError(err, "GET /api/dashboard");
  }
}
