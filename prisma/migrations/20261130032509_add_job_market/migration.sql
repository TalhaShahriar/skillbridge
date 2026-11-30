-- CreateEnum
CREATE TYPE "MarketRegion" AS ENUM ('BD', 'GLOBAL');

-- AlterTable
ALTER TABLE "Job" ADD COLUMN     "market" "MarketRegion" NOT NULL DEFAULT 'GLOBAL';

-- CreateIndex
CREATE INDEX "Job_market_idx" ON "Job"("market");
