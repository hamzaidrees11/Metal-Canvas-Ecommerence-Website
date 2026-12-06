-- CreateIndex
CREATE INDEX IF NOT EXISTS "Product_active_createdAt_idx" ON "Product"("active", "createdAt");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "Review_approved_rating_createdAt_idx" ON "Review"("approved", "rating", "createdAt");
