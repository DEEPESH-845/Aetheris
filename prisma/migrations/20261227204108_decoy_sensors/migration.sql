-- AlterTable
ALTER TABLE "Organization" ADD COLUMN     "alertSlackUrl" TEXT;

-- CreateTable
CREATE TABLE "Sensor" (
    "id" TEXT NOT NULL,
    "orgId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "keyHash" TEXT NOT NULL,
    "keyPrefix" TEXT NOT NULL,
    "lastSeenAt" TIMESTAMP(3),
    "lastAlertAt" TIMESTAMP(3),
    "usageDay" TEXT NOT NULL DEFAULT '',
    "usageCount" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Sensor_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DecoySession" (
    "id" TEXT NOT NULL,
    "orgId" TEXT NOT NULL,
    "sensorId" TEXT NOT NULL,
    "externalId" TEXT NOT NULL,
    "protocol" TEXT NOT NULL,
    "sourceIp" TEXT NOT NULL,
    "loggedIn" BOOLEAN NOT NULL DEFAULT false,
    "startedAt" TIMESTAMP(3) NOT NULL,
    "lastEventAt" TIMESTAMP(3) NOT NULL,
    "endedAt" TIMESTAMP(3),

    CONSTRAINT "DecoySession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DecoyEvent" (
    "id" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "externalId" TEXT NOT NULL,
    "ts" TIMESTAMP(3) NOT NULL,
    "kind" TEXT NOT NULL,
    "data" JSONB NOT NULL,

    CONSTRAINT "DecoyEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Sensor_keyHash_key" ON "Sensor"("keyHash");

-- CreateIndex
CREATE INDEX "Sensor_orgId_idx" ON "Sensor"("orgId");

-- CreateIndex
CREATE INDEX "DecoySession_orgId_startedAt_idx" ON "DecoySession"("orgId", "startedAt");

-- CreateIndex
CREATE UNIQUE INDEX "DecoySession_sensorId_externalId_key" ON "DecoySession"("sensorId", "externalId");

-- CreateIndex
CREATE INDEX "DecoyEvent_sessionId_ts_idx" ON "DecoyEvent"("sessionId", "ts");

-- CreateIndex
CREATE UNIQUE INDEX "DecoyEvent_sessionId_externalId_key" ON "DecoyEvent"("sessionId", "externalId");

-- AddForeignKey
ALTER TABLE "Sensor" ADD CONSTRAINT "Sensor_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DecoySession" ADD CONSTRAINT "DecoySession_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DecoySession" ADD CONSTRAINT "DecoySession_sensorId_fkey" FOREIGN KEY ("sensorId") REFERENCES "Sensor"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DecoyEvent" ADD CONSTRAINT "DecoyEvent_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "DecoySession"("id") ON DELETE CASCADE ON UPDATE CASCADE;
