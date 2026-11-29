import { describe, expect, it } from "vitest";
import { createSessionToken, verifySessionToken } from "./sessionToken.js";

const secret = "s".repeat(64);
const session = { userId: "5f0c-uuid", sessionVersion: 3 };

describe("token de sesión", () => {
  it("lleva el usuario y su versión de sesión, firmados", () => {
    expect(verifySessionToken(createSessionToken(session, secret), secret)).toEqual(session);
  });

  it("no vale con otro secreto, alterado ni caducado", () => {
    const token = createSessionToken(session, secret);
    expect(verifySessionToken(token, "otro".repeat(16))).toBeNull();
    const tampered = Buffer.from(Buffer.from(token, "base64url").toString().replace("5f0c-uuid", "otro-uuid")).toString("base64url");
    expect(verifySessionToken(tampered, secret)).toBeNull();
    expect(verifySessionToken(createSessionToken(session, secret, 0), secret)).toBeNull();
    expect(verifySessionToken("basura", secret)).toBeNull();
  });
});
