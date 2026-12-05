-- Create CouponRedemption anti-abuse ledger tracking hashed multi-signal fingerprints
CREATE TABLE IF NOT EXISTS "CouponRedemption" (
  "id" SERIAL NOT NULL,
  "couponId" INTEGER NOT NULL,
  "orderId" INTEGER NOT NULL,
  "userId" INTEGER,
  "emailHash" TEXT NOT NULL,
  "phoneHash" TEXT NOT NULL,
  "addressHash" TEXT NOT NULL,
  "deviceHash" TEXT,
  "cardHash" TEXT,
  "ipHash" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "CouponRedemption_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "CouponRedemption_orderId_key" ON "CouponRedemption"("orderId");

CREATE INDEX IF NOT EXISTS "CouponRedemption_couponId_userId_idx" ON "CouponRedemption"("couponId", "userId");
CREATE INDEX IF NOT EXISTS "CouponRedemption_couponId_emailHash_idx" ON "CouponRedemption"("couponId", "emailHash");
CREATE INDEX IF NOT EXISTS "CouponRedemption_couponId_phoneHash_idx" ON "CouponRedemption"("couponId", "phoneHash");
CREATE INDEX IF NOT EXISTS "CouponRedemption_couponId_addressHash_idx" ON "CouponRedemption"("couponId", "addressHash");
CREATE INDEX IF NOT EXISTS "CouponRedemption_couponId_deviceHash_idx" ON "CouponRedemption"("couponId", "deviceHash");
CREATE INDEX IF NOT EXISTS "CouponRedemption_couponId_cardHash_idx" ON "CouponRedemption"("couponId", "cardHash");
CREATE INDEX IF NOT EXISTS "CouponRedemption_couponId_ipHash_createdAt_idx" ON "CouponRedemption"("couponId", "ipHash", "createdAt");

CREATE INDEX IF NOT EXISTS "CouponRedemption_emailHash_idx" ON "CouponRedemption"("emailHash");
CREATE INDEX IF NOT EXISTS "CouponRedemption_phoneHash_idx" ON "CouponRedemption"("phoneHash");
CREATE INDEX IF NOT EXISTS "CouponRedemption_addressHash_idx" ON "CouponRedemption"("addressHash");
CREATE INDEX IF NOT EXISTS "CouponRedemption_deviceHash_idx" ON "CouponRedemption"("deviceHash");
CREATE INDEX IF NOT EXISTS "CouponRedemption_cardHash_idx" ON "CouponRedemption"("cardHash");
CREATE INDEX IF NOT EXISTS "CouponRedemption_ipHash_createdAt_idx" ON "CouponRedemption"("ipHash", "createdAt");

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'CouponRedemption_couponId_fkey') THEN
    ALTER TABLE "CouponRedemption"
      ADD CONSTRAINT "CouponRedemption_couponId_fkey"
      FOREIGN KEY ("couponId") REFERENCES "Coupon"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'CouponRedemption_orderId_fkey') THEN
    ALTER TABLE "CouponRedemption"
      ADD CONSTRAINT "CouponRedemption_orderId_fkey"
      FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
