import Link from "next/link";
import {
  ArrowRight,
  CalendarCheck,
  CheckCircle2,
  Clock,
  Globe,
  Layers,
  ShieldCheck,
  Zap,
} from "lucide-react";
import { getSessionFromCookies } from "@/modules/auth/session";

export const dynamic = "force-dynamic";

export default async function LandingPage() {
  const session = await getSessionFromCookies();

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <header className="bg-white/90 backdrop-blur border-b border-slate-200 sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-5 h-16 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-blue-600 text-white flex items-center justify-center font-semibold text-sm">
              S
            </div>
            <span className="font-semibold text-lg tracking-tight">Schedula</span>
          </Link>

          <nav className="flex items-center gap-3">
            <Link
              href="/book/rakshitha"
              className="hidden sm:inline-flex text-sm font-medium text-slate-600 hover:text-slate-900 px-3 py-1.5"
            >
              Demo Booking Page
            </Link>
            {session ? (
              <Link
                href="/dashboard"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 transition-colors"
              >
                Go to Dashboard
                <ArrowRight className="w-4 h-4" />
              </Link>
            ) : (
              <>
                <Link
                  href="/login"
                  className="text-sm font-medium text-slate-700 hover:text-slate-900 px-3 py-2"
                >
                  Sign in
                </Link>
                <Link
                  href="/register"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 transition-colors"
                >
                  Get Started
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </>
            )}
          </nav>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero */}
        <section className="max-w-6xl mx-auto px-5 pt-16 pb-20 lg:pt-24 lg:pb-24">
          <div className="grid lg:grid-cols-12 gap-12 items-center">
            <div className="lg:col-span-7 space-y-6">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-50 border border-blue-200 text-blue-700 text-xs font-medium">
                <span className="w-1.5 h-1.5 rounded-full bg-blue-600" />
                Built with Next.js, Aiven PostgreSQL, Valkey &amp; Kafka
              </div>

              <h1 className="text-4xl sm:text-5xl font-semibold tracking-tight text-slate-900 leading-[1.12]">
                Scheduling without the back-and-forth.
              </h1>

              <p className="text-lg text-slate-600 max-w-xl leading-relaxed">
                Create your personal booking page, define working hours, breaks, and
                buffer rules, and let students, clients, or teammates book verified
                time slots in seconds.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <Link
                  href={session ? "/dashboard" : "/register"}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-lg bg-blue-600 text-white font-medium text-sm hover:bg-blue-700 transition-colors shadow-xs"
                >
                  {session ? "Open Host Dashboard" : "Create your booking link"}
                  <ArrowRight className="w-4 h-4" />
                </Link>
                <Link
                  href="/book/rakshitha"
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-lg bg-white border border-slate-200 text-slate-800 font-medium text-sm hover:bg-slate-100 transition-colors"
                >
                  Try Live Demo (/book/rakshitha)
                </Link>
              </div>

              <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-4 text-xs text-slate-500">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  Zero double-bookings
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  Automatic time-zone conversion
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  Event-driven notifications
                </span>
              </div>
            </div>

            {/* Interactive preview card */}
            <div className="lg:col-span-5">
              <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-5">
                <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full bg-slate-900 text-white flex items-center justify-center font-medium text-sm">
                      CR
                    </div>
                    <div>
                      <p className="font-semibold text-sm text-slate-900">
                        Rakshitha Rajpurohit
                      </p>
                      <p className="text-xs text-slate-500 font-mono">
                        schedula.app/book/rakshitha
                      </p>
                    </div>
                  </div>
                  <span className="text-xs px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 font-medium">
                    Available
                  </span>
                </div>

                <div className="space-y-2.5">
                  {[
                    {
                      title: "Student Mentoring",
                      duration: "30 min",
                      color: "#2563EB",
                      location: "Google Meet",
                    },
                    {
                      title: "Technical Consultation",
                      duration: "45 min",
                      color: "#0D9488",
                      location: "Room 402 / Zoom",
                    },
                    {
                      title: "Project Discussion",
                      duration: "60 min",
                      color: "#7C3AED",
                      location: "Zoom",
                    },
                  ].map((item) => (
                    <div
                      key={item.title}
                      className="flex items-center justify-between p-3 rounded-xl border border-slate-200 bg-slate-50/60"
                    >
                      <div className="flex items-center gap-3">
                        <span
                          className="w-2.5 h-8 rounded-full"
                          style={{ backgroundColor: item.color }}
                        />
                        <div>
                          <p className="text-sm font-medium text-slate-900">
                            {item.title}
                          </p>
                          <p className="text-xs text-slate-500">{item.location}</p>
                        </div>
                      </div>
                      <span className="text-xs font-medium text-slate-700 bg-white border border-slate-200 px-2.5 py-1 rounded-md">
                        {item.duration}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                  <span>Asia/Kolkata (IST)</span>
                  <Link
                    href="/book/rakshitha"
                    className="text-blue-600 font-medium hover:underline inline-flex items-center gap-1"
                  >
                    Open booking flow <ArrowRight className="w-3 h-3" />
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Capabilities */}
        <section className="bg-white border-y border-slate-200 py-16">
          <div className="max-w-6xl mx-auto px-5">
            <div className="max-w-2xl mb-10">
              <h2 className="text-2xl font-semibold tracking-tight text-slate-900">
                Production-grade scheduling architecture
              </h2>
              <p className="text-slate-600 mt-2 text-sm leading-relaxed">
                Designed as a clean modular monolith where every booking is backed by
                transactional integrity, fast caching, and reliable event delivery.
              </p>
            </div>

            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {[
                {
                  icon: Clock,
                  title: "Dynamic Availability Engine",
                  desc: "Computes real-time open slots using working hours, breaks, buffers, unavailable dates, notice windows, and active bookings.",
                },
                {
                  icon: ShieldCheck,
                  title: "Double-Booking Protection",
                  desc: "Combines short-lived Valkey slot locks and idempotency keys with PostgreSQL row locks and exclusion constraints.",
                },
                {
                  icon: Zap,
                  title: "Valkey Speed & Rate Limits",
                  desc: "Sub-millisecond availability and host profile caching with automatic invalidation and public API rate limiting.",
                },
                {
                  icon: Layers,
                  title: "Transactional Outbox + Kafka",
                  desc: "Persists appointment-created and appointment-cancelled events atomically with bookings before publishing to Aiven Kafka.",
                },
                {
                  icon: CalendarCheck,
                  title: "Complete Booking Lifecycle",
                  desc: "Confirm, reschedule, complete, or cancel appointments with full audit history recorded in PostgreSQL.",
                },
                {
                  icon: Globe,
                  title: "Time-Zone Accurate",
                  desc: "Stores canonical UTC timestamps in PostgreSQL while rendering slots cleanly in both host and guest time zones.",
                },
              ].map((feat) => {
                const Icon = feat.icon;
                return (
                  <div
                    key={feat.title}
                    className="p-5 rounded-xl border border-slate-200 bg-slate-50/50 space-y-2.5"
                  >
                    <div className="w-9 h-9 rounded-lg bg-white border border-slate-200 flex items-center justify-center text-blue-600">
                      <Icon className="w-4 h-4" />
                    </div>
                    <h3 className="font-medium text-slate-900 text-sm">{feat.title}</h3>
                    <p className="text-xs text-slate-600 leading-relaxed">{feat.desc}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </main>

      <footer className="bg-slate-50 py-8 px-5">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
          <p>Schedula — Modular Monolith Appointment Scheduling SaaS</p>
          <div className="flex items-center gap-4">
            <Link href="/login" className="hover:text-slate-900">
              Host Login
            </Link>
            <Link href="/register" className="hover:text-slate-900">
              Register
            </Link>
            <Link href="/book/rakshitha" className="hover:text-slate-900">
              Demo Page
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
