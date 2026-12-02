CREATE TABLE "Entry" (
 "id" TEXT NOT NULL PRIMARY KEY,
 "kind" TEXT NOT NULL,
 "title" TEXT NOT NULL,
 "body" TEXT NOT NULL DEFAULT '',
 "published" BOOLEAN NOT NULL DEFAULT false,
 "characterId" TEXT,
 "updatedAt" DATETIME NOT NULL,
 FOREIGN KEY ("characterId") REFERENCES "Character"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "Entry_kind_published_idx" ON "Entry"("kind","published");
CREATE TABLE "EntryRevision" (
 "id" TEXT NOT NULL PRIMARY KEY,
 "entryId" TEXT NOT NULL,
 "snapshot" TEXT NOT NULL,
 "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY ("entryId") REFERENCES "Entry"("id") ON DELETE CASCADE
);
CREATE INDEX "EntryRevision_entryId_idx" ON "EntryRevision"("entryId");
