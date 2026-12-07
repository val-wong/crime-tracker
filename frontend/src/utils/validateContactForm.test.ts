import { describe, expect, it } from "vitest";

import { validateContactForm } from "./validateContactForm";

const VALID = {
  name: "Jane Doe",
  email: "jane@example.com",
  message: "There is a pin that looks misplaced near the river.",
};

describe("validateContactForm", () => {
  it("accepts a well-formed submission", () => {
    expect(validateContactForm(VALID)).toBeNull();
  });

  it("rejects an empty or whitespace-only name", () => {
    expect(validateContactForm({ ...VALID, name: "" })).toMatch(/enter your name/);
    expect(validateContactForm({ ...VALID, name: "   " })).toMatch(/enter your name/);
  });

  it("rejects a name over 100 characters", () => {
    expect(validateContactForm({ ...VALID, name: "a".repeat(101) })).toMatch(/100 characters/);
  });

  it("accepts a name at exactly the 100 character boundary", () => {
    expect(validateContactForm({ ...VALID, name: "a".repeat(100) })).toBeNull();
  });

  it("rejects an empty email", () => {
    expect(validateContactForm({ ...VALID, email: "" })).toMatch(/enter your email/);
  });

  it("rejects an obviously malformed email", () => {
    expect(validateContactForm({ ...VALID, email: "not-an-email" })).toMatch(/valid email/);
  });

  it("rejects a message under 10 characters", () => {
    expect(validateContactForm({ ...VALID, message: "too short" })).toMatch(/at least 10/);
  });

  it("accepts a message at exactly the 10 character boundary", () => {
    expect(validateContactForm({ ...VALID, message: "0123456789" })).toBeNull();
  });

  it("rejects a message over 5000 characters", () => {
    expect(validateContactForm({ ...VALID, message: "a".repeat(5001) })).toMatch(/5000 characters/);
  });

  it("trims surrounding whitespace before checking length", () => {
    expect(validateContactForm({ ...VALID, name: "  Jane Doe  " })).toBeNull();
    expect(validateContactForm({ ...VALID, message: "   too short   " })).toMatch(/at least 10/);
  });
});
