import Link from "next/link";
import { redirect } from "next/navigation";
import {
  ArrowUpRight,
  Calendar,
  CalendarCheck,
  CalendarPlus,
  Clock,
  SlidersHorizontal,
  XCircle,
} from "lucide-react";
import { DateTime } from "luxon";
import { getSessionFromCookies } from "@/modules/auth/session";
import { bookingsService } from "@/modules/bookings/bookings.service";

export const dynamic = "force-dynamic";

const STATUS_BADGE: Record<string, string> = {
  CONFIRMED: "bg-emerald-50 text-emerald-700 border-emerald-200",
  PENDING: "bg-amber-50 text-amber-700 border-amber-200",
  COMPLETED: "bg-blue-50 text-blue-700 border-blue-200",
  CANCELLED: "bg-rose-50 text-rose-700 border-rose-200",
};

export default async function DashboardOverviewPage() {
  const session = await getSessionFromCookies();
  if (!session) redirect("/login");

  const overview = await bookingsService.getDashboardOverview(session.userId);
  const { stats, recentActivity, hostProfile } = overview;

  const statCards = [
    {
      label: "Total Appointments",
      value: stats.totalAppointments,
      icon: Calendar,
      tone: "text-slate-700 bg-slate-100",
    },
    {
      label: "Upcoming",
      value: stats.upcomingAppointments,
      icon: Clock,
      tone: "text-blue-700 bg-blue-50",
    },
    {
      label: "Completed",
      value: stats.completedAppointments,
      icon: CalendarCheck,
      tone: "text-emerald-700 bg-emerald-50",
    },
    {
      label: "Cancelled",
      value: stats.cancelledAppointments,
      icon: XCircle,
      tone: "text-rose-700 bg-rose-50",
    },
  ];

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Welcome back, {hostProfile.fullName}
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Here is your live scheduling overview in{" "}
            <span className="font-mono text-slate-800">{hostProfile.timeZone}</span>.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <Link
            href={`/book/${hostProfile.username}`}
            target="_blank"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 bg-white text-sm font-medium text-slate-700 hover:bg-slate-100 transition-colors"
          >
            View Booking Page
            <ArrowUpRight className="w-4 h-4" />
          </Link>
          <Link
            href="/dashboard/appointments"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 transition-colors"
          >
            <CalendarPlus className="w-4 h-4" />
            New Appointment Type
          </Link>
        </div>
      </div>

      {/* Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {statCards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="bg-white rounded-xl border border-slate-200 p-5 flex items-start justify-between"
            >
              <div>
                <p className="text-xs font-medium text-slate-500">{card.label}</p>
                <p className="text-2xl font-semibold text-slate-900 mt-2">
                  {card.value}
                </p>
              </div>
              <div className={`p-2 rounded-lg ${card.tone}`}>
                <Icon className="w-4 h-4" />
              </div>
            </div>
          );
        })}
      </div>

      {/* Quick Actions & Recent Activity */}
      <div className="grid lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <h2 className="font-semibold text-sm text-slate-900">
              Recent Booking Activity
            </h2>
            <Link
              href="/dashboard/bookings"
              className="text-xs font-medium text-blue-600 hover:underline"
            >
              View all bookings
            </Link>
          </div>

          {recentActivity.length === 0 ? (
            <div className="p-8 text-center space-y-2">
              <p className="text-sm font-medium text-slate-800">No bookings yet</p>
              <p className="text-xs text-slate-500">
                Create an appointment type and share{" "}
                <span className="font-mono">/book/{hostProfile.username}</span> to start
                receiving bookings.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {recentActivity.map((booking) => {
                const startLocal = DateTime.fromISO(booking.startTime)
                  .setZone(hostProfile.timeZone)
                  .toFormat("EEE, LLL d · hh:mm a");
                return (
                  <div
                    key={booking.id}
                    className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-slate-50/70"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <span
                        className="w-2 h-9 rounded-full shrink-0 mt-0.5"
                        style={{ backgroundColor: booking.appointmentTypeColor }}
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900 truncate">
                          {booking.guestName}{" "}
                          <span className="text-slate-400 font-normal">·</span>{" "}
                          <span className="text-slate-600 font-normal">
                            {booking.appointmentTypeTitle}
                          </span>
                        </p>
                        <p className="text-xs text-slate-500">
                          {startLocal} · {booking.guestEmail}
                        </p>
                      </div>
                    </div>
                    <span
                      className={`self-start sm:self-center text-[11px] font-medium px-2.5 py-0.5 rounded-full border ${
                        STATUS_BADGE[booking.status] ?? "bg-slate-100 text-slate-700"
                      }`}
                    >
                      {booking.status}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="space-y-4">
          <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
            <h2 className="font-semibold text-sm text-slate-900">Quick Actions</h2>
            <div className="space-y-2">
              <Link
                href="/dashboard/appointments"
                className="flex items-center justify-between p-3 rounded-lg border border-slate-200 hover:bg-slate-50 transition-colors"
              >
                <div className="flex items-center gap-2.5">
                  <CalendarPlus className="w-4 h-4 text-blue-600" />
                  <span className="text-xs font-medium text-slate-800">
                    Manage Appointment Types ({stats.activeAppointmentTypes} active)
                  </span>
                </div>
                <ArrowUpRight className="w-3.5 h-3.5 text-slate-400" />
              </Link>
              <Link
                href="/dashboard/availability"
                className="flex items-center justify-between p-3 rounded-lg border border-slate-200 hover:bg-slate-50 transition-colors"
              >
                <div className="flex items-center gap-2.5">
                  <SlidersHorizontal className="w-4 h-4 text-emerald-600" />
                  <span className="text-xs font-medium text-slate-800">
                    Configure Hours &amp; Breaks
                  </span>
                </div>
                <ArrowUpRight className="w-3.5 h-3.5 text-slate-400" />
              </Link>
              <Link
                href="/dashboard/bookings"
                className="flex items-center justify-between p-3 rounded-lg border border-slate-200 hover:bg-slate-50 transition-colors"
              >
                <div className="flex items-center gap-2.5">
                  <Calendar className="w-4 h-4 text-violet-600" />
                  <span className="text-xs font-medium text-slate-800">
                    Review &amp; Manage Bookings
                  </span>
                </div>
                <ArrowUpRight className="w-3.5 h-3.5 text-slate-400" />
              </Link>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-2">
            <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
              Your Booking URL
            </p>
            <p className="text-xs font-mono text-slate-800 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 break-all">
              /book/{hostProfile.username}
            </p>
            <p className="text-xs text-slate-500">
              Share this link with students or guests so they can book directly.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
