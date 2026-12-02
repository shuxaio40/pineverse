CREATE TABLE "Character" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "importKey" TEXT,
  "name" TEXT NOT NULL,
  "summary" TEXT NOT NULL DEFAULT '',
  "biography" TEXT NOT NULL DEFAULT '',
  "publishedAt" DATETIME,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" DATETIME NOT NULL
);
CREATE UNIQUE INDEX "Character_importKey_key" ON "Character"("importKey");
CREATE INDEX "Character_publishedAt_idx" ON "Character"("publishedAt");
CREATE TABLE "Admin" (
  "id" INTEGER NOT NULL PRIMARY KEY CHECK ("id" = 1),
  "passwordHash" TEXT NOT NULL
);
CREATE TABLE "Session" (
  "tokenHash" TEXT NOT NULL PRIMARY KEY,
  "adminId" INTEGER NOT NULL,
  "expiresAt" DATETIME NOT NULL,
  CONSTRAINT "Session_adminId_fkey" FOREIGN KEY ("adminId") REFERENCES "Admin" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
