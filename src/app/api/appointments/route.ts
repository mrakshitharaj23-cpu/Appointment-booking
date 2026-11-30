import { NextRequest } from "next/server";
import { appointmentsService } from "@/modules/appointments/appointments.service";
import { requireSession } from "@/modules/auth/session";
import { handleApiError, okResponse } from "@/shared/utils/api-response";

export async function GET() {
  try {
    const session = await requireSession();
    const appointmentTypes = await appointmentsService.listHostAppointmentTypes(
      session.userId,
    );
    return okResponse({ appointmentTypes });
  } catch (err) {
    return handleApiError(err, "GET /api/appointments");
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await requireSession();
    const body = await req.json();
    const appointmentType = await appointmentsService.createAppointmentType(
      session.userId,
      body,
    );
    return okResponse({ appointmentType }, 201);
  } catch (err) {
    return handleApiError(err, "POST /api/appointments");
  }
}
