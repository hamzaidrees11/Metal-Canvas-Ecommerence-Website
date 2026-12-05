-- Add automatic checkout coupon flags (autoApply & firstOrderOnly) + FREE_SHIPPING support + lookup indexes
ALTER TABLE "Coupon"
  ADD COLUMN IF NOT EXISTS "autoApply" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "firstOrderOnly" BOOLEAN NOT NULL DEFAULT false;

-- Upgrade existing WELCOME10 welcome offer to auto-apply for first-time buyers
UPDATE "Coupon"
SET "autoApply" = true,
    "firstOrderOnly" = true
WHERE "code" = 'WELCOME10';

-- Indexes for fast checkout auto-coupon discovery & first-order eligibility checks
CREATE INDEX IF NOT EXISTS "Coupon_active_autoApply_idx" ON "Coupon"("active", "autoApply");
CREATE INDEX IF NOT EXISTS "Order_phone_idx" ON "Order"("phone");
