import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { availabilityCacheKey, profileCacheKey } from "../src/infrastructure/valkey/cache";
import { idempotencyCacheKey } from "../src/infrastructure/valkey/idempotency";
import { acquireSlotLock, releaseSlotLock, slotLockKey } from "../src/infrastructure/valkey/lock";
import { checkRateLimit } from "../src/infrastructure/valkey/rate-limit";
import { registerSchema } from "../src/modules/auth/auth.validation";
import { createPublicBookingSchema } from "../src/modules/bookings/bookings.validation";
import { sanitizeText, slugify } from "../src/shared/validation/common";

describe("Valkey Key Conventions & Validation Rules", () => {
  it("generates consistent Valkey keys", () => {
    assert.equal(
      availabilityCacheKey("123", "2026-12-01"),
      "availability:host:123:2026-12-01",
    );
    assert.equal(
      slotLockKey("123", "2026-12-01", "10:00"),
      "lock:host123:2026-12-01:10:00",
    );
    assert.equal(profileCacheKey("Rakshitha"), "profile:username:rakshitha");
    assert.equal(
      idempotencyCacheKey("123", "req-abc"),
      "idempotency:booking:123:req-abc",
    );
  });

  it("degrades safely when VALKEY_URL is not configured", async () => {
    const prev = process.env.VALKEY_URL;
    delete process.env.VALKEY_URL;
    try {
      const lock = await acquireSlotLock("host1", "2026-12-01", "10:00");
      assert.equal(lock.acquired, true);
      assert.equal(lock.enforced, false);
      await releaseSlotLock(lock);

      const rl = await checkRateLimit("public-bookings", "127.0.0.1", 20, 60);
      assert.equal(rl.allowed, true);
    } finally {
      if (prev) process.env.VALKEY_URL = prev;
    }
  });

  it("sanitizes inputs and enforces reserved usernames", () => {
    assert.equal(sanitizeText("  <script>Rakshitha</script>  "), "scriptRakshitha/script");
    assert.equal(slugify("Student Mentoring — 30 min"), "student-mentoring-30-min");

    const reserved = registerSchema.safeParse({
      fullName: "Admin User",
      email: "admin@example.com",
      username: "dashboard",
      password: "Password123!",
    });
    assert.equal(reserved.success, false);

    const validBooking = createPublicBookingSchema.safeParse({
      username: "rakshitha",
      appointmentTypeId: "type-1",
      startTime: "2026-12-07T04:30:00.000Z",
      guestName: "Ananya Sharma",
      guestEmail: "ananya@university.edu",
      guestTimeZone: "Asia/Kolkata",
    });
    assert.equal(validBooking.success, true);
  });
});
