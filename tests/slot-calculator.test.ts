import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { DateTime } from "luxon";
import { calculateAvailableSlots } from "../src/modules/availability/slot-calculator";

describe("Availability Slot Calculator", () => {
  const hostZone = "Asia/Kolkata";
  const targetDate = "2026-12-07"; // Monday
  const nowBeforeTarget = DateTime.fromISO("2026-12-01T08:00:00", {
    zone: hostZone,
  }).toJSDate();

  it("calculates working-hour slots excluding breaks, existing bookings, and buffer time", () => {
    // Existing booking: 10:00 - 10:30 IST; buffer: 10 min => blocks 09:50 - 10:40 IST
    // Break: 12:00 - 13:00 IST
    // Working hours: 09:00 - 14:00 IST, 30 min duration
    const existingStart = DateTime.fromISO("2026-12-07T10:00:00", {
      zone: hostZone,
    })
      .toUTC()
      .toJSDate();
    const existingEnd = DateTime.fromISO("2026-12-07T10:30:00", {
      zone: hostZone,
    })
      .toUTC()
      .toJSDate();

    const result = calculateAvailableSlots({
      date: targetDate,
      hostTimeZone: hostZone,
      durationMinutes: 30,
      bufferMinutes: 10,
      minAdvanceMinutes: 60,
      maxAdvanceDays: 30,
      rule: { isEnabled: true, startTime: "09:00", endTime: "14:00" },
      breaks: [{ dayOfWeek: null, startTime: "12:00", endTime: "13:00" }],
      isDateMarkedUnavailable: false,
      unavailableDateReason: null,
      existingBookings: [{ startTime: existingStart, endTime: existingEnd }],
      now: nowBeforeTarget,
    });

    const times = result.slots.map((s) => s.hostLocalTime);

    // 09:00 fits (09:00-09:30, ends before 09:50 buffer start)
    // 09:30 (09:30-10:00) overlaps 09:50-10:40 -> blocked!
    // 10:00 (10:00-10:30) booked -> blocked!
    // 10:30 (10:30-11:00) overlaps 09:50-10:40 -> blocked!
    // 11:00, 11:30 open
    // 12:00, 12:30 break -> blocked!
    // 13:00, 13:30 open
    assert.deepEqual(times, ["09:00", "11:00", "11:30", "13:00", "13:30"]);
    assert.equal(result.unavailableReason, null);
  });

  it("returns empty slots when date is marked unavailable", () => {
    const result = calculateAvailableSlots({
      date: targetDate,
      hostTimeZone: hostZone,
      durationMinutes: 30,
      bufferMinutes: 10,
      minAdvanceMinutes: 60,
      maxAdvanceDays: 30,
      rule: { isEnabled: true, startTime: "09:00", endTime: "17:00" },
      breaks: [],
      isDateMarkedUnavailable: true,
      unavailableDateReason: "University Holiday",
      existingBookings: [],
      now: nowBeforeTarget,
    });

    assert.equal(result.slots.length, 0);
    assert.equal(result.unavailableReason, "University Holiday");
  });

  it("enforces minimum advance booking notice and maximum booking window", () => {
    const nowSameDay = DateTime.fromISO("2026-12-07T10:15:00", {
      zone: hostZone,
    }).toJSDate();

    const noticeResult = calculateAvailableSlots({
      date: targetDate,
      hostTimeZone: hostZone,
      durationMinutes: 30,
      bufferMinutes: 0,
      minAdvanceMinutes: 60, // earliest allowed = 11:15 IST -> 11:30+
      maxAdvanceDays: 30,
      rule: { isEnabled: true, startTime: "09:00", endTime: "12:30" },
      breaks: [],
      isDateMarkedUnavailable: false,
      unavailableDateReason: null,
      existingBookings: [],
      now: nowSameDay,
    });

    assert.deepEqual(
      noticeResult.slots.map((s) => s.hostLocalTime),
      ["11:30", "12:00"],
    );

    const farFutureResult = calculateAvailableSlots({
      date: "2027-02-01",
      hostTimeZone: hostZone,
      durationMinutes: 30,
      bufferMinutes: 0,
      minAdvanceMinutes: 60,
      maxAdvanceDays: 30,
      rule: { isEnabled: true, startTime: "09:00", endTime: "17:00" },
      breaks: [],
      isDateMarkedUnavailable: false,
      unavailableDateReason: null,
      existingBookings: [],
      now: nowSameDay,
    });

    assert.equal(farFutureResult.slots.length, 0);
    assert.match(farFutureResult.unavailableReason ?? "", /30 days/);
  });

  it("returns empty slots when weekday is disabled", () => {
    const result = calculateAvailableSlots({
      date: "2026-12-06", // Sunday
      hostTimeZone: hostZone,
      durationMinutes: 30,
      bufferMinutes: 0,
      minAdvanceMinutes: 0,
      maxAdvanceDays: 30,
      rule: { isEnabled: false, startTime: "09:00", endTime: "17:00" },
      breaks: [],
      isDateMarkedUnavailable: false,
      unavailableDateReason: null,
      existingBookings: [],
      now: nowBeforeTarget,
    });

    assert.equal(result.slots.length, 0);
  });
});
