-- 论坛回帖：楼中楼（记录回复的是谁）+ 配图
ALTER TABLE "ForumReply" ADD COLUMN "replyToId" TEXT NOT NULL DEFAULT '';
ALTER TABLE "ForumReply" ADD COLUMN "imageIds" TEXT NOT NULL DEFAULT '[]';

-- 私信：引用回复
ALTER TABLE "Message" ADD COLUMN "replyToId" TEXT NOT NULL DEFAULT '';

-- 发现流的评论：能评论、能楼中楼、能带图
CREATE TABLE "FeedComment" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "source" TEXT NOT NULL,
    "targetId" TEXT NOT NULL,
    "authorId" TEXT NOT NULL,
    "replyToId" TEXT NOT NULL DEFAULT '',
    "replyToName" TEXT NOT NULL DEFAULT '',
    "body" TEXT NOT NULL,
    "imageIds" TEXT NOT NULL DEFAULT '[]',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "FeedComment_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "Visitor" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "FeedComment_source_targetId_createdAt_idx" ON "FeedComment"("source", "targetId", "createdAt");
CREATE INDEX "FeedComment_authorId_idx" ON "FeedComment"("authorId");
