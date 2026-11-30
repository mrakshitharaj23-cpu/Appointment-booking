import { getPrisma } from "@/infrastructure/postgres/prisma";

export const usersRepository = {
  async findByUserId(userId: string) {
    const prisma = getPrisma();
    return prisma.user.findUnique({
      where: { id: userId },
      include: { profile: true },
    });
  },

  async findPublicByUsername(username: string) {
    const prisma = getPrisma();
    return prisma.userProfile.findUnique({
      where: { username: username.toLowerCase() },
    });
  },

  async isEmailTakenByOther(email: string, userId: string) {
    const prisma = getPrisma();
    const found = await prisma.user.findFirst({
      where: { email, NOT: { id: userId } },
      select: { id: true },
    });
    return Boolean(found);
  },

  async isUsernameTakenByOther(username: string, userId: string) {
    const prisma = getPrisma();
    const found = await prisma.userProfile.findFirst({
      where: { username, NOT: { userId } },
      select: { id: true },
    });
    return Boolean(found);
  },

  async updateProfile(
    userId: string,
    data: {
      email: string;
      fullName: string;
      username: string;
      profileImage: string | null;
      bio: string | null;
      timeZone: string;
    },
  ) {
    const prisma = getPrisma();
    return prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: userId },
        data: { email: data.email },
      });

      return tx.userProfile.update({
        where: { userId },
        data: {
          fullName: data.fullName,
          username: data.username,
          profileImage: data.profileImage,
          bio: data.bio,
          timeZone: data.timeZone,
        },
        include: {
          user: { select: { email: true } },
        },
      });
    });
  },
};
