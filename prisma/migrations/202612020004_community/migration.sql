ALTER TABLE "Character" ADD COLUMN "otherSchool" BOOLEAN NOT NULL DEFAULT false;
CREATE TABLE "CommunityAction" ("actor" TEXT NOT NULL,"target" TEXT NOT NULL,"kind" TEXT NOT NULL,"value" INTEGER NOT NULL DEFAULT 0,"note" TEXT NOT NULL DEFAULT '',PRIMARY KEY ("actor","target","kind"));
CREATE INDEX "CommunityAction_kind_target_idx" ON "CommunityAction"("kind","target");
CREATE TABLE "SpaceNote" ("id" TEXT NOT NULL PRIMARY KEY,"authorId" TEXT NOT NULL,"body" TEXT NOT NULL,"audience" TEXT NOT NULL,"createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE INDEX "SpaceNote_authorId_createdAt_idx" ON "SpaceNote"("authorId","createdAt");
