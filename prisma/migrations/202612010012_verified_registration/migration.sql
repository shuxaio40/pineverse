-- 注册绑定：QQ 邮箱 / 微信扫码 + 手机号，以及本地模拟验证码
ALTER TABLE "Visitor" ADD COLUMN "qqEmail" TEXT;
ALTER TABLE "Visitor" ADD COLUMN "wechatOpenId" TEXT;
ALTER TABLE "Visitor" ADD COLUMN "phone" TEXT;
ALTER TABLE "Visitor" ADD COLUMN "bindMethod" TEXT NOT NULL DEFAULT '';
CREATE UNIQUE INDEX "Visitor_qqEmail_key" ON "Visitor"("qqEmail");
CREATE UNIQUE INDEX "Visitor_wechatOpenId_key" ON "Visitor"("wechatOpenId");
CREATE UNIQUE INDEX "Visitor_phone_key" ON "Visitor"("phone");

CREATE TABLE "VerifyCode" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "target" TEXT NOT NULL,
  "channel" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "purpose" TEXT NOT NULL,
  "expiresAt" DATETIME NOT NULL,
  "usedAt" DATETIME,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "VerifyCode_target_channel_purpose_idx" ON "VerifyCode"("target", "channel", "purpose");
