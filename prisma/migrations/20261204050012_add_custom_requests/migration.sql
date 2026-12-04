-- CreateTable
CREATE TABLE "CustomRequest" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "requestNo" TEXT NOT NULL,
    "userId" INTEGER,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "city" TEXT NOT NULL,
    "itemType" TEXT NOT NULL,
    "dimensions" TEXT,
    "material" TEXT,
    "finish" TEXT,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "budget" TEXT,
    "description" TEXT NOT NULL,
    "referenceImgs" TEXT NOT NULL DEFAULT '[]',
    "status" TEXT NOT NULL DEFAULT 'NEW',
    "quotedPrice" INTEGER,
    "adminNotes" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "CustomRequest_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "CustomRequest_requestNo_key" ON "CustomRequest"("requestNo");
