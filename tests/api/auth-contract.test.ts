import { describe, expect, it } from "vitest";
import { registerOwnerSchema, signInSchema } from "@/modules/identity-access/validation/auth.schemas";
import { AppError, safeErrorMessage } from "@/shared/errors";

describe("authentication boundary contracts", () => {
  it("normalizes owner email before calling Supabase Auth", () => {
    expect(registerOwnerSchema.parse({ email: "  OWNER@Example.com ", password: "correct-horse" }).email).toBe("owner@example.com");
  });

  it("rejects malformed or oversized sign-in input", () => {
    expect(signInSchema.safeParse({ email: "bad", password: "x" }).success).toBe(false);
    expect(signInSchema.safeParse({ email: "owner@example.com", password: "x".repeat(129) }).success).toBe(false);
  });

  it("maps unknown infrastructure errors to a non-sensitive message", () => {
    expect(safeErrorMessage(new Error("secret database detail"))).not.toContain("secret");
    expect(new AppError("forbidden", "No access.", 403).status).toBe(403);
  });
});
