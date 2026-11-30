"use client";

import { Calendar, Clock, Mail, MapPin, RefreshCw, X } from "lucide-react";
import { DateTime } from "luxon";
import { useCallback, useEffect, useState } from "react";

type BookingStatus = "PENDING" | "CONFIRMED" | "CANCELLED" | "COMPLETED";

interface BookingHistoryItem {
  id: string;
  fromStatus: BookingStatus | null;
  toStatus: BookingStatus;
  changedBy: string;
  note: string | null;
  createdAt: string;
}

interface BookingItem {
  id: string;
  appointmentTypeId: string;
  appointmentTypeTitle: string;
  appointmentTypeColor: string;
  appointmentTypeDuration: number;
  appointmentTypeLocation: string;
  hostUsername: string;
  hostTimeZone: string;
  guestName: string;
  guestEmail: string;
  guestNotes: string | null;
  guestTimeZone: string;
  startTime: string;
  endTime: string;
  status: BookingStatus;
  cancellationReason: string | null;
  createdAt: string;
  history?: BookingHistoryItem[];
}

interface AvailableSlot {
  startTime: string;
  endTime: string;
  hostLocalLabel: string;
}

const STATUS_FILTERS: Array<{ label: string; value: string }> = [
  { label: "All", value: "" },
  { label: "Confirmed", value: "CONFIRMED" },
  { label: "Pending", value: "PENDING" },
  { label: "Completed", value: "COMPLETED" },
  { label: "Cancelled", value: "CANCELLED" },
];

const BADGE_CLASS: Record<BookingStatus, string> = {
  CONFIRMED: "bg-emerald-50 text-emerald-700 border-emerald-200",
  PENDING: "bg-amber-50 text-amber-700 border-amber-200",
  COMPLETED: "bg-blue-50 text-blue-700 border-blue-200",
  CANCELLED: "bg-rose-50 text-rose-700 border-rose-200",
};

