BEGIN;

ALTER TABLE "User"
  ADD COLUMN "passwordHash" TEXT;

CREATE TABLE "AuthRefreshToken" (
  "id" SERIAL PRIMARY KEY,
  "userId" INTEGER NOT NULL REFERENCES "User"("id") ON DELETE CASCADE,
  "tokenHash" TEXT NOT NULL UNIQUE,
  "expiresAt" TIMESTAMPTZ(3) NOT NULL,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "revokedAt" TIMESTAMPTZ(3)
);

CREATE INDEX "AuthRefreshToken_userId_idx" ON "AuthRefreshToken"("userId");

COMMIT;