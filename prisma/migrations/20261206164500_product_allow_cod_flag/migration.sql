-- AlterTable: Control Cash on Delivery (COD) per product (default false = advance payment required)
ALTER TABLE "Product" ADD COLUMN IF NOT EXISTS "allowCod" BOOLEAN NOT NULL DEFAULT false;
