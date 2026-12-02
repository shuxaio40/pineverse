ALTER TABLE "Visitor" ADD COLUMN "publicFollowing" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Visitor" ADD COLUMN "publicFollowers" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Visitor" ADD COLUMN "publicHistory" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Visitor" ADD COLUMN "sharedHistory" TEXT NOT NULL DEFAULT '[]';
ALTER TABLE "ForumPost" ADD COLUMN "visibility" TEXT NOT NULL DEFAULT 'public';
ALTER TABLE "ForumPost" ADD COLUMN "audienceId" TEXT;
ALTER TABLE "ForumPost" ADD COLUMN "sharedCharacterId" TEXT;
UPDATE "ForumPost" SET "sharedCharacterId" = substr("body", -36)
WHERE "title" LIKE '【角色分享】%' AND substr("body", -48, 12) = '/characters/'
AND EXISTS (SELECT 1 FROM "Character" WHERE "id" = substr("ForumPost"."body", -36));
