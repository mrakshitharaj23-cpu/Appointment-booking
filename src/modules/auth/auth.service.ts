import bcrypt from "bcryptjs";
import { authRepository } from "@/modules/auth/auth.repository";
import type { AuthUserResponse } from "@/modules/auth/auth.types";
import {
  loginSchema,
  registerSchema,
  type LoginInput,
  type RegisterInput,
} from "@/modules/auth/auth.validation";
import {
  clearSessionCookie,
  setSessionCookie,
  signSessionToken,
} from "@/modules/auth/session";
import { ConflictError, NotFoundError, UnauthorizedError } from "@/shared/errors/app-error";
import { logger } from "@/shared/utils/logger";

const BCRYPT_ROUNDS = 12;

export const authService = {
  async register(input: RegisterInput): Promise<AuthUserResponse> {
    const data = registerSchema.parse(input);

    const existingEmail = await authRepository.findUserByEmail(data.email);
    if (existingEmail) {
      throw new ConflictError("An account with this email already exists");
    }

    const existingUsername = await authRepository.findProfileByUsername(data.username);
    if (existingUsername) {
      throw new ConflictError("This public booking username is already taken");
    }

    const passwordHash = await bcrypt.hash(data.password, BCRYPT_ROUNDS);
    const user = await authRepository.createUserWithDefaults({
      email: data.email,
      passwordHash,
      fullName: data.fullName,
      username: data.username,
      timeZone: data.timeZone,
    });

    if (!user.profile) {
      throw new Error("Profile creation failed unexpectedly");
    }

    const token = await signSessionToken({
      userId: user.id,
      email: user.email,
      username: user.profile.username,
    });
    await setSessionCookie(token);

    logger.info("Registered new host user", {
      service: "auth-service",
      userId: user.id,
      username: user.profile.username,
    });

    return {
      id: user.id,
      email: user.email,
      profile: {
        fullName: user.profile.fullName,
        username: user.profile.username,
        profileImage: user.profile.profileImage,
        bio: user.profile.bio,
        timeZone: user.profile.timeZone,
      },
    };
  },

  async login(input: LoginInput): Promise<AuthUserResponse> {
    const data = loginSchema.parse(input);
    const user = await authRepository.findUserByEmail(data.email);

    if (!user || !user.profile) {
      throw new UnauthorizedError("Invalid email or password");
    }

    const valid = await bcrypt.compare(data.password, user.passwordHash);
    if (!valid) {
      throw new UnauthorizedError("Invalid email or password");
    }

    const token = await signSessionToken({
      userId: user.id,
      email: user.email,
      username: user.profile.username,
    });
    await setSessionCookie(token);

    logger.info("Host user logged in", {
      service: "auth-service",
      userId: user.id,
    });

    return {
      id: user.id,
      email: user.email,
      profile: {
        fullName: user.profile.fullName,
        username: user.profile.username,
        profileImage: user.profile.profileImage,
        bio: user.profile.bio,
        timeZone: user.profile.timeZone,
      },
    };
  },

  async logout(): Promise<void> {
    await clearSessionCookie();
  },

  async getAuthenticatedUser(userId: string): Promise<AuthUserResponse> {
    const user = await authRepository.findUserById(userId);
    if (!user || !user.profile) {
      throw new NotFoundError("User account not found");
    }
    return {
      id: user.id,
      email: user.email,
      profile: {
        fullName: user.profile.fullName,
        username: user.profile.username,
        profileImage: user.profile.profileImage,
        bio: user.profile.bio,
        timeZone: user.profile.timeZone,
      },
    };
  },
};
