import type { Context, Next } from "hono";

// Validates JWT structure (not signature) — mock server accepts any well-formed JWT
// In production, you'd verify the ES256 signature with the .p8 public key
export async function validateJwt(c: Context, next: Next) {
  const authHeader = c.req.header("Authorization");

  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return c.json(
      { errors: [{ status: "401", code: "NOT_AUTHORIZED", title: "A JSON web token is required in the authorization header." }] },
      401
    );
  }

  const token = authHeader.slice(7);
  const parts = token.split(".");

  if (parts.length !== 3) {
    return c.json(
      { errors: [{ status: "401", code: "NOT_AUTHORIZED", title: "The provided token is invalid." }] },
      401
    );
  }

  try {
    const header = JSON.parse(Buffer.from(parts[0], "base64url").toString());
    const payload = JSON.parse(Buffer.from(parts[1], "base64url").toString());

    // Check required fields
    if (header.alg !== "ES256" || !header.kid || header.typ !== "JWT") {
      return c.json(
        { errors: [{ status: "401", code: "NOT_AUTHORIZED", title: "Invalid JWT header. Required: alg=ES256, kid, typ=JWT." }] },
        401
      );
    }

    if (!payload.iss || payload.aud !== "appstoreconnect-v1" || !payload.exp) {
      return c.json(
        { errors: [{ status: "401", code: "NOT_AUTHORIZED", title: "Invalid JWT payload. Required: iss, aud=appstoreconnect-v1, exp." }] },
        401
      );
    }

    // Check expiration
    const now = Math.floor(Date.now() / 1000);
    if (payload.exp < now) {
      return c.json(
        { errors: [{ status: "401", code: "NOT_AUTHORIZED", title: "The provided token has expired." }] },
        401
      );
    }

    // Attach parsed token to context for downstream use
    c.set("jwtPayload", payload);
    c.set("jwtHeader", header);
  } catch {
    return c.json(
      { errors: [{ status: "401", code: "NOT_AUTHORIZED", title: "Failed to decode JWT." }] },
      401
    );
  }

  return next();
}
