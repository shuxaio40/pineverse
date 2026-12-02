-- 条目增加创建时间：故事模块可以按发布时间（最新 / 最早）排序。
-- SQLite 的 ADD COLUMN 不能带 CURRENT_TIMESTAMP 默认值，所以整表重建一次。
PRAGMA foreign_keys=OFF;

CREATE TABLE "new_Entry" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "kind" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL DEFAULT '',
    "published" BOOLEAN NOT NULL DEFAULT false,
    "characterId" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Entry_characterId_fkey" FOREIGN KEY ("characterId") REFERENCES "Character" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- 老数据没有创建时间，用最后更新时间兜底，排序才不会清一色同一秒
INSERT INTO "new_Entry" ("id", "kind", "title", "body", "published", "characterId", "createdAt", "updatedAt")
SELECT "id", "kind", "title", "body", "published", "characterId", "updatedAt", "updatedAt" FROM "Entry";

DROP TABLE "Entry";
ALTER TABLE "new_Entry" RENAME TO "Entry";
CREATE INDEX "Entry_kind_published_idx" ON "Entry"("kind", "published");

PRAGMA foreign_keys=ON;
