import { NextRequest } from "next/server";
import { appointmentsService } from "@/modules/appointments/appointments.service";
import { requireSession } from "@/modules/auth/session";
import { handleApiError, okResponse } from "@/shared/utils/api-response";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(_req: NextRequest, context: RouteContext) {
  try {
    const session = await requireSession();
    const { id } = await context.params;
    const appointmentType = await appointmentsService.getByIdForHost(
      session.userId,
      id,
    );
    return okResponse({ appointmentType });
  } catch (err) {
    return handleApiError(err, "GET /api/appointments/[id]");
  }
}

export async function PATCH(req: NextRequest, context: RouteContext) {
  try {
    const session = await requireSession();
    const { id } = await context.params;
    const body = await req.json();
    const appointmentType = await appointmentsService.updateAppointmentType(
      session.userId,
      id,
      body,
    );
    return okResponse({ appointmentType });
  } catch (err) {
    return handleApiError(err, "PATCH /api/appointments/[id]");
  }
}

export async function DELETE(_req: NextRequest, context: RouteContext) {
  try {
    const session = await requireSession();
    const { id } = await context.params;
    await appointmentsService.deleteAppointmentType(session.userId, id);
    return okResponse({ deleted: true });
  } catch (err) {
    return handleApiError(err, "DELETE /api/appointments/[id]");
  }
}
