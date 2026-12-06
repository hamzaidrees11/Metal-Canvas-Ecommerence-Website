-- AlterTable: Add 60% mandatory advance & 40% ready-balance milestone columns to CustomRequest
ALTER TABLE "CustomRequest" ADD COLUMN IF NOT EXISTS "readyImage" TEXT;
ALTER TABLE "CustomRequest" ADD COLUMN IF NOT EXISTS "advanceAmount" INTEGER;
ALTER TABLE "CustomRequest" ADD COLUMN IF NOT EXISTS "advancePaymentMethod" TEXT;
ALTER TABLE "CustomRequest" ADD COLUMN IF NOT EXISTS "advancePaymentRef" TEXT;
ALTER TABLE "CustomRequest" ADD COLUMN IF NOT EXISTS "advancePaidAt" TIMESTAMP(3);
ALTER TABLE "CustomRequest" ADD COLUMN IF NOT EXISTS "balanceAmount" INTEGER;
ALTER TABLE "CustomRequest" ADD COLUMN IF NOT EXISTS "balancePaymentMethod" TEXT;
ALTER TABLE "CustomRequest" ADD COLUMN IF NOT EXISTS "balancePaymentRef" TEXT;
ALTER TABLE "CustomRequest" ADD COLUMN IF NOT EXISTS "balancePaidAt" TIMESTAMP(3);
