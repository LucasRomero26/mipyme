import { createRemoteJWKSet, errors, jwtVerify } from "jose";

const keysByBackend = new Map<string, ReturnType<typeof createRemoteJWKSet>>();

function keysOf(backendUrl: string) {
  let keys = keysByBackend.get(backendUrl);
  if (!keys) {
    keys = createRemoteJWKSet(new URL("/auth/jwks", backendUrl));
    keysByBackend.set(backendUrl, keys);
  }
  return keys;
}

const NOT_A_VALID_TOKEN = [
  errors.JWSInvalid,
  errors.JWTInvalid,
  errors.JWTExpired,
  errors.JWTClaimValidationFailed,
  errors.JWSSignatureVerificationFailed,
  errors.JWKSNoMatchingKey,
  errors.JOSEAlgNotAllowed,
];

// The account a request comes from, by the token its browser got from the backend at sign-in; null without a valid
// one. Failing to fetch the backend's keys rejects: it says nothing about the token.
export async function callerId(request: Request, backendUrl: string): Promise<string | null> {
  const token = request.headers.get("authorization")?.match(/^Bearer (\S+)$/)?.[1];
  if (!token) return null;
  const backend = new URL(backendUrl).origin;
  try {
    const { payload } = await jwtVerify(token, keysOf(backendUrl), {
      issuer: backend,
      audience: backend,
      algorithms: ["ES256"],
    });
    return payload.sub ?? null;
  } catch (error) {
    if (NOT_A_VALID_TOKEN.some((invalid) => error instanceof invalid)) return null;
    throw error;
  }
}
