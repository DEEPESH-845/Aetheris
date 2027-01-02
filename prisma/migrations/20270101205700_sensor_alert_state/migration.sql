-- AlterTable
ALTER TABLE "DecoySession" ADD COLUMN     "alertedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "Sensor" ADD COLUMN     "limitAlertDay" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "offlineAlertAt" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "DecoySession_sensorId_alertedAt_idx" ON "DecoySession"("sensorId", "alertedAt");

-- CreateIndex
CREATE INDEX "DecoySession_endedAt_lastEventAt_idx" ON "DecoySession"("endedAt", "lastEventAt");
