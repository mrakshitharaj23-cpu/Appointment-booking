import { Calendar, CheckCircle2, Clock, Globe, Mail, MapPin, User } from "lucide-react";
import { DateTime } from "luxon";
import Link from "next/link";
import { notFound } from "next/navigation";
import { bookingsService } from "@/modules/bookings/bookings.service";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ username: string; bookingId: string }>;
}

export default async function BookingConfirmationPage({ params }: PageProps) {
  const { username, bookingId } = await params;

  let booking;
  try {
    booking = await bookingsService.getPublicBookingConfirmation(username, bookingId);
  } catch {
    notFound();
  }

  const guestStart = DateTime.fromISO(booking.startTime).setZone(booking.guestTimeZone);
  const guestEnd = DateTime.fromISO(booking.endTime).setZone(booking.guestTimeZone);
  const hostStart = DateTime.fromISO(booking.startTime).setZone(booking.hostTimeZone);

  return (
    <div className="min-h-screen bg-slate-50 py-12 px-4 flex flex-col items-center justify-center">
      <div className="max-w-lg w-full bg-white rounded-2xl border border-slate-200 shadow-sm p-7 space-y-6">
        <div className="text-center space-y-2.5">
          <div className="w-12 h-12 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <h1 className="text-xl font-semibold text-slate-900">
            Appointment Confirmed
          </h1>
          <p className="text-xs text-slate-600">
            Your session with <span className="font-medium">{booking.hostName}</span> is
            scheduled. A confirmation notification has been queued for{" "}
            <span className="font-medium">{booking.guestEmail}</span>.
          </p>
        </div>

        <div className="rounded-xl bg-slate-50 border border-slate-200 p-5 space-y-3 text-xs text-slate-700">
          <div className="flex items-center justify-between pb-2.5 border-b border-slate-200">
            <span className="font-semibold text-sm text-slate-900">
              {booking.appointmentTypeTitle}
            </span>
            <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-medium text-[11px]">
              {booking.status}
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            <Calendar className="w-4 h-4 text-slate-400 shrink-0" />
            <span>{guestStart.toFormat("EEEE, LLL d, yyyy")}</span>
          </div>

          <div className="flex items-center gap-2.5">
            <Clock className="w-4 h-4 text-slate-400 shrink-0" />
            <span>
              {guestStart.toFormat("hh:mm a")} – {guestEnd.toFormat("hh:mm a")} (
              {booking.guestTimeZone})
            </span>
          </div>

          {booking.guestTimeZone !== booking.hostTimeZone && (
            <div className="flex items-center gap-2.5 text-slate-500">
              <Globe className="w-4 h-4 text-slate-400 shrink-0" />
              <span>
                Host time: {hostStart.toFormat("EEE, LLL d · hh:mm a")} (
                {booking.hostTimeZone})
              </span>
            </div>
          )}

          <div className="flex items-center gap-2.5">
            <MapPin className="w-4 h-4 text-slate-400 shrink-0" />
            <span className="break-all">{booking.appointmentTypeLocation}</span>
          </div>

          <div className="flex items-center gap-2.5">
            <User className="w-4 h-4 text-slate-400 shrink-0" />
            <span>{booking.guestName}</span>
          </div>

          <div className="flex items-center gap-2.5">
            <Mail className="w-4 h-4 text-slate-400 shrink-0" />
            <span>{booking.guestEmail}</span>
          </div>

          {booking.guestNotes && (
            <div className="pt-2 border-t border-slate-200 text-slate-600">
              <span className="font-medium text-slate-700 block mb-0.5">Notes:</span>
              {booking.guestNotes}
            </div>
          )}

          <div className="pt-2 border-t border-slate-200 text-[11px] text-slate-500 font-mono">
            Booking Reference: {booking.id}
          </div>
        </div>

        <div className="flex items-center justify-between gap-3">
          <Link
            href={`/book/${username}`}
            className="flex-1 text-center py-2.5 px-4 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-100 transition-colors"
          >
            Book Another Time
          </Link>
          <Link
            href="/"
            className="flex-1 text-center py-2.5 px-4 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 transition-colors"
          >
            Back to Schedula
          </Link>
        </div>
      </div>
    </div>
  );
}
