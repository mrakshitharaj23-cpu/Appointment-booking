"use client";

import { CalendarOff, Plus, Save, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { COMMON_TIMEZONES, WEEKDAY_NAMES } from "@/components/constants";

interface AvailabilityRule {
  dayOfWeek: number;
  isEnabled: boolean;
  startTime: string;
  endTime: string;
}

interface AvailabilityBreak {
  id?: string;
  dayOfWeek: number | null;
  label: string;
  startTime: string;
  endTime: string;
}

interface UnavailableDate {
  id: string;
  date: string;
  reason: string | null;
}

export default function AvailabilityPage() {
  const [timeZone, setTimeZone] = useState("UTC");
  const [defaultSlotMinutes, setDefaultSlotMinutes] = useState(30);
  const [bufferMinutes, setBufferMinutes] = useState(10);
  const [minAdvanceMinutes, setMinAdvanceMinutes] = useState(60);
  const [maxAdvanceDays, setMaxAdvanceDays] = useState(30);
  const [rules, setRules] = useState<AvailabilityRule[]>([]);
  const [breaks, setBreaks] = useState<AvailabilityBreak[]>([]);
  const [unavailableDates, setUnavailableDates] = useState<UnavailableDate[]>([]);

  const [newUnavailableDate, setNewUnavailableDate] = useState("");
  const [newUnavailableReason, setNewUnavailableReason] = useState("");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function loadAvailability() {
    try {
      const res = await fetch("/api/availability");
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setError(json.error?.message || "Failed to load availability");
        return;
      }
      const a = json.data.availability;
      setTimeZone(a.timeZone);
      setDefaultSlotMinutes(a.defaultSlotMinutes);
      setBufferMinutes(a.bufferMinutes);
      setMinAdvanceMinutes(a.minAdvanceMinutes);
      setMaxAdvanceDays(a.maxAdvanceDays);
      setRules(a.rules);
      setBreaks(a.breaks);
      setUnavailableDates(a.unavailableDates);
    } catch {
      setError("Network error loading availability");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch("/api/availability");
        const json = await res.json();
        if (!active) return;
        if (!res.ok || !json.ok) {
          setError(json.error?.message || "Failed to load availability");
          return;
        }
        const a = json.data.availability;
        setTimeZone(a.timeZone);
        setDefaultSlotMinutes(a.defaultSlotMinutes);
        setBufferMinutes(a.bufferMinutes);
        setMinAdvanceMinutes(a.minAdvanceMinutes);
        setMaxAdvanceDays(a.maxAdvanceDays);
        setRules(a.rules);
        setBreaks(a.breaks);
        setUnavailableDates(a.unavailableDates);
      } catch {
        if (active) setError("Network error loading availability");
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const tzOptions = COMMON_TIMEZONES.includes(
    timeZone as (typeof COMMON_TIMEZONES)[number],
  )
    ? COMMON_TIMEZONES
    : [timeZone, ...COMMON_TIMEZONES];

  function updateRule(dayOfWeek: number, patch: Partial<AvailabilityRule>) {
    setRules((prev) =>
      prev.map((r) => (r.dayOfWeek === dayOfWeek ? { ...r, ...patch } : r)),
    );
  }

  function addBreak() {
    setBreaks((prev) => [
      ...prev,
      { dayOfWeek: null, label: "Lunch Break", startTime: "13:00", endTime: "14:00" },
    ]);
  }

  function updateBreak(index: number, patch: Partial<AvailabilityBreak>) {
    setBreaks((prev) => prev.map((b, i) => (i === index ? { ...b, ...patch } : b)));
  }

  function removeBreak(index: number) {
    setBreaks((prev) => prev.filter((_, i) => i !== index));
  }

  async function handleSaveConfig(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMessage(null);
    setError(null);

    try {
      const res = await fetch("/api/availability", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          timeZone,
          defaultSlotMinutes: Number(defaultSlotMinutes),
          bufferMinutes: Number(bufferMinutes),
          minAdvanceMinutes: Number(minAdvanceMinutes),
          maxAdvanceDays: Number(maxAdvanceDays),
          rules,
          breaks: breaks.map((b) => ({
            dayOfWeek: b.dayOfWeek,
            label: b.label,
            startTime: b.startTime,
            endTime: b.endTime,
          })),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setError(json.error?.message || "Failed to save availability settings");
        return;
      }
      setMessage("Availability rules saved and Valkey cache refreshed.");
      await loadAvailability();
    } catch {
      setError("Network error saving availability");
    } finally {
      setSaving(false);
    }
  }

  async function handleAddUnavailableDate(e: React.FormEvent) {
    e.preventDefault();
    if (!newUnavailableDate) return;
    setError(null);
    setMessage(null);

    const res = await fetch("/api/availability/unavailable-dates", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        date: newUnavailableDate,
        reason: newUnavailableReason.trim() || null,
      }),
    });
    const json = await res.json();
    if (!res.ok || !json.ok) {
      setError(json.error?.message || "Failed to add unavailable date");
      return;
    }

    setNewUnavailableDate("");
    setNewUnavailableReason("");
    setMessage("Unavailable date added.");
    await loadAvailability();
  }

  async function handleDeleteUnavailableDate(id: string) {
    setError(null);
    const res = await fetch(`/api/availability/unavailable-dates/${id}`, {
      method: "DELETE",
    });
    const json = await res.json();
    if (!res.ok || !json.ok) {
      setError(json.error?.message || "Failed to remove unavailable date");
      return;
    }
    await loadAvailability();
  }

  if (loading) {
    return (
      <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-sm text-slate-500">
        Loading availability configuration...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          Availability
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Set your working hours, break periods, booking buffer, and blocked dates.
        </p>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">
          {error}
        </div>
      )}
      {message && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-700">
          {message}
        </div>
      )}

      <form onSubmit={handleSaveConfig} className="space-y-6">
        {/* Global scheduling parameters */}
        <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-4">
          <h2 className="font-semibold text-sm text-slate-900">
            Time Zone &amp; Booking Limits
          </h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-4">
            <div className="lg:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Host Time Zone
              </label>
              <select
                value={timeZone}
                onChange={(e) => setTimeZone(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
              >
                {tzOptions.map((tz) => (
                  <option key={tz} value={tz}>
                    {tz}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Buffer (min)
              </label>
              <input
                type="number"
                min={0}
                max={120}
                value={bufferMinutes}
                onChange={(e) => setBufferMinutes(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Min Notice (min)
              </label>
              <input
                type="number"
                min={0}
                max={43200}
                value={minAdvanceMinutes}
                onChange={(e) => setMinAdvanceMinutes(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Max Window (days)
              </label>
              <input
                type="number"
                min={1}
                max={365}
                value={maxAdvanceDays}
                onChange={(e) => setMaxAdvanceDays(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </div>
          </div>
        </div>

        {/* Weekly working hours */}
        <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-4">
          <h2 className="font-semibold text-sm text-slate-900">Weekly Working Hours</h2>
          <div className="divide-y divide-slate-100">
            {rules.map((rule) => (
              <div
                key={rule.dayOfWeek}
                className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <label className="inline-flex items-center gap-3 min-w-[150px]">
                  <input
                    type="checkbox"
                    checked={rule.isEnabled}
                    onChange={(e) =>
                      updateRule(rule.dayOfWeek, { isEnabled: e.target.checked })
                    }
                    className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                  />
                  <span className="text-sm font-medium text-slate-800">
                    {WEEKDAY_NAMES[rule.dayOfWeek]}
                  </span>
                </label>

                {rule.isEnabled ? (
                  <div className="flex items-center gap-2">
                    <input
                      type="time"
                      value={rule.startTime}
                      onChange={(e) =>
                        updateRule(rule.dayOfWeek, { startTime: e.target.value })
                      }
                      className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-sm"
                    />
                    <span className="text-xs text-slate-400">to</span>
                    <input
                      type="time"
                      value={rule.endTime}
                      onChange={(e) =>
                        updateRule(rule.dayOfWeek, { endTime: e.target.value })
                      }
                      className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-sm"
                    />
                  </div>
                ) : (
                  <span className="text-xs text-slate-400">Unavailable</span>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Breaks */}
        <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-semibold text-sm text-slate-900">Break Periods</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Recurring daily or weekday-specific breaks excluded from open slots.
              </p>
            </div>
            <button
              type="button"
              onClick={addBreak}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-100"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Break
            </button>
          </div>

          {breaks.length === 0 ? (
            <p className="text-xs text-slate-500">No breaks configured.</p>
          ) : (
            <div className="space-y-3">
              {breaks.map((brk, index) => (
                <div
                  key={index}
                  className="grid sm:grid-cols-12 gap-2.5 items-center p-3 rounded-lg bg-slate-50 border border-slate-200"
                >
                  <input
                    type="text"
                    value={brk.label}
                    onChange={(e) => updateBreak(index, { label: e.target.value })}
                    placeholder="Lunch Break"
                    className="sm:col-span-4 px-2.5 py-1.5 rounded-md border border-slate-300 bg-white text-xs"
                  />
                  <select
                    value={brk.dayOfWeek === null ? "all" : String(brk.dayOfWeek)}
                    onChange={(e) =>
                      updateBreak(index, {
                        dayOfWeek:
                          e.target.value === "all" ? null : Number(e.target.value),
                      })
                    }
                    className="sm:col-span-3 px-2.5 py-1.5 rounded-md border border-slate-300 bg-white text-xs"
                  >
                    <option value="all">Every weekday</option>
                    {WEEKDAY_NAMES.map((name, idx) => (
                      <option key={name} value={idx}>
                        {name}
                      </option>
                    ))}
                  </select>
                  <input
                    type="time"
                    value={brk.startTime}
                    onChange={(e) => updateBreak(index, { startTime: e.target.value })}
                    className="sm:col-span-2 px-2 py-1.5 rounded-md border border-slate-300 bg-white text-xs"
                  />
                  <input
                    type="time"
                    value={brk.endTime}
                    onChange={(e) => updateBreak(index, { endTime: e.target.value })}
                    className="sm:col-span-2 px-2 py-1.5 rounded-md border border-slate-300 bg-white text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => removeBreak(index)}
                    className="sm:col-span-1 p-1.5 text-slate-500 hover:text-rose-600 justify-self-end"
                    title="Remove break"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="pt-2 flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              {saving ? "Saving..." : "Save Availability Settings"}
            </button>
          </div>
        </div>
      </form>

      {/* Unavailable specific dates */}
      <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-4">
        <div className="flex items-center gap-2">
          <CalendarOff className="w-4 h-4 text-slate-500" />
          <h2 className="font-semibold text-sm text-slate-900">
            Date Overrides (Unavailable Dates)
          </h2>
        </div>

        <form onSubmit={handleAddUnavailableDate} className="flex flex-wrap gap-2.5">
          <input
            type="date"
            required
            value={newUnavailableDate}
            onChange={(e) => setNewUnavailableDate(e.target.value)}
            className="px-3 py-2 rounded-lg border border-slate-300 text-sm"
          />
          <input
            type="text"
            value={newUnavailableReason}
            onChange={(e) => setNewUnavailableReason(e.target.value)}
            placeholder="Reason (e.g. Conference, Holiday)"
            className="flex-1 min-w-[200px] px-3 py-2 rounded-lg border border-slate-300 text-sm"
          />
          <button
            type="submit"
            className="px-4 py-2 rounded-lg bg-slate-900 text-white text-sm font-medium hover:bg-slate-800"
          >
            Block Date
          </button>
        </form>

        {unavailableDates.length === 0 ? (
          <p className="text-xs text-slate-500">No blocked dates.</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {unavailableDates.map((d) => (
              <div
                key={d.id}
                className="py-2.5 flex items-center justify-between text-sm"
              >
                <div>
                  <span className="font-mono font-medium text-slate-900">{d.date}</span>
                  {d.reason && (
                    <span className="text-xs text-slate-500 ml-3">{d.reason}</span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => handleDeleteUnavailableDate(d.id)}
                  className="p-1.5 text-slate-500 hover:text-rose-600"
                  title="Remove date block"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
