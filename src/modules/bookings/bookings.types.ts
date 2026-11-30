import type { BookingStatus } from "@prisma/client";

export interface BookingHistoryDto {
  id: string;
  fromStatus: BookingStatus | null;
  toStatus: BookingStatus;
  changedBy: string;
  note: string | null;
  createdAt: string;
}

export interface BookingDto {
  id: string;
  hostId: string;
  appointmentTypeId: string;
  appointmentTypeTitle: string;
  appointmentTypeColor: string;
  appointmentTypeDuration: number;
  appointmentTypeLocation: string;
  hostName: string;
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
  updatedAt: string;
  history?: BookingHistoryDto[];
}

export interface DashboardOverviewDto {
  stats: {
    totalAppointments: number;
    upcomingAppointments: number;
    completedAppointments: number;
    cancelledAppointments: number;
    pendingAppointments: number;
    activeAppointmentTypes: number;
  };
  recentActivity: BookingDto[];
  hostProfile: {
    fullName: string;
    username: string;
    timeZone: string;
  };
}
