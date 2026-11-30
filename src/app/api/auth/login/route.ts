import { NextRequest } from "next/server";
import { checkRateLimit } from "@/infrastructure/valkey/rate-limit";
import { authService } from "@/modules/auth/auth.service";
import { RateLimitError } from "@/shared/errors/app-error";
import { handleApiError, okResponse } from "@/shared/utils/api-response";

export async function POST(req: NextRequest) {
  try {
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
    const rl = await checkRateLimit("auth-login", ip, 20, 60);
    if (!rl.allowed) throw new RateLimitError();

    const body = await req.json();
    const user = await authService.login(body);
    return okResponse({ user });
  } catch (err) {
    return handleApiError(err, "POST /api/auth/login");
  }
}
