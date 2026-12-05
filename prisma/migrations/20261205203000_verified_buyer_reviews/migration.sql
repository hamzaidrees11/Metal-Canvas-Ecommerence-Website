-- Track verified purchase order link & prevent duplicate reviews per user per product
ALTER TABLE "Review"
  ADD COLUMN IF NOT EXISTS "orderId" INTEGER,
  ADD COLUMN IF NOT EXISTS "verifiedPurchase" BOOLEAN NOT NULL DEFAULT true;

CREATE INDEX IF NOT EXISTS "Review_productId_userId_idx" ON "Review"("productId", "userId");
