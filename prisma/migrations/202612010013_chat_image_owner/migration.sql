ALTER TABLE "ChatImage" ADD COLUMN "ownerId" TEXT;
CREATE INDEX "Message_imageId_idx" ON "Message"("imageId");
