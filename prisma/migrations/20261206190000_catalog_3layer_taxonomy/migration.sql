-- Add 3-layer catalog facet & smart-search columns to Product (non-destructive forward migration)
ALTER TABLE "Product"
  ADD COLUMN IF NOT EXISTS "availability" TEXT NOT NULL DEFAULT 'ready-made',
  ADD COLUMN IF NOT EXISTS "materials" TEXT NOT NULL DEFAULT '[]',
  ADD COLUMN IF NOT EXISTS "colors" TEXT NOT NULL DEFAULT '[]',
  ADD COLUMN IF NOT EXISTS "placement" TEXT NOT NULL DEFAULT '[]',
  ADD COLUMN IF NOT EXISTS "rooms" TEXT NOT NULL DEFAULT '[]',
  ADD COLUMN IF NOT EXISTS "sizeBucket" TEXT NOT NULL DEFAULT 'Medium',
  ADD COLUMN IF NOT EXISTS "searchKeywords" TEXT NOT NULL DEFAULT '[]';

CREATE INDEX IF NOT EXISTS "Product_active_availability_idx" ON "Product"("active", "availability");
CREATE INDEX IF NOT EXISTS "Product_active_sizeBucket_idx" ON "Product"("active", "sizeBucket");
