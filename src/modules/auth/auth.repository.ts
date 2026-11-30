import { getPrisma } from "@/infrastructure/postgres/prisma";

const DEFAULT_WEEKDAYS = [1, 2, 3, 4, 5]; // Mon-Fri

export const authRepository = {
  async findUserByEmail(email: string) {
    const prisma = getPrisma();
    return prisma.user.findUnique({
      where: { email },
      include: { profile: true },
    });
  },

  async findUserById(userId: string) {
    const prisma = getPrisma();
    return prisma.user.findUnique({
      where: { id: userId },
      include: { profile: true },
    });
  },

  async findProfileByUsername(username: string) {
    const prisma = getPrisma();
    return prisma.userProfile.findUnique({
      where: { username },
    });
  },

  async createUserWithDefaults(data: {
    email: string;
    passwordHash: string;
    fullName: string;
    username: string;
    timeZone: string;
  }) {
    const prisma = getPrisma();
    return prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email: data.email,
          passwordHash: data.passwordHash,
          profile: {
            create: {
              fullName: data.fullName,
              username: data.username,
              timeZone: data.timeZone,
            },
          },
          availabilityRules: {
            create: [0, 1, 2, 3, 4, 5, 6].map((dayOfWeek) => ({
              dayOfWeek,
              isEnabled: DEFAULT_WEEKDAYS.includes(dayOfWeek),
              startTime: "09:00",
              endTime: "17:00",
            })),
          },
        },
        include: { profile: true },
      });

      return user;
    });
  },
};
