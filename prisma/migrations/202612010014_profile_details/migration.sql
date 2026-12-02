ALTER TABLE "Visitor" ADD COLUMN "friendAlias" TEXT;
ALTER TABLE "Visitor" ADD COLUMN "gender" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Visitor" ADD COLUMN "region" TEXT NOT NULL DEFAULT '';
CREATE UNIQUE INDEX "Visitor_friendAlias_key" ON "Visitor"("friendAlias");
