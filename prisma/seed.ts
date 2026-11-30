import "dotenv/config";
import { randomUUID } from "node:crypto";
import { BookingStatus, OutboxStatus, PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { DateTime } from "luxon";
import {
  APPOINTMENT_CREATED_TOPIC,
  buildAppointmentCreatedEvent,
} from "../src/events/contracts";

const prisma = new PrismaClient();

async function seed() {
  console.log("Seeding Schedula demo data...");

  const passwordHash = await bcrypt.hash("SchedulaDemo123!", 12);

  const host = await prisma.user.upsert({
    where: { email: "rakshitha@schedula.edu" },
    update: {},
    create: {
      email: "rakshitha@schedula.edu",
      passwordHash,
      profile: {
        create: {
          fullName: "Rakshitha Rajpurohit",
          username: "rakshitha",
          bio: "Professor of Distributed Systems & Cloud Architecture. Book a slot for academic mentoring, thesis reviews, or technical architecture discussions.",
          timeZone: "Asia/Kolkata",
          defaultSlotMinutes: 30,
          bufferMinutes: 10,
          minAdvanceMinutes: 60,
          maxAdvanceDays: 30,
        },
      },
    },
    include: { profile: true },
  });

  // Ensure Mon-Fri 09:00-17:00 rules exist
  for (let day = 0; day <= 6; day++) {
    await prisma.availabilityRule.upsert({
      where: { hostId_dayOfWeek: { hostId: host.id, dayOfWeek: day } },
      update: {},
      create: {
        hostId: host.id,
        dayOfWeek: day,
        isEnabled: day >= 1 && day <= 5,
        startTime: "09:00",
        endTime: "17:00",
      },
    });
  }

  // Ensure lunch break exists
  const existingBreaks = await prisma.availabilityBreak.count({
    where: { hostId: host.id },
  });
  if (existingBreaks === 0) {
    await prisma.availabilityBreak.create({
      data: {
        hostId: host.id,
        dayOfWeek: null,
        label: "Lunch Break",
        startTime: "13:00",
        endTime: "14:00",
      },
    });
  }

  // Appointment types
  const typesData = [
    {
      title: "Student Mentoring",
      slug: "student-mentoring",
      description:
        "1-on-1 academic advising, career guidance, and coursework Q&A.",
      durationMinutes: 30,
      location: "https://meet.google.com/schedula-mentoring",
      color: "#2563EB",
    },
    {
      title: "Technical Consultation",
      slug: "technical-consultation",
      description:
        "Deep-dive architecture review for PostgreSQL, Valkey, and Kafka systems.",
      durationMinutes: 45,
      location: "Room 402, CS Building / Zoom",
      color: "#0D9488",
    },
    {
      title: "Project Discussion",
      slug: "project-discussion",
      description:
        "Comprehensive capstone project milestone review and feedback session.",
      durationMinutes: 60,
      location: "https://zoom.us/j/schedula-capstone",
      color: "#7C3AED",
    },
  ];

  const createdTypes = [];
  for (const t of typesData) {
    const apptType = await prisma.appointmentType.upsert({
      where: { hostId_slug: { hostId: host.id, slug: t.slug } },
      update: {},
      create: {
        hostId: host.id,
        ...t,
        isActive: true,
      },
    });
    createdTypes.push(apptType);
  }

  // Add one unavailable date (14 days from now)
  const holidayDate = DateTime.now()
    .setZone("Asia/Kolkata")
    .plus({ days: 14 })
    .toISODate()!;
  await prisma.unavailableDate.upsert({
    where: { hostId_date: { hostId: host.id, date: holidayDate } },
    update: {},
    create: {
      hostId: host.id,
      date: holidayDate,
      reason: "Faculty Symposium",
    },
  });

  // Create realistic sample bookings if none exist yet
  const existingBookings = await prisma.booking.count({
    where: { hostId: host.id },
  });

  if (existingBookings === 0 && createdTypes.length >= 2) {
    // Find next weekday
    let nextWeekday = DateTime.now().setZone("Asia/Kolkata").plus({ days: 2 }).startOf("day");
    while (nextWeekday.weekday > 5) {
      nextWeekday = nextWeekday.plus({ days: 1 });
    }

    const upcomingStart = nextWeekday.set({ hour: 10, minute: 0 }).toUTC();
    const upcomingEnd = upcomingStart.plus({ minutes: 30 });

    const booking1 = await prisma.booking.create({
      data: {
        hostId: host.id,
        appointmentTypeId: createdTypes[0].id,
        guestName: "Ananya Sharma",
        guestEmail: "ananya.sharma@university.edu",
        guestNotes: "Would like to discuss distributed consensus thesis topic.",
        guestTimeZone: "Asia/Kolkata",
        startTime: upcomingStart.toJSDate(),
        endTime: upcomingEnd.toJSDate(),
        status: BookingStatus.CONFIRMED,
        history: {
          create: {
            fromStatus: null,
            toStatus: BookingStatus.CONFIRMED,
            changedBy: "GUEST",
            note: "Seeded demo booking",
          },
        },
      },
    });

    const eventId = randomUUID();
    const createdEvent = buildAppointmentCreatedEvent(eventId, {
      bookingId: booking1.id,
      hostId: host.id,
      guestEmail: booking1.guestEmail,
      appointmentTypeId: booking1.appointmentTypeId,
      startTime: booking1.startTime.toISOString(),
      endTime: booking1.endTime.toISOString(),
    });

    await prisma.outboxEvent.create({
      data: {
        eventId,
        aggregateType: "BOOKING",
        aggregateId: booking1.id,
        topic: APPOINTMENT_CREATED_TOPIC,
        eventType: createdEvent.eventType,
        eventVersion: createdEvent.eventVersion,
        payload: createdEvent,
        status: OutboxStatus.PUBLISHED,
        publishedAt: new Date(),
      },
    });

    const pastStart = DateTime.now()
      .setZone("Asia/Kolkata")
      .minus({ days: 3 })
      .set({ hour: 15, minute: 0 })
      .toUTC();
    const pastEnd = pastStart.plus({ minutes: 45 });

    await prisma.booking.create({
      data: {
        hostId: host.id,
        appointmentTypeId: createdTypes[1].id,
        guestName: "Rohan Verma",
        guestEmail: "rohan.verma@example.com",
        guestNotes: "Reviewing Aiven Kafka partitioning strategy.",
        guestTimeZone: "Asia/Kolkata",
        startTime: pastStart.toJSDate(),
        endTime: pastEnd.toJSDate(),
        status: BookingStatus.COMPLETED,
        history: {
          createMany: {
            data: [
              {
                fromStatus: null,
                toStatus: BookingStatus.CONFIRMED,
                changedBy: "GUEST",
                note: "Booked online",
              },
              {
                fromStatus: BookingStatus.CONFIRMED,
                toStatus: BookingStatus.COMPLETED,
                changedBy: "HOST",
                note: "Session completed",
              },
            ],
          },
        },
      },
    });
  }

  console.log("Seed complete!");
  console.log("Demo Host Login: rakshitha@schedula.edu / SchedulaDemo123!");
  console.log("Public Booking Page: /book/rakshitha");
}

seed()
  .catch((err) => {
    console.error("Seed error:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
