"use client";

import { CheckCircle2, Copy, ExternalLink, RefreshCw, Server, XCircle } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

interface HealthPayload {
  dependencies: {
    postgres: { connected: boolean; error?: string };
    valkey: { connected: boolean; latencyMs?: number; error?: string };
    kafka: { configured: boolean; error?: string };
    smtp: { configured: boolean };
  };
}

interface NotificationLogItem {
  id: string;
  eventId: string;
  bookingId: string;
  eventType: string;
  recipientEmail: string;
  subject: string;
  status: string;
  attempts: number;
  createdAt: string;
}

export default function SettingsPage() {
  const [username, setUsername] = useState("");
  const [health, setHealth] = useState<HealthPayload | null>(null);
  const [notifications, setNotifications] = useState<NotificationLogItem[]>([]);
  const [copied, setCopied] = useState(false);
  const [loading, setLoading] = useState(true);

  async function loadAll() {
    setLoading(true);
    try {
      const [dashRes, healthRes] = await Promise.all([
        fetch("/api/dashboard"),
        fetch("/api/health"),
      ]);
      const dashJson = await dashRes.json();
      const healthJson = await healthRes.json();

      if (dashRes.ok && dashJson.ok) {
        setUsername(dashJson.data.hostProfile.username);
        setNotifications(dashJson.data.notifications ?? []);
      }
      if (healthJson?.dependencies) {
        setHealth(healthJson);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [dashRes, healthRes] = await Promise.all([
          fetch("/api/dashboard"),
          fetch("/api/health"),
        ]);
        const dashJson = await dashRes.json();
        const healthJson = await healthRes.json();
        if (!active) return;

        if (dashRes.ok && dashJson.ok) {
          setUsername(dashJson.data.hostProfile.username);
          setNotifications(dashJson.data.notifications ?? []);
        }
        if (healthJson?.dependencies) {
          setHealth(healthJson);
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  async function copyBookingUrl() {
    const url = `${window.location.origin}/book/${username}`;
    await navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Settings &amp; Pipeline Status
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Booking link configuration, Aiven connectivity diagnostics, and Kafka notification logs.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadAll()}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-100"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Refresh
        </button>
      </div>

      {/* Shareable Booking Link */}
      <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-3">
        <h2 className="font-semibold text-sm text-slate-900">Public Booking Link</h2>
        <p className="text-xs text-slate-500">
          Share this URL with guests. Update your username from the Profile page.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex-1 min-w-[220px] px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 font-mono text-xs text-slate-800">
            /book/{username || "..."}
          </div>
          <button
            type="button"
            onClick={copyBookingUrl}
            disabled={!username}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-100"
          >
            <Copy className="w-3.5 h-3.5" />
            {copied ? "Copied" : "Copy Full URL"}
          </button>
          {username && (
            <Link
              href={`/book/${username}`}
              target="_blank"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-600 text-white text-xs font-medium hover:bg-blue-700"
            >
              Open Page
              <ExternalLink className="w-3.5 h-3.5" />
            </Link>
          )}
        </div>
      </div>

      {/* Aiven Infrastructure Diagnostics */}
      <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Server className="w-4 h-4 text-slate-500" />
          <h2 className="font-semibold text-sm text-slate-900">
            Aiven Infrastructure Connectivity
          </h2>
        </div>

        {loading || !health ? (
          <p className="text-xs text-slate-500">Checking services...</p>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {[
              {
                name: "Aiven PostgreSQL",
                ok: health.dependencies.postgres.connected,
                detail: health.dependencies.postgres.connected
                  ? "Connected"
                  : health.dependencies.postgres.error || "Not connected",
              },
              {
                name: "Aiven Valkey",
                ok: health.dependencies.valkey.connected,
                detail: health.dependencies.valkey.connected
                  ? `Connected (${health.dependencies.valkey.latencyMs}ms)`
                  : health.dependencies.valkey.error || "Not configured",
              },
              {
                name: "Aiven Kafka",
                ok: health.dependencies.kafka.configured,
                detail: health.dependencies.kafka.configured
                  ? "Configured for Outbox & Worker"
                  : health.dependencies.kafka.error || "Not configured",
              },
              {
                name: "SMTP Mailer",
                ok: health.dependencies.smtp.configured,
                detail: health.dependencies.smtp.configured
                  ? "SMTP Configured"
                  : "Dev Logger Fallback Active",
              },
            ].map((svc) => (
              <div
                key={svc.name}
                className="p-4 rounded-lg border border-slate-200 bg-slate-50/70 space-y-1.5"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-800">{svc.name}</span>
                  {svc.ok ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  ) : (
                    <XCircle className="w-4 h-4 text-amber-500" />
                  )}
                </div>
                <p className="text-[11px] text-slate-600 break-words">{svc.detail}</p>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Recent Notification Logs */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h2 className="font-semibold text-sm text-slate-900">
            Recent Notification Delivery Logs
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Populated asynchronously by <span className="font-mono">workers/notification-worker.ts</span> from Kafka events.
          </p>
        </div>

        {notifications.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-500">
            No notification records yet. Create or cancel a booking with the outbox publisher and notification worker running.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {notifications.map((n) => (
              <div
                key={n.id}
                className="px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
              >
                <div>
                  <p className="font-medium text-slate-900">{n.subject}</p>
                  <p className="text-slate-500">
                    To: {n.recipientEmail} · Event:{" "}
                    <span className="font-mono">{n.eventType}</span>
                  </p>
                </div>
                <span className="self-start sm:self-center px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 font-medium text-[11px]">
                  {n.status}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
