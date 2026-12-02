-- 成长体系与松果经济
ALTER TABLE "Visitor" ADD COLUMN "exp" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Visitor" ADD COLUMN "pinecones" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Visitor" ADD COLUMN "examPassedAt" DATETIME;
ALTER TABLE "Visitor" ADD COLUMN "examScore" INTEGER NOT NULL DEFAULT 0;

CREATE TABLE "SignRecord" (
  "visitorId" TEXT NOT NULL,
  "day" TEXT NOT NULL,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("visitorId", "day"),
  CONSTRAINT "SignRecord_visitorId_fkey" FOREIGN KEY ("visitorId") REFERENCES "Visitor" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "SignRecord_day_idx" ON "SignRecord"("day");

CREATE TABLE "Support" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "visitorId" TEXT NOT NULL,
  "characterId" TEXT NOT NULL,
  "kind" TEXT NOT NULL,
  "amount" INTEGER NOT NULL,
  "day" TEXT NOT NULL,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Support_visitorId_fkey" FOREIGN KEY ("visitorId") REFERENCES "Visitor" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "Support_characterId_fkey" FOREIGN KEY ("characterId") REFERENCES "Character" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "Support_characterId_kind_idx" ON "Support"("characterId", "kind");
CREATE INDEX "Support_visitorId_characterId_kind_day_idx" ON "Support"("visitorId", "characterId", "kind", "day");
