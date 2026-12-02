ALTER TABLE "Character" ADD COLUMN "category" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Character" ADD COLUMN "tags" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Character" ADD COLUMN "archived" BOOLEAN NOT NULL DEFAULT false;
CREATE TABLE "CharacterRevision" (
 "id" TEXT NOT NULL PRIMARY KEY,
 "characterId" TEXT NOT NULL,
 "snapshot" TEXT NOT NULL,
 "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY ("characterId") REFERENCES "Character"("id") ON DELETE CASCADE
);
CREATE INDEX "CharacterRevision_characterId_idx" ON "CharacterRevision"("characterId");
