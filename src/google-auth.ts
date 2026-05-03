import type { Context, Next } from "hono";

// In-memory token store
const validTokens = new Map<string, { email: string; expiresAt: number }>();
let tokenCounter = 0;

// POST /oauth2/token — exchange service account credentials for access token
// Real Google endpoint: https://oauth2.googleapis.com/token
export async function handleTokenExchange(c: Context) {
  const body = await c.req.parseBody();
  const grantType = body["grant_type"];

  // Google uses JWT bearer grant for service accounts
  if (grantType === "urn:ietf:params:oauth:grant-type:jwt-bearer") {
    const assertion = body["assertion"] as string;
    if (!assertion) {
      return c.json({ error: "invalid_grant", error_description: "Missing assertion" }, 400);
    }

    // Parse the JWT assertion (don't verify signature — it's a mock)
    try {
      const parts = assertion.split(".");
      const payload = JSON.parse(Buffer.from(parts[1], "base64url").toString());
      const email = payload.iss; // service account email

      tokenCounter++;
      const token = `ya29.mock-access-token-${tokenCounter}-${Date.now()}`;
      const expiresIn = 3600;

      validTokens.set(token, {
        email,
        expiresAt: Date.now() + expiresIn * 1000,
      });

      return c.json({
        access_token: token,
        token_type: "Bearer",
        expires_in: expiresIn,
      });
    } catch {
      return c.json({ error: "invalid_grant", error_description: "Invalid JWT assertion" }, 400);
    }
  }

  // Also accept client_credentials for simpler testing
  if (grantType === "client_credentials" || !grantType) {
    tokenCounter++;
    const token = `ya29.mock-access-token-${tokenCounter}-${Date.now()}`;

    validTokens.set(token, {
      email: "mock-service-account@project.iam.gserviceaccount.com",
      expiresAt: Date.now() + 3600 * 1000,
    });

    return c.json({
      access_token: token,
      token_type: "Bearer",
      expires_in: 3600,
    });
  }

  return c.json({ error: "unsupported_grant_type" }, 400);
}

// Middleware: validate Bearer token for Google APIs
export async function validateGoogleAuth(c: Context, next: Next) {
  const authHeader = c.req.header("Authorization");

  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return c.json({
      error: {
        code: 401,
        message: "Request had invalid authentication credentials.",
        status: "UNAUTHENTICATED",
      },
    }, 401);
  }

  const token = authHeader.slice(7);

  // Accept any ya29.* token for easy testing, or check our issued tokens
  if (!token.startsWith("ya29.") && !validTokens.has(token)) {
    return c.json({
      error: {
        code: 401,
        message: "Invalid access token.",
        status: "UNAUTHENTICATED",
      },
    }, 401);
  }

  // Check expiry for tokens we issued
  const tokenData = validTokens.get(token);
  if (tokenData && tokenData.expiresAt < Date.now()) {
    validTokens.delete(token);
    return c.json({
      error: {
        code: 401,
        message: "Access token has expired.",
        status: "UNAUTHENTICATED",
      },
    }, 401);
  }

  return next();
}
