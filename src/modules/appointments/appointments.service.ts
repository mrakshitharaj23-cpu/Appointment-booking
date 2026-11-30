import type { AppointmentType } from "@prisma/client";
import { invalidateAllHostAvailability } from "@/infrastructure/valkey/cache";
import { appointmentsRepository } from "@/modules/appointments/appointments.repository";
import type { AppointmentTypeDto } from "@/modules/appointments/appointments.types";
import {
  createAppointmentTypeSchema,
  updateAppointmentTypeSchema,
  type CreateAppointmentTypeInput,
  type UpdateAppointmentTypeInput,
} from "@/modules/appointments/appointments.validation";
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from "@/shared/errors/app-error";
import { slugify } from "@/shared/validation/common";

function toDto(record: AppointmentType): AppointmentTypeDto {
  return {
    id: record.id,
    hostId: record.hostId,
    title: record.title,
    slug: record.slug,
    description: record.description,
    durationMinutes: record.durationMinutes,
    location: record.location,
    color: record.color,
    isActive: record.isActive,
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
  };
}

export const appointmentsService = {
  async listHostAppointmentTypes(hostId: string): Promise<AppointmentTypeDto[]> {
    const records = await appointmentsRepository.listByHost(hostId, false);
    return records.map(toDto);
  },

  async listPublicAppointmentTypes(hostId: string): Promise<AppointmentTypeDto[]> {
    const records = await appointmentsRepository.listByHost(hostId, true);
    return records.map(toDto);
  },

  async getByIdForHost(hostId: string, appointmentTypeId: string): Promise<AppointmentTypeDto> {
    const existing = await appointmentsRepository.findById(appointmentTypeId);
    if (!existing) {
      throw new NotFoundError("Appointment type not found");
    }
    if (existing.hostId !== hostId) {
      throw new ForbiddenError("You cannot access this appointment type");
    }
    return toDto(existing);
  },

  async getActivePublicAppointmentType(
    hostId: string,
    appointmentTypeId: string,
  ): Promise<AppointmentTypeDto> {
    const existing = await appointmentsRepository.findById(appointmentTypeId);
    if (!existing || existing.hostId !== hostId || !existing.isActive) {
      throw new NotFoundError("Appointment type is unavailable");
    }
    return toDto(existing);
  },

  async createAppointmentType(
    hostId: string,
    input: CreateAppointmentTypeInput,
  ): Promise<AppointmentTypeDto> {
    const data = createAppointmentTypeSchema.parse(input);
    const baseSlug = slugify(data.title);
    const slug = await appointmentsRepository.findUniqueSlug(hostId, baseSlug);

    const created = await appointmentsRepository.create({
      hostId,
      title: data.title,
      slug,
      description: data.description ?? null,
      durationMinutes: data.durationMinutes,
      location: data.location,
      color: data.color,
      isActive: data.isActive,
    });

    await invalidateAllHostAvailability(hostId);
    return toDto(created);
  },

  async updateAppointmentType(
    hostId: string,
    appointmentTypeId: string,
    input: UpdateAppointmentTypeInput,
  ): Promise<AppointmentTypeDto> {
    const data = updateAppointmentTypeSchema.parse(input);
    const existing = await appointmentsRepository.findById(appointmentTypeId);

    if (!existing) {
      throw new NotFoundError("Appointment type not found");
    }
    if (existing.hostId !== hostId) {
      throw new ForbiddenError("You cannot modify another host's appointment type");
    }

    const updated = await appointmentsRepository.update(appointmentTypeId, data);
    await invalidateAllHostAvailability(hostId);
    return toDto(updated);
  },

  async deleteAppointmentType(hostId: string, appointmentTypeId: string): Promise<void> {
    const existing = await appointmentsRepository.findById(appointmentTypeId);
    if (!existing) {
      throw new NotFoundError("Appointment type not found");
    }
    if (existing.hostId !== hostId) {
      throw new ForbiddenError("You cannot delete another host's appointment type");
    }

    const bookingCount = await appointmentsRepository.countBookings(appointmentTypeId);
    if (bookingCount > 0) {
      throw new ConflictError(
        "This appointment type has existing bookings. Deactivate it instead of deleting.",
      );
    }

    await appointmentsRepository.delete(appointmentTypeId);
    await invalidateAllHostAvailability(hostId);
  },
};
