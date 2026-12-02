-- 角色：原画师
ALTER TABLE "Character" ADD COLUMN "artist" TEXT NOT NULL DEFAULT '';

-- 空间动态：配图 + 点赞 + 评论
ALTER TABLE "SpaceNote" ADD COLUMN "imageIds" TEXT NOT NULL DEFAULT '[]';

CREATE TABLE "SpaceLike" (
  "noteId" TEXT NOT NULL,
  "visitorId" TEXT NOT NULL,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("noteId", "visitorId"),
  CONSTRAINT "SpaceLike_noteId_fkey" FOREIGN KEY ("noteId") REFERENCES "SpaceNote" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "SpaceLike_visitorId_fkey" FOREIGN KEY ("visitorId") REFERENCES "Visitor" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "SpaceLike_noteId_idx" ON "SpaceLike"("noteId");

CREATE TABLE "SpaceReply" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "noteId" TEXT NOT NULL,
  "visitorId" TEXT NOT NULL,
  "body" TEXT NOT NULL,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "SpaceReply_noteId_fkey" FOREIGN KEY ("noteId") REFERENCES "SpaceNote" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "SpaceReply_visitorId_fkey" FOREIGN KEY ("visitorId") REFERENCES "Visitor" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "SpaceReply_noteId_createdAt_idx" ON "SpaceReply"("noteId", "createdAt");
