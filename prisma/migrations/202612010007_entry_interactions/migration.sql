CREATE TABLE "EntryReaction" (
 "visitorId" TEXT NOT NULL,
 "entryId" TEXT NOT NULL,
 "liked" BOOLEAN NOT NULL DEFAULT false,
 "favorite" BOOLEAN NOT NULL DEFAULT false,
 "rating" INTEGER,
 PRIMARY KEY ("visitorId", "entryId"),
 FOREIGN KEY ("visitorId") REFERENCES "Visitor"("id") ON DELETE CASCADE ON UPDATE CASCADE,
 FOREIGN KEY ("entryId") REFERENCES "Entry"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "EntryReaction_entryId_idx" ON "EntryReaction"("entryId");
CREATE TABLE "EntryComment" (
 "id" TEXT NOT NULL PRIMARY KEY,
 "entryId" TEXT NOT NULL,
 "visitorId" TEXT NOT NULL,
 "body" TEXT NOT NULL,
 "status" TEXT NOT NULL DEFAULT 'pending',
 "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY ("entryId") REFERENCES "Entry"("id") ON DELETE CASCADE ON UPDATE CASCADE,
 FOREIGN KEY ("visitorId") REFERENCES "Visitor"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "EntryComment_entryId_status_createdAt_idx" ON "EntryComment"("entryId","status","createdAt");
