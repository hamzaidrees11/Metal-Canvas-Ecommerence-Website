-- Server-side idempotency keys (prevent double orders & double card charges on retries/double-clicks)
ALTER TABLE "Order" ADD COLUMN IF NOT EXISTS "idempotencyKey" TEXT;
ALTER TABLE "CustomRequest" ADD COLUMN IF NOT EXISTS "idempotencyKey" TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS "Order_idempotencyKey_key" ON "Order"("idempotencyKey");
CREATE UNIQUE INDEX IF NOT EXISTS "CustomRequest_idempotencyKey_key" ON "CustomRequest"("idempotencyKey");

-- High-traffic query B-Tree indexes for sub-millisecond filtering & sorting at scale
CREATE INDEX IF NOT EXISTS "SavedCard_userId_isDefault_idx" ON "SavedCard"("userId", "isDefault");
CREATE INDEX IF NOT EXISTS "Category_parentId_sortOrder_idx" ON "Category"("parentId", "sortOrder");
CREATE INDEX IF NOT EXISTS "Product_active_categoryId_idx" ON "Product"("active", "categoryId");
CREATE INDEX IF NOT EXISTS "Product_active_featured_idx" ON "Product"("active", "featured");
CREATE INDEX IF NOT EXISTS "Product_active_price_idx" ON "Product"("active", "price");
CREATE INDEX IF NOT EXISTS "Product_active_stock_idx" ON "Product"("active", "stock");
CREATE INDEX IF NOT EXISTS "StockAlert_productId_notified_idx" ON "StockAlert"("productId", "notified");
CREATE INDEX IF NOT EXISTS "Review_productId_approved_createdAt_idx" ON "Review"("productId", "approved", "createdAt");
CREATE INDEX IF NOT EXISTS "Order_userId_createdAt_idx" ON "Order"("userId", "createdAt");
CREATE INDEX IF NOT EXISTS "Order_status_createdAt_idx" ON "Order"("status", "createdAt");
CREATE INDEX IF NOT EXISTS "Order_paymentStatus_idx" ON "Order"("paymentStatus");
CREATE INDEX IF NOT EXISTS "Order_email_idx" ON "Order"("email");
CREATE INDEX IF NOT EXISTS "OrderItem_orderId_idx" ON "OrderItem"("orderId");
CREATE INDEX IF NOT EXISTS "OrderItem_productId_idx" ON "OrderItem"("productId");
CREATE INDEX IF NOT EXISTS "ContactMessage_read_createdAt_idx" ON "ContactMessage"("read", "createdAt");
CREATE INDEX IF NOT EXISTS "CustomRequest_userId_createdAt_idx" ON "CustomRequest"("userId", "createdAt");
CREATE INDEX IF NOT EXISTS "CustomRequest_status_createdAt_idx" ON "CustomRequest"("status", "createdAt");
CREATE INDEX IF NOT EXISTS "CustomRequest_email_idx" ON "CustomRequest"("email");
CREATE INDEX IF NOT EXISTS "CustomRequestMessage_customRequestId_createdAt_idx" ON "CustomRequestMessage"("customRequestId", "createdAt");
