import { DateTime } from "luxon";
import type { TimeSlotDto } from "@/modules/availability/availability.types";

export interface SlotCalculationInput {
  date: string; // YYYY-MM-DD in hostTimeZone
  hostTimeZone: string;
  durationMinutes: number;
  bufferMinutes: number;
  minAdvanceMinutes: number;
  maxAdvanceDays: number;
  rule: {
    isEnabled: boolean;
    startTime: string;
    endTime: string;
  } | null;
  breaks: Array<{
    dayOfWeek: number | null;
    startTime: string;
    endTime: string;
  }>;
  unavailableDateReason: string | null;
  isDateMarkedUnavailable: boolean;
  existingBookings: Array<{
    startTime: Date;
    endTime: Date;
  }>;
  now?: Date;
}

export interface SlotCalculationOutput {
  slots: TimeSlotDto[];
  unavailableReason: string | null;
}

function intervalsOverlap(aStart: number, aEnd: number, bStart: number, bEnd: number): boolean {
  return aStart < bEnd && aEnd > bStart;
}

export function calculateAvailableSlots(input: SlotCalculationInput): SlotCalculationOutput {
  const now = input.now ?? new Date();
  const targetDay = DateTime.fromISO(input.date, { zone: input.hostTimeZone }).startOf("day");

  if (!targetDay.isValid) {
    return { slots: [], unavailableReason: "Invalid date or time zone" };
  }

  if (input.isDateMarkedUnavailable) {
    return {
      slots: [],
      unavailableReason: input.unavailableDateReason || "Host is unavailable on this date",
    };
  }

  if (!input.rule || !input.rule.isEnabled) {
    return {
      slots: [],
      unavailableReason: "Host does not accept bookings on this day of the week",
    };
  }

  const workStart = DateTime.fromISO(`${input.date}T${input.rule.startTime}`, {
    zone: input.hostTimeZone,
  });
  const workEnd = DateTime.fromISO(`${input.date}T${input.rule.endTime}`, {
    zone: input.hostTimeZone,
  });

  if (!workStart.isValid || !workEnd.isValid || workEnd <= workStart) {
    return { slots: [], unavailableReason: "Invalid working hours configuration" };
  }

  const minAllowedStartMs = now.getTime() + input.minAdvanceMinutes * 60_000;
  const maxAllowedEndMs = DateTime.fromJSDate(now, { zone: input.hostTimeZone })
    .plus({ days: input.maxAdvanceDays })
    .endOf("day")
    .toMillis();

  if (workStart.toMillis() > maxAllowedEndMs) {
    return {
      slots: [],
      unavailableReason: `Bookings are only open up to ${input.maxAdvanceDays} days in advance`,
    };
  }

  const targetDayOfWeek = targetDay.weekday % 7; // 0 = Sun .. 6 = Sat

  const breakIntervals = input.breaks
    .filter((b) => b.dayOfWeek === null || b.dayOfWeek === targetDayOfWeek)
    .map((b) => {
      const bStart = DateTime.fromISO(`${input.date}T${b.startTime}`, {
        zone: input.hostTimeZone,
      });
      const bEnd = DateTime.fromISO(`${input.date}T${b.endTime}`, {
        zone: input.hostTimeZone,
      });
      return {
        start: bStart.toMillis(),
        end: bEnd.toMillis(),
      };
    })
    .filter((b) => Number.isFinite(b.start) && Number.isFinite(b.end) && b.end > b.start);

  const bufferMs = Math.max(0, input.bufferMinutes) * 60_000;
  const bookingIntervals = input.existingBookings.map((b) => ({
    start: b.startTime.getTime() - bufferMs,
    end: b.endTime.getTime() + bufferMs,
  }));

  const durationMs = input.durationMinutes * 60_000;
  const stepMinutes =
    input.durationMinutes <= 30
      ? input.durationMinutes
      : input.durationMinutes % 30 === 0
        ? 30
        : 15;

  const slots: TimeSlotDto[] = [];
  let cursor = workStart;

  while (cursor.toMillis() + durationMs <= workEnd.toMillis()) {
    const slotStartMs = cursor.toMillis();
    const slotEndMs = slotStartMs + durationMs;

    const respectsNotice = slotStartMs >= minAllowedStartMs;
    const respectsWindow = slotStartMs <= maxAllowedEndMs;

    if (respectsNotice && respectsWindow) {
      const hitsBreak = breakIntervals.some((brk) =>
        intervalsOverlap(slotStartMs, slotEndMs, brk.start, brk.end),
      );
      const hitsBooking = bookingIntervals.some((bk) =>
        intervalsOverlap(slotStartMs, slotEndMs, bk.start, bk.end),
      );

      if (!hitsBreak && !hitsBooking) {
        const endDt = DateTime.fromMillis(slotEndMs, { zone: input.hostTimeZone });
        slots.push({
          startTime: cursor.toUTC().toISO()!,
          endTime: endDt.toUTC().toISO()!,
          hostLocalTime: cursor.toFormat("HH:mm"),
          hostLocalLabel: cursor.toFormat("hh:mm a"),
        });
      }
    }

    cursor = cursor.plus({ minutes: stepMinutes });
  }

  return {
    slots,
    unavailableReason: slots.length === 0 ? "No available time slots on this date" : null,
  };
}
