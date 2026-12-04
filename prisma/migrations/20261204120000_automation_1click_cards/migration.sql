-- AlterTable: User
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "stripeCustomerId" TEXT;

-- AlterTable: Order
ALTER TABLE "Order" ADD COLUMN IF NOT EXISTS "cardBrand" TEXT;
ALTER TABLE "Order" ADD COLUMN IF NOT EXISTS "cardLast4" TEXT;
ALTER TABLE "Order" ADD COLUMN IF NOT EXISTS "paidAt" TIMESTAMP(3);

-- AlterTable: ContactMessage
ALTER TABLE "ContactMessage" ADD COLUMN IF NOT EXISTS "adminReply" TEXT;
ALTER TABLE "ContactMessage" ADD COLUMN IF NOT EXISTS "repliedAt" TIMESTAMP(3);

-- AlterTable: CustomRequest
ALTER TABLE "CustomRequest" ADD COLUMN IF NOT EXISTS "proofImage" TEXT;
ALTER TABLE "CustomRequest" ADD COLUMN IF NOT EXISTS "paymentMethod" TEXT;
ALTER TABLE "CustomRequest" ADD COLUMN IF NOT EXISTS "paymentRef" TEXT;
ALTER TABLE "CustomRequest" ADD COLUMN IF NOT EXISTS "paymentStatus" TEXT NOT NULL DEFAULT 'UNPAID';
ALTER TABLE "CustomRequest" ADD COLUMN IF NOT EXISTS "cardBrand" TEXT;
ALTER TABLE "CustomRequest" ADD COLUMN IF NOT EXISTS "cardLast4" TEXT;
ALTER TABLE "CustomRequest" ADD COLUMN IF NOT EXISTS "paidAmount" INTEGER;
ALTER TABLE "CustomRequest" ADD COLUMN IF NOT EXISTS "paidAt" TIMESTAMP(3);
ALTER TABLE "CustomRequest" ADD COLUMN IF NOT EXISTS "approvedAt" TIMESTAMP(3);
ALTER TABLE "CustomRequest" ADD COLUMN IF NOT EXISTS "courier" TEXT;
ALTER TABLE "CustomRequest" ADD COLUMN IF NOT EXISTS "trackingNo" TEXT;

-- CreateTable: SavedCard
CREATE TABLE IF NOT EXISTS "SavedCard" (
    "id" SERIAL NOT NULL,
    "userId" INTEGER NOT NULL,
    "holderName" TEXT NOT NULL,
    "brand" TEXT NOT NULL,
    "last4" TEXT NOT NULL,
    "expMonth" INTEGER NOT NULL,
    "expYear" INTEGER NOT NULL,
    "fingerprint" TEXT NOT NULL,
    "stripePaymentMethodId" TEXT,
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SavedCard_pkey" PRIMARY KEY ("id")
);

-- CreateTable: StockAlert
CREATE TABLE IF NOT EXISTS "StockAlert" (
    "id" SERIAL NOT NULL,
    "productId" INTEGER NOT NULL,
    "email" TEXT NOT NULL,
    "variantLabel" TEXT,
    "notified" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StockAlert_pkey" PRIMARY KEY ("id")
);

-- CreateTable: CustomRequestMessage
CREATE TABLE IF NOT EXISTS "CustomRequestMessage" (
    "id" SERIAL NOT NULL,
    "customRequestId" INTEGER NOT NULL,
    "senderRole" TEXT NOT NULL,
    "senderName" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "attachmentUrl" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CustomRequestMessage_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "SavedCard_userId_fingerprint_key" ON "SavedCard"("userId", "fingerprint");

-- AddForeignKey
ALTER TABLE "SavedCard" ADD CONSTRAINT "SavedCard_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockAlert" ADD CONSTRAINT "StockAlert_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomRequestMessage" ADD CONSTRAINT "CustomRequestMessage_customRequestId_fkey" FOREIGN KEY ("customRequestId") REFERENCES "CustomRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE;
