import { NextRequest } from "next/server";
import { appointmentsService } from "@/modules/appointments/appointments.service";
import { usersService } from "@/modules/users/users.service";
import { handleApiError, okResponse } from "@/shared/utils/api-response";

interface RouteContext {
  params: Promise<{ username: string }>;
}

export async function GET(_req: NextRequest, context: RouteContext) {
  try {
    const { username } = await context.params;
    const host = await usersService.getPublicProfileByUsername(username);
    const appointmentTypes = await appointmentsService.listPublicAppointmentTypes(
      host.userId,
    );
    return okResponse({ host, appointmentTypes });
  } catch (err) {
    return handleApiError(err, "GET /api/public/hosts/[username]");
  }
}
