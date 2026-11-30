import {
  getCachedProfile,
  invalidateAllHostAvailability,
  invalidateProfileCache,
  setCachedProfile,
} from "@/infrastructure/valkey/cache";
import { setSessionCookie, signSessionToken } from "@/modules/auth/session";
import { usersRepository } from "@/modules/users/users.repository";
import type { HostPrivateProfile, HostPublicProfile } from "@/modules/users/users.types";
import {
  updateProfileSchema,
  type UpdateProfileInput,
} from "@/modules/users/users.validation";
import { ConflictError, NotFoundError } from "@/shared/errors/app-error";

export const usersService = {
  async getHostProfile(userId: string): Promise<HostPrivateProfile> {
    const user = await usersRepository.findByUserId(userId);
    if (!user || !user.profile) {
      throw new NotFoundError("Host profile not found");
    }

    return {
      userId: user.id,
      email: user.email,
      fullName: user.profile.fullName,
      username: user.profile.username,
      profileImage: user.profile.profileImage,
      bio: user.profile.bio,
      timeZone: user.profile.timeZone,
      defaultSlotMinutes: user.profile.defaultSlotMinutes,
      bufferMinutes: user.profile.bufferMinutes,
      minAdvanceMinutes: user.profile.minAdvanceMinutes,
      maxAdvanceDays: user.profile.maxAdvanceDays,
    };
  },

  async getPublicProfileByUsername(username: string): Promise<HostPublicProfile> {
    const normalized = username.trim().toLowerCase();
    const cached = await getCachedProfile<HostPublicProfile>(normalized);
    if (cached) {
      return cached;
    }

    const profile = await usersRepository.findPublicByUsername(normalized);
    if (!profile) {
      throw new NotFoundError("Host booking page not found");
    }

    const dto: HostPublicProfile = {
      userId: profile.userId,
      fullName: profile.fullName,
      username: profile.username,
      profileImage: profile.profileImage,
      bio: profile.bio,
      timeZone: profile.timeZone,
      defaultSlotMinutes: profile.defaultSlotMinutes,
      bufferMinutes: profile.bufferMinutes,
      minAdvanceMinutes: profile.minAdvanceMinutes,
      maxAdvanceDays: profile.maxAdvanceDays,
    };

    await setCachedProfile(normalized, dto);
    return dto;
  },

  async updateHostProfile(
    userId: string,
    input: UpdateProfileInput,
  ): Promise<HostPrivateProfile> {
    const data = updateProfileSchema.parse(input);
    const existing = await usersRepository.findByUserId(userId);
    if (!existing || !existing.profile) {
      throw new NotFoundError("Host profile not found");
    }

    if (await usersRepository.isEmailTakenByOther(data.email, userId)) {
      throw new ConflictError("This email address is already in use");
    }

    if (await usersRepository.isUsernameTakenByOther(data.username, userId)) {
      throw new ConflictError("This username is already taken");
    }

    const previousUsername = existing.profile.username;
    const previousTimeZone = existing.profile.timeZone;

    const updated = await usersRepository.updateProfile(userId, data);

    await invalidateProfileCache(previousUsername);
    if (data.username !== previousUsername) {
      await invalidateProfileCache(data.username);
    }
    if (data.timeZone !== previousTimeZone) {
      await invalidateAllHostAvailability(userId);
    }

    // Refresh session cookie if email or username changed
    const token = await signSessionToken({
      userId,
      email: updated.user.email,
      username: updated.username,
    });
    await setSessionCookie(token);

    return {
      userId: updated.userId,
      email: updated.user.email,
      fullName: updated.fullName,
      username: updated.username,
      profileImage: updated.profileImage,
      bio: updated.bio,
      timeZone: updated.timeZone,
      defaultSlotMinutes: updated.defaultSlotMinutes,
      bufferMinutes: updated.bufferMinutes,
      minAdvanceMinutes: updated.minAdvanceMinutes,
      maxAdvanceDays: updated.maxAdvanceDays,
    };
  },
};
