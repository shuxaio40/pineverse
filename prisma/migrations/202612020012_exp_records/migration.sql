-- 互动经验流水：点赞 / 收藏 / 投果结算经验时写一条，key 唯一用于去重
CREATE TABLE "ExpRecord" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "key" TEXT NOT NULL,
    "visitorId" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "reason" TEXT NOT NULL DEFAULT '',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX "ExpRecord_key_key" ON "ExpRecord"("key");
CREATE INDEX "ExpRecord_visitorId_createdAt_idx" ON "ExpRecord"("visitorId", "createdAt");
