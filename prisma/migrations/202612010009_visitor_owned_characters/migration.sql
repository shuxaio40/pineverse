/* 访客自己的角色（我的 OC）：ownerId 为空表示站内官方角色 */
ALTER TABLE "Character" ADD COLUMN "ownerId" TEXT REFERENCES "Visitor"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "Character_ownerId_idx" ON "Character"("ownerId");
