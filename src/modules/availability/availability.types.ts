export interface AvailabilityRuleDto {
  dayOfWeek: number; // 0 (Sunday) .. 6 (Saturday)
  isEnabled: boolean;
  startTime: string; // HH:mm
  endTime: string; // HH:mm
}

export interface AvailabilityBreakDto {
  id: string;
  dayOfWeek: number | null;
  label: string;
  startTime: string;
  endTime: string;
}

export interface UnavailableDateDto {
  id: string;
  date: string; // YYYY-MM-DD
  reason: string | null;
}

export interface AvailabilityConfigDto {
  timeZone: string;
  defaultSlotMinutes: number;
  bufferMinutes: number;
  minAdvanceMinutes: number;
  maxAdvanceDays: number;
  rules: AvailabilityRuleDto[];
  breaks: AvailabilityBreakDto[];
  unavailableDates: UnavailableDateDto[];
}

export interface TimeSlotDto {
  startTime: string; // UTC ISO
  endTime: string; // UTC ISO
  hostLocalTime: string; // HH:mm in host timezone
  hostLocalLabel: string; // e.g. "09:00 AM"
}

export interface CalculatedSlotsResult {
  date: string;
  hostTimeZone: string;
  durationMinutes: number;
  slots: TimeSlotDto[];
  unavailableReason: string | null;
  cacheHit?: boolean;
}
