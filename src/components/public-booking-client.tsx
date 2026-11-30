"use client";

import {
  ArrowLeft,
  Calendar as CalendarIcon,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Globe,
  MapPin,
} from "lucide-react";
import { DateTime } from "luxon";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { COMMON_TIMEZONES } from "@/components/constants";

interface PublicHost {
  userId: string;
  fullName: string;
  username: string;
  profileImage: string | null;
  bio: string | null;
  timeZone: string;
  maxAdvanceDays: number;
}

interface PublicAppointmentType {
  id: string;
  title: string;
  description: string | null;
  durationMinutes: number;
  location: string;
  color: string;
}

interface SlotItem {
  startTime: string;
  endTime: string;
  hostLocalTime: string;
  hostLocalLabel: string;
}

interface PublicBookingClientProps {
  host: PublicHost;
  appointmentTypes: PublicAppointmentType[];
  enabledWeekdays: number[];
  unavailableDates: string[];
}

export function PublicBookingClient({
  host,
  appointmentTypes,
  enabledWeekdays,
  unavailableDates,
}: PublicBookingClientProps) {
  const router = useRouter();
  const [selectedType, setSelectedType] = useState<PublicAppointmentType | null>(
    appointmentTypes[0] ?? null,
  );
  const [guestTimeZone, setGuestTimeZone] = useState(() => {
    if (typeof Intl !== "undefined") {
      return Intl.DateTimeFormat().resolvedOptions().timeZone || host.timeZone;
    }
    return host.timeZone;
  });

  const hostToday = useMemo(
    () => DateTime.now().setZone(host.timeZone).startOf("day"),
    [host.timeZone],
  );
  const [calendarMonth, setCalendarMonth] = useState(() => hostToday.startOf("month"));
  const [selectedDate, setSelectedDate] = useState<string>(() => {
    // Pick earliest enabled date within window
    for (let offset = 0; offset <= Math.min(14, host.maxAdvanceDays); offset++) {
      const candidate = hostToday.plus({ days: offset });
      const iso = candidate.toISODate()!;
      const dow = candidate.weekday % 7;
      if (enabledWeekdays.includes(dow) && !unavailableDates.includes(iso)) {
        return iso;
      }
    }
    return hostToday.toISODate()!;
  });

  const [slots, setSlots] = useState<SlotItem[]>([]);
  const [slotsReason, setSlotsReason] = useState<string | null>(null);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [selectedSlot, setSelectedSlot] = useState<SlotItem | null>(null);
  const [idempotencyKey, setIdempotencyKey] = useState("");

  const [guestName, setGuestName] = useState("");
  const [guestEmail, setGuestEmail] = useState("");
  const [guestNotes, setGuestNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const unavailableSet = useMemo(() => new Set(unavailableDates), [unavailableDates]);
  const enabledSet = useMemo(() => new Set(enabledWeekdays), [enabledWeekdays]);

  const tzOptions = useMemo(() => {
    const base = new Set<string>([guestTimeZone, host.timeZone, ...COMMON_TIMEZONES]);
    return Array.from(base);
  }, [guestTimeZone, host.timeZone]);

  useEffect(() => {
    if (!selectedType || !selectedDate) return;
    let cancelled = false;

    async function loadSlots() {
      setLoadingSlots(true);
      setError(null);
      setSelectedSlot(null);
      try {
        const qs = new URLSearchParams({
          username: host.username,
          appointmentTypeId: selectedType!.id,
          date: selectedDate,
        });
        const res = await fetch(`/api/availability/slots?${qs.toString()}`);
        const json = await res.json();
        if (cancelled) return;
        if (!res.ok || !json.ok) {
          setSlots([]);
          setSlotsReason(json.error?.message || "Unable to load available slots");
          return;
        }
        setSlots(json.data.slots ?? []);
        setSlotsReason(json.data.unavailableReason ?? null);
      } catch {
        if (!cancelled) {
          setSlots([]);
          setSlotsReason("Network error loading slots");
        }
      } finally {
        if (!cancelled) setLoadingSlots(false);
      }
    }

    void loadSlots();
    return () => {
      cancelled = true;
    };
  }, [host.username, selectedType, selectedDate]);

  function handleSelectSlot(slot: SlotItem) {
    setSelectedSlot(slot);
    setError(null);
    setIdempotencyKey(crypto.randomUUID());
  }

  async function handleConfirmBooking(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedType || !selectedSlot) return;

    setSubmitting(true);
    setError(null);

    try {
      const res = await fetch("/api/bookings", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {}),
        },
        body: JSON.stringify({
          username: host.username,
          appointmentTypeId: selectedType.id,
          startTime: selectedSlot.startTime,
          guestName,
          guestEmail,
          guestNotes: guestNotes.trim() || null,
          guestTimeZone,
          idempotencyKey: idempotencyKey || undefined,
        }),
      });

      const json = await res.json();
      if (!res.ok || !json.ok) {
        setError(json.error?.message || "Could not complete booking");
        return;
      }

      router.push(`/book/${host.username}/confirmed/${json.data.booking.id}`);
    } catch {
      setError("Network error submitting booking");
    } finally {
      setSubmitting(false);
    }
  }

  // Build month calendar grid
  const monthDays = useMemo(() => {
    const startOfMonth = calendarMonth.startOf("month");
    const daysInMonth = startOfMonth.daysInMonth ?? 30;
    const leadingBlanks = startOfMonth.weekday % 7; // Sunday-first
    const cells: Array<DateTime | null> = Array(leadingBlanks).fill(null);
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push(startOfMonth.set({ day: d }));
    }
    return cells;
  }, [calendarMonth]);

  const maxBookableDate = hostToday.plus({ days: host.maxAdvanceDays });

  const initials = host.fullName
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  if (appointmentTypes.length === 0) {
    return (
      <div className="max-w-xl mx-auto bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-3">
        <h1 className="text-xl font-semibold text-slate-900">{host.fullName}</h1>
        <p className="text-sm text-slate-600">
          This host does not have any active appointment types available right now.
        </p>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
      <div className="grid lg:grid-cols-12">
        {/* Host Info & Appointment Type Selector */}
        <aside className="lg:col-span-4 bg-slate-50/70 border-b lg:border-b-0 lg:border-r border-slate-200 p-6 space-y-6">
          <div className="space-y-3">
            <div className="flex items-center gap-3">
              {host.profileImage ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={host.profileImage}
                  alt={host.fullName}
                  className="w-12 h-12 rounded-full object-cover border border-slate-200"
                />
              ) : (
                <div className="w-12 h-12 rounded-full bg-slate-900 text-white flex items-center justify-center font-semibold text-sm">
                  {initials}
                </div>
              )}
              <div>
                <h1 className="font-semibold text-lg text-slate-900 leading-tight">
                  {host.fullName}
                </h1>
                <p className="text-xs text-slate-500 font-mono">@{host.username}</p>
              </div>
            </div>

            {host.bio && (
              <p className="text-xs text-slate-600 leading-relaxed">{host.bio}</p>
            )}

            <div className="flex items-center gap-1.5 text-xs text-slate-500">
              <Globe className="w-3.5 h-3.5" />
              <span>Host time zone: {host.timeZone}</span>
            </div>
          </div>

          <div className="space-y-2.5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Select Appointment Type
            </p>
            <div className="space-y-2">
              {appointmentTypes.map((type) => {
                const active = selectedType?.id === type.id;
                return (
                  <button
                    key={type.id}
                    type="button"
                    onClick={() => {
                      setSelectedType(type);
                      setSelectedSlot(null);
                    }}
                    className={`w-full text-left p-3.5 rounded-xl border transition-all ${
                      active
                        ? "bg-white border-blue-600 ring-1 ring-blue-600 shadow-xs"
                        : "bg-white border-slate-200 hover:border-slate-300"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: type.color }}
                        />
                        <span className="font-medium text-sm text-slate-900 truncate">
                          {type.title}
                        </span>
                      </div>
                      <span className="text-[11px] font-medium text-slate-600 bg-slate-100 px-2 py-0.5 rounded shrink-0">
                        {type.durationMinutes} min
                      </span>
                    </div>
                    {type.description && (
                      <p className="text-xs text-slate-500 mt-1.5 line-clamp-2">
                        {type.description}
                      </p>
                    )}
                    <p className="text-[11px] text-slate-500 mt-2 flex items-center gap-1.5 truncate">
                      <MapPin className="w-3 h-3 shrink-0" />
                      <span className="truncate">{type.location}</span>
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        </aside>

        {/* Date + Slot Picker OR Booking Confirmation Form */}
        <section className="lg:col-span-8 p-6">
          {selectedSlot && selectedType ? (
            <div className="space-y-6">
              <button
                type="button"
                onClick={() => setSelectedSlot(null)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Back to date &amp; time selection
              </button>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
                <p className="font-semibold text-sm text-slate-900">
                  {selectedType.title} ({selectedType.durationMinutes} min)
                </p>
                <p className="text-xs text-slate-700 flex items-center gap-1.5">
                  <CalendarIcon className="w-3.5 h-3.5 text-slate-500" />
                  {DateTime.fromISO(selectedSlot.startTime)
                    .setZone(guestTimeZone)
                    .toFormat("EEEE, LLL d, yyyy · hh:mm a")}{" "}
                  ({guestTimeZone})
                </p>
                <p className="text-xs text-slate-500 flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-slate-400" />
                  {selectedType.location}
                </p>
              </div>

              {error && (
                <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">
                  {error}
                </div>
              )}

              <form onSubmit={handleConfirmBooking} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Your Name
                  </label>
                  <input
                    type="text"
                    required
                    value={guestName}
                    onChange={(e) => setGuestName(e.target.value)}
                    placeholder="Ananya Sharma"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Email Address
                  </label>
                  <input
                    type="email"
                    required
                    value={guestEmail}
                    onChange={(e) => setGuestEmail(e.target.value)}
                    placeholder="ananya@university.edu"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Notes for {host.fullName} (optional)
                  </label>
                  <textarea
                    rows={3}
                    value={guestNotes}
                    onChange={(e) => setGuestNotes(e.target.value)}
                    placeholder="Share topics, links, or questions ahead of the meeting."
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-2.5 px-4 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 disabled:opacity-50 inline-flex items-center justify-center gap-2 transition-colors"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  {submitting ? "Confirming Booking..." : "Confirm Appointment"}
                </button>
              </form>
            </div>
          ) : (
            <div className="space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <h2 className="font-semibold text-base text-slate-900">
                  Select a Date &amp; Time
                </h2>

                <div className="flex items-center gap-2">
                  <Globe className="w-3.5 h-3.5 text-slate-400" />
                  <select
                    value={guestTimeZone}
                    onChange={(e) => setGuestTimeZone(e.target.value)}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs bg-white text-slate-700"
                    aria-label="Guest time zone"
                  >
                    {tzOptions.map((tz) => (
                      <option key={tz} value={tz}>
                        {tz}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid md:grid-cols-12 gap-6">
                {/* Calendar */}
                <div className="md:col-span-7 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-sm text-slate-900">
                      {calendarMonth.toFormat("LLLL yyyy")}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() =>
                          setCalendarMonth((m) => m.minus({ months: 1 }))
                        }
                        className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-600"
                        aria-label="Previous month"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setCalendarMonth((m) => m.plus({ months: 1 }))
                        }
                        className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-600"
                        aria-label="Next month"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-7 text-center text-[11px] font-medium text-slate-400 pb-1">
                    {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
                      <div key={d}>{d}</div>
                    ))}
                  </div>

                  <div className="grid grid-cols-7 gap-1.5">
                    {monthDays.map((day, idx) => {
                      if (!day) {
                        return <div key={`empty-${idx}`} />;
                      }
                      const iso = day.toISODate()!;
                      const dow = day.weekday % 7;
                      const isPast = day < hostToday;
                      const isBeyondWindow = day > maxBookableDate;
                      const isBlocked = unavailableSet.has(iso);
                      const isClosedDay = !enabledSet.has(dow);
                      const disabled = isPast || isBeyondWindow || isBlocked || isClosedDay;
                      const isSelected = selectedDate === iso;

                      return (
                        <button
                          key={iso}
                          type="button"
                          disabled={disabled}
                          onClick={() => setSelectedDate(iso)}
                          className={`h-10 rounded-lg text-xs font-medium transition-colors ${
                            isSelected
                              ? "bg-blue-600 text-white"
                              : disabled
                                ? "text-slate-300 cursor-not-allowed"
                                : "bg-blue-50/60 text-blue-700 hover:bg-blue-100"
                          }`}
                        >
                          {day.day}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Slots column */}
                <div className="md:col-span-5 space-y-3">
                  <p className="text-xs font-medium text-slate-700 flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-slate-400" />
                    {DateTime.fromISO(selectedDate, { zone: host.timeZone }).toFormat(
                      "EEE, LLL d",
                    )}
                  </p>

                  {loadingSlots ? (
                    <div className="py-8 text-center text-xs text-slate-500">
                      Checking available slots...
                    </div>
                  ) : slots.length === 0 ? (
                    <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600">
                      {slotsReason || "No open slots available on this date."}
                    </div>
                  ) : (
                    <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                      {slots.map((slot) => {
                        const guestLabel = DateTime.fromISO(slot.startTime)
                          .setZone(guestTimeZone)
                          .toFormat("hh:mm a");
                        return (
                          <button
                            key={slot.startTime}
                            type="button"
                            onClick={() => handleSelectSlot(slot)}
                            className="w-full py-2.5 px-3 rounded-lg border border-blue-200 bg-white text-blue-700 font-medium text-xs hover:bg-blue-600 hover:text-white hover:border-blue-600 transition-colors flex items-center justify-between"
                          >
                            <span>{guestLabel}</span>
                            {guestTimeZone !== host.timeZone && (
                              <span className="text-[10px] opacity-75">
                                Host: {slot.hostLocalLabel}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
