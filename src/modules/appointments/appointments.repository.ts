import { getPrisma } from "@/infrastructure/postgres/prisma";

export const appointmentsRepository = {
  async listByHost(hostId: string, onlyActive = false) {
    const prisma = getPrisma();
    return prisma.appointmentType.findMany({
      where: {
        hostId,
        ...(onlyActive ? { isActive: true } : {}),
      },
      orderBy: { createdAt: "asc" },
    });
  },

  async findById(id: string) {
    const prisma = getPrisma();
    return prisma.appointmentType.findUnique({
      where: { id },
    });
  },

  async countBookings(appointmentTypeId: string) {
    const prisma = getPrisma();
    return prisma.booking.count({
      where: { appointmentTypeId },
    });
  },

  async findUniqueSlug(hostId: string, baseSlug: string): Promise<string> {
    const prisma = getPrisma();
    let candidate = baseSlug;
    let suffix = 1;

    while (true) {
      const existing = await prisma.appointmentType.findUnique({
        where: { hostId_slug: { hostId, slug: candidate } },
        select: { id: true },
      });
      if (!existing) return candidate;
      suffix += 1;
      candidate = `${baseSlug}-${suffix}`;
    }
  },

  async create(data: {
    hostId: string;
    title: string;
    slug: string;
    description: string | null;
    durationMinutes: number;
    location: string;
    color: string;
    isActive: boolean;
  }) {
    const prisma = getPrisma();
    return prisma.appointmentType.create({ data });
  },

  async update(
    id: string,
    data: {
      title?: string;
      description?: string | null;
      durationMinutes?: number;
      location?: string;
      color?: string;
      isActive?: boolean;
    },
  ) {
    const prisma = getPrisma();
    return prisma.appointmentType.update({
      where: { id },
      data,
    });
  },

  async delete(id: string) {
    const prisma = getPrisma();
    return prisma.appointmentType.delete({
      where: { id },
    });
  },
};
