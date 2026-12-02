ALTER TABLE "Character" ADD COLUMN "pinned" BOOLEAN NOT NULL DEFAULT false;
CREATE TABLE "Link" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "fromId" TEXT NOT NULL REFERENCES "Character"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "toId" TEXT NOT NULL REFERENCES "Character"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "label" TEXT NOT NULL,
  "directed" BOOLEAN NOT NULL DEFAULT false
);
INSERT INTO "Link" ("id","fromId","toId","label","directed")
SELECT seed.id, a.id, b.id, seed.label, seed.directed
FROM (
 SELECT 'seed-1' AS id,'oc-02' AS source,'oc-01' AS target,'暗恋' AS label,1 AS directed
 UNION ALL SELECT 'seed-2','oc-04','oc-05','小迷弟',1
 UNION ALL SELECT 'seed-3','oc-18','oc-20','对象',0
 UNION ALL SELECT 'seed-4','oc-11','oc-12','对象',0
 UNION ALL SELECT 'seed-5','oc-06','oc-01','小学同学',0
 UNION ALL SELECT 'seed-6','oc-08','oc-01','弟弟',1
 UNION ALL SELECT 'seed-7','松清','oc-01','姐姐',1
) seed JOIN "Character" a ON a."importKey"=seed.source OR (seed.source='松清' AND a.name='松清')
JOIN "Character" b ON b."importKey"=seed.target
WHERE seed.source<>'松清' OR (SELECT COUNT(*) FROM "Character" WHERE name='松清')=1;

ALTER TABLE "Visitor" ADD COLUMN "bio" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Visitor" ADD COLUMN "discoverable" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Visitor" ADD COLUMN "avatar" BLOB;
ALTER TABLE "Visitor" ADD COLUMN "background" BLOB;
CREATE TABLE "Follow" (
 "fromId" TEXT NOT NULL REFERENCES "Visitor"("id") ON DELETE CASCADE,
 "toId" TEXT NOT NULL REFERENCES "Visitor"("id") ON DELETE CASCADE,
 PRIMARY KEY ("fromId","toId")
);
