CREATE TABLE "ForumLike" (
 "postId" TEXT NOT NULL,
 "visitorId" TEXT NOT NULL,
 "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY ("postId", "visitorId"),
 FOREIGN KEY ("postId") REFERENCES "ForumPost"("id") ON DELETE CASCADE ON UPDATE CASCADE,
 FOREIGN KEY ("visitorId") REFERENCES "Visitor"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "ForumLike_postId_idx" ON "ForumLike"("postId");
CREATE TABLE "Notification" (
 "id" TEXT NOT NULL PRIMARY KEY,
 "visitorId" TEXT NOT NULL,
 "actorId" TEXT,
 "actorName" TEXT NOT NULL DEFAULT '',
 "kind" TEXT NOT NULL,
 "title" TEXT NOT NULL,
 "body" TEXT NOT NULL DEFAULT '',
 "link" TEXT NOT NULL DEFAULT '',
 "read" BOOLEAN NOT NULL DEFAULT false,
 "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY ("visitorId") REFERENCES "Visitor"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "Notification_visitorId_read_createdAt_idx" ON "Notification"("visitorId","read","createdAt");
