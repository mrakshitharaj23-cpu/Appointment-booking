import Link from "next/link";
import { notFound } from "next/navigation";
import { PublicBookingClient } from "@/components/public-booking-client";
import { appointmentsService } from "@/modules/appointments/appointments.service";
import { availabilityService } from "@/modules/availability/availability.service";
import { usersService } from "@/modules/users/users.service";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ username: string }>;
}

export default async function PublicBookingPage({ params }: PageProps) {
  const { username } = await params;

  let host;
  try {
    host = await usersService.getPublicProfileByUsername(username);
  } catch {
    notFound();
  }

  const [appointmentTypes, availability] = await Promise.all([
    appointmentsService.listPublicAppointmentTypes(host.userId),
    availabilityService.getHostAvailability(host.userId),
  ]);

  const enabledWeekdays = availability.rules
    .filter((r) => r.isEnabled)
    .map((r) => r.dayOfWeek);
  const unavailableDates = availability.unavailableDates.map((d) => d.date);

  return (
    <div className="min-h-screen bg-slate-50 py-8 px-4 sm:py-12">
      <div className="max-w-5xl mx-auto mb-6 flex items-center justify-between">
        <Link href="/" className="inline-flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-blue-600 text-white flex items-center justify-center font-semibold text-xs">
            S
          </div>
          <span className="font-semibold text-sm text-slate-900">Schedula</span>
        </Link>
        <Link
          href="/login"
          className="text-xs font-medium text-slate-500 hover:text-slate-900"
        >
          Host Sign In
        </Link>
      </div>

      <PublicBookingClient
        host={{
          userId: host.userId,
          fullName: host.fullName,
          username: host.username,
          profileImage: host.profileImage,
          bio: host.bio,
          timeZone: host.timeZone,
          maxAdvanceDays: host.maxAdvanceDays,
        }}
        appointmentTypes={appointmentTypes}
        enabledWeekdays={enabledWeekdays}
        unavailableDates={unavailableDates}
      />
    </div>
  );
}