export default function BookingsPage() {
  const [statusFilter, setStatusFilter] = useState("");
  const [bookings, setBookings] = useState<BookingItem[]>([]);
  const [selected, setSelected] = useState<BookingItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cancelReason, setCancelReason] = useState("");
  const [rescheduleOpen, setRescheduleOpen] = useState(false);
  const [rescheduleDate, setRescheduleDate] = useState("");
  const [rescheduleSlots, setRescheduleSlots] = useState<AvailableSlot[]>([]);
  const [selectedSlot, setSelectedSlot] = useState("");
  const [rescheduleNote, setRescheduleNote] = useState("");
  const [loadingSlots, setLoadingSlots] = useState(false);

  const loadBookings = useCallback(async () => {
    try {
      const qs = statusFilter ? `?status=${statusFilter}` : "";
      const res = await fetch(`/api/bookings${qs}`);
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setError(json.error?.message || "Failed to load bookings");
        return;
      }
      setBookings(json.data.bookings);
    } catch {
      setError("Network error loading bookings");
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const qs = statusFilter ? `?status=${statusFilter}` : "";
        const res = await fetch(`/api/bookings${qs}`);
        const json = await res.json();
        if (!active) return;
        if (!res.ok || !json.ok) {
          setError(json.error?.message || "Failed to load bookings");
          return;
        }
        setBookings(json.data.bookings);
        setError(null);
      } catch {
        if (active) setError("Network error loading bookings");
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [statusFilter]);

  async function openDetails(id: string) {
    setError(null);
    setRescheduleOpen(false);
    setCancelReason("");
    const res = await fetch(`/api/bookings/${id}`);
    const json = await res.json();
    if (!res.ok || !json.ok) {
      setError(json.error?.message || "Failed to load booking details");
      return;
    }
    setSelected(json.data.booking);
  }

  async function runBookingAction(
    id: string,
    action: "confirm" | "complete" | "cancel",
    body?: Record<string, unknown>,
  ) {
    setActionLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/bookings/${id}/${action}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: body ? JSON.stringify(body) : undefined,
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setError(json.error?.message || `Failed to ${action} booking`);
        return;
      }
      await loadBookings();
      await openDetails(id);
    } finally {
      setActionLoading(false);
    }
  }

  async function fetchSlotsForReschedule(booking: BookingItem, date: string) {
    if (!date) return;
    setLoadingSlots(true);
    setSelectedSlot("");
    try {
      const params = new URLSearchParams({
        username: booking.hostUsername,
        appointmentTypeId: booking.appointmentTypeId,
        date,
      });
      const res = await fetch(`/api/availability/slots?${params.toString()}`);
      const json = await res.json();
      if (res.ok && json.ok) {
        setRescheduleSlots(json.data.slots);
      } else {
        setRescheduleSlots([]);
      }
    } finally {
      setLoadingSlots(false);
    }
  }

  async function handleRescheduleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!selected || !selectedSlot) return;
    setActionLoading(true);
    setError(null);

    try {
      const res = await fetch(`/api/bookings/${selected.id}/reschedule`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          startTime: selectedSlot,
          note: rescheduleNote.trim() || null,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setError(json.error?.message || "Failed to reschedule booking");
        return;
      }
      setRescheduleOpen(false);
      await loadBookings();
      await openDetails(selected.id);
    } finally {
      setActionLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Bookings
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Review scheduled appointments, confirm, reschedule, or cancel with guest notifications.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadBookings()}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-100 self-start"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Refresh
        </button>
      </div>

      {/* Status filter tabs */}
      <div className="flex flex-wrap gap-2">
        {STATUS_FILTERS.map((tab) => (
          <button
            key={tab.label}
            type="button"
            onClick={() => setStatusFilter(tab.value)}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${
              statusFilter === tab.value
                ? "bg-slate-900 text-white"
                : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-100"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">
          {error}
        </div>
      )}

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Bookings list */}
        <div
          className={`${
            selected ? "lg:col-span-7" : "lg:col-span-12"
          } bg-white rounded-xl border border-slate-200 overflow-hidden`}
        >
          {loading ? (
            <div className="p-8 text-center text-sm text-slate-500">
              Loading bookings...
            </div>
          ) : bookings.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <p className="text-sm font-medium text-slate-900">No bookings found</p>
              <p className="text-xs text-slate-500">
                {statusFilter
                  ? `No appointments with status ${statusFilter}.`
                  : "Scheduled appointments from your public booking link will appear here."}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {bookings.map((b) => {
                const startLocal = DateTime.fromISO(b.startTime).setZone(b.hostTimeZone);
                const endLocal = DateTime.fromISO(b.endTime).setZone(b.hostTimeZone);
                const isSelected = selected?.id === b.id;

                return (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => void openDetails(b.id)}
                    className={`w-full text-left px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors ${
                      isSelected ? "bg-blue-50/60" : "hover:bg-slate-50"
                    }`}
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <span
                        className="w-2.5 h-10 rounded-full shrink-0 mt-0.5"
                        style={{ backgroundColor: b.appointmentTypeColor }}
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 truncate">
                          {b.guestName}
                        </p>
                        <p className="text-xs text-slate-600">
                          {b.appointmentTypeTitle} · {b.appointmentTypeDuration} min
                        </p>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {startLocal.toFormat("EEE, LLL d, yyyy · hh:mm a")} –{" "}
                          {endLocal.toFormat("hh:mm a")} ({b.hostTimeZone})
                        </p>
                      </div>
                    </div>

                    <span
                      className={`self-start sm:self-center text-[11px] font-medium px-2.5 py-0.5 rounded-full border ${
                        BADGE_CLASS[b.status]
                      }`}
                    >
                      {b.status}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Details panel */}
        {selected && (
          <div className="lg:col-span-5 bg-white rounded-xl border border-slate-200 p-5 space-y-5">
            <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-4">
              <div>
                <span
                  className={`inline-block text-[11px] font-medium px-2.5 py-0.5 rounded-full border mb-2 ${
                    BADGE_CLASS[selected.status]
                  }`}
                >
                  {selected.status}
                </span>
                <h2 className="font-semibold text-base text-slate-900">
                  {selected.guestName}
                </h2>
                <p className="text-xs text-slate-500 font-mono mt-0.5">
                  ID: {selected.id}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2.5 text-xs text-slate-700">
              <div className="flex items-center gap-2">
                <Mail className="w-3.5 h-3.5 text-slate-400" />
                <span>{selected.guestEmail}</span>
              </div>
              <div className="flex items-center gap-2">
                <Calendar className="w-3.5 h-3.5 text-slate-400" />
                <span>
                  {DateTime.fromISO(selected.startTime)
                    .setZone(selected.hostTimeZone)
                    .toFormat("EEEE, LLL d, yyyy")}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <Clock className="w-3.5 h-3.5 text-slate-400" />
                <span>
                  {DateTime.fromISO(selected.startTime)
                    .setZone(selected.hostTimeZone)
                    .toFormat("hh:mm a")}{" "}
                  –{" "}
                  {DateTime.fromISO(selected.endTime)
                    .setZone(selected.hostTimeZone)
                    .toFormat("hh:mm a")}{" "}
                  ({selected.hostTimeZone})
                </span>
              </div>
              <div className="flex items-center gap-2">
                <MapPin className="w-3.5 h-3.5 text-slate-400" />
                <span className="break-all">{selected.appointmentTypeLocation}</span>
              </div>
              {selected.guestNotes && (
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-slate-700 mt-2">
                  <p className="font-medium text-[11px] text-slate-500 mb-1">
                    Guest Notes
                  </p>
                  <p>{selected.guestNotes}</p>
                </div>
              )}
              {selected.cancellationReason && (
                <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700">
                  <p className="font-medium text-[11px] mb-1">Cancellation Reason</p>
                  <p>{selected.cancellationReason}</p>
                </div>
              )}
            </div>

            {/* Actions */}
            {(selected.status === "PENDING" || selected.status === "CONFIRMED") && (
              <div className="space-y-3 pt-2 border-t border-slate-100">
                <div className="flex flex-wrap gap-2">
                  {selected.status === "PENDING" && (
                    <button
                      type="button"
                      disabled={actionLoading}
                      onClick={() => void runBookingAction(selected.id, "confirm")}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-medium hover:bg-emerald-700 disabled:opacity-50"
                    >
                      Confirm
                    </button>
                  )}
                  {selected.status === "CONFIRMED" && (
                    <button
                      type="button"
                      disabled={actionLoading}
                      onClick={() => void runBookingAction(selected.id, "complete")}
                      className="px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-medium hover:bg-blue-700 disabled:opacity-50"
                    >
                      Mark Completed
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      const nextOpen = !rescheduleOpen;
                      setRescheduleOpen(nextOpen);
                      if (nextOpen) {
                        const defaultDate = DateTime.fromISO(selected.startTime)
                          .setZone(selected.hostTimeZone)
                          .toISODate()!;
                        setRescheduleDate(defaultDate);
                        void fetchSlotsForReschedule(selected, defaultDate);
                      }
                    }}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-100"
                  >
                    Reschedule
                  </button>
                </div>

                {rescheduleOpen && (
                  <form
                    onSubmit={handleRescheduleSubmit}
                    className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-3"
                  >
                    <p className="text-xs font-medium text-slate-800">
                      Pick a new available slot
                    </p>
                    <input
                      type="date"
                      value={rescheduleDate}
                      onChange={(e) => {
                        setRescheduleDate(e.target.value);
                        void fetchSlotsForReschedule(selected, e.target.value);
                      }}
                      className="w-full px-2.5 py-1.5 rounded-md border border-slate-300 bg-white text-xs"
                    />
                    {loadingSlots ? (
                      <p className="text-xs text-slate-500">Calculating slots...</p>
                    ) : rescheduleSlots.length === 0 ? (
                      <p className="text-xs text-slate-500">
                        No open slots on this date.
                      </p>
                    ) : (
                      <div className="grid grid-cols-3 gap-1.5 max-h-40 overflow-y-auto">
                        {rescheduleSlots.map((slot) => (
                          <button
                            key={slot.startTime}
                            type="button"
                            onClick={() => setSelectedSlot(slot.startTime)}
                            className={`px-2 py-1.5 rounded text-[11px] font-medium border ${
                              selectedSlot === slot.startTime
                                ? "bg-blue-600 text-white border-blue-600"
                                : "bg-white text-slate-700 border-slate-200 hover:border-blue-400"
                            }`}
                          >
                            {slot.hostLocalLabel}
                          </button>
                        ))}
                      </div>
                    )}
                    <input
                      type="text"
                      value={rescheduleNote}
                      onChange={(e) => setRescheduleNote(e.target.value)}
                      placeholder="Optional note"
                      className="w-full px-2.5 py-1.5 rounded-md border border-slate-300 bg-white text-xs"
                    />
                    <button
                      type="submit"
                      disabled={!selectedSlot || actionLoading}
                      className="w-full py-1.5 rounded-md bg-slate-900 text-white text-xs font-medium disabled:opacity-50"
                    >
                      Confirm Reschedule
                    </button>
                  </form>
                )}

                <div className="pt-2 space-y-2">
                  <input
                    type="text"
                    value={cancelReason}
                    onChange={(e) => setCancelReason(e.target.value)}
                    placeholder="Cancellation reason (optional)"
                    className="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-xs"
                  />
                  <button
                    type="button"
                    disabled={actionLoading}
                    onClick={() =>
                      void runBookingAction(selected.id, "cancel", {
                        reason: cancelReason.trim() || null,
                      })
                    }
                    className="w-full py-1.5 rounded-lg border border-rose-200 bg-rose-50 text-rose-700 text-xs font-medium hover:bg-rose-100 disabled:opacity-50"
                  >
                    Cancel Booking &amp; Notify Guest
                  </button>
                </div>
              </div>
            )}

            {/* Audit History */}
            {selected.history && selected.history.length > 0 && (
              <div className="pt-3 border-t border-slate-100 space-y-2">
                <h3 className="text-xs font-semibold text-slate-800">
                  Booking History
                </h3>
                <div className="space-y-2">
                  {selected.history.map((h) => (
                    <div
                      key={h.id}
                      className="text-[11px] text-slate-600 bg-slate-50 rounded-lg px-3 py-2 border border-slate-100"
                    >
                      <div className="flex items-center justify-between font-medium text-slate-800">
                        <span>
                          {h.fromStatus ? `${h.fromStatus} → ${h.toStatus}` : h.toStatus}
                        </span>
                        <span className="text-slate-400">{h.changedBy}</span>
                      </div>
                      {h.note && <p className="mt-0.5 text-slate-600">{h.note}</p>}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
