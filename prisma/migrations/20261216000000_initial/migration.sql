-- CreateTable
CREATE TABLE "users" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'SUPERVISOR',
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "farms" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "location" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "sheds" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "farmId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "capacityBirds" INTEGER NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "sheds_farmId_fkey" FOREIGN KEY ("farmId") REFERENCES "farms" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "flocks" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "shedId" TEXT NOT NULL,
    "type" TEXT NOT NULL DEFAULT 'LAYER',
    "batchCode" TEXT NOT NULL,
    "startDate" DATETIME NOT NULL,
    "initialBirds" INTEGER NOT NULL,
    "currentBirds" INTEGER NOT NULL,
    "ageWeeksAtStart" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "flocks_shedId_fkey" FOREIGN KEY ("shedId") REFERENCES "sheds" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "daily_reports" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "shedId" TEXT NOT NULL,
    "flockId" TEXT NOT NULL,
    "date" DATETIME NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "openingBirds" INTEGER NOT NULL,
    "mortality" INTEGER NOT NULL,
    "closingBirds" INTEGER NOT NULL,
    "eggsCollected" INTEGER NOT NULL,
    "eggsDamaged" INTEGER NOT NULL,
    "feedUsedKg" REAL NOT NULL,
    "waterLitres" REAL,
    "note" TEXT,
    "enteredById" TEXT NOT NULL,
    "submittedAt" DATETIME,
    "lockedById" TEXT,
    "lockedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "daily_reports_shedId_fkey" FOREIGN KEY ("shedId") REFERENCES "sheds" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "daily_reports_flockId_fkey" FOREIGN KEY ("flockId") REFERENCES "flocks" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "daily_reports_enteredById_fkey" FOREIGN KEY ("enteredById") REFERENCES "users" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "daily_reports_lockedById_fkey" FOREIGN KEY ("lockedById") REFERENCES "users" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "feed_items" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "farmId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "unit" TEXT NOT NULL DEFAULT 'kg',
    "currentStockKg" REAL NOT NULL DEFAULT 0,
    "reorderThresholdDays" INTEGER NOT NULL DEFAULT 7,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "feed_items_farmId_fkey" FOREIGN KEY ("farmId") REFERENCES "farms" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "feed_receipts" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "feedItemId" TEXT NOT NULL,
    "date" DATETIME NOT NULL,
    "partyName" TEXT NOT NULL,
    "vehicleNo" TEXT,
    "qtyKg" REAL NOT NULL,
    "totalCostInr" REAL,
    "enteredById" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "feed_receipts_feedItemId_fkey" FOREIGN KEY ("feedItemId") REFERENCES "feed_items" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "feed_receipts_enteredById_fkey" FOREIGN KEY ("enteredById") REFERENCES "users" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "parties" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "farmId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "phone" TEXT,
    "openingOutstandingInr" REAL NOT NULL DEFAULT 0,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "parties_farmId_fkey" FOREIGN KEY ("farmId") REFERENCES "farms" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "sales" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "farmId" TEXT NOT NULL,
    "date" DATETIME NOT NULL,
    "partyId" TEXT NOT NULL,
    "vehicleNo" TEXT,
    "eggsStandard" INTEGER NOT NULL DEFAULT 0,
    "eggsJumbo" INTEGER NOT NULL DEFAULT 0,
    "eggsSmall" INTEGER NOT NULL DEFAULT 0,
    "eggsDamaged" INTEGER NOT NULL DEFAULT 0,
    "totalEggs" INTEGER NOT NULL DEFAULT 0,
    "priceStatus" TEXT NOT NULL DEFAULT 'PENDING',
    "ratePerEggInr" REAL,
    "totalAmountInr" REAL,
    "enteredById" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "sales_farmId_fkey" FOREIGN KEY ("farmId") REFERENCES "farms" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "sales_partyId_fkey" FOREIGN KEY ("partyId") REFERENCES "parties" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "sales_enteredById_fkey" FOREIGN KEY ("enteredById") REFERENCES "users" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "payments" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "saleId" TEXT,
    "partyId" TEXT NOT NULL,
    "date" DATETIME NOT NULL,
    "amountInr" REAL NOT NULL,
    "mode" TEXT NOT NULL,
    "note" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "payments_saleId_fkey" FOREIGN KEY ("saleId") REFERENCES "sales" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "payments_partyId_fkey" FOREIGN KEY ("partyId") REFERENCES "parties" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "alerts" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "farmId" TEXT NOT NULL,
    "shedId" TEXT,
    "date" DATETIME NOT NULL,
    "type" TEXT NOT NULL,
    "severity" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "acknowledgedById" TEXT,
    "acknowledgedAt" DATETIME,
    "ackNote" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "alerts_farmId_fkey" FOREIGN KEY ("farmId") REFERENCES "farms" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "alerts_shedId_fkey" FOREIGN KEY ("shedId") REFERENCES "sheds" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "alerts_acknowledgedById_fkey" FOREIGN KEY ("acknowledgedById") REFERENCES "users" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "audit_logs" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "entity" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "beforeJson" TEXT,
    "afterJson" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "audit_logs_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "users_phone_key" ON "users"("phone");

-- CreateIndex
CREATE INDEX "users_phone_idx" ON "users"("phone");

-- CreateIndex
CREATE INDEX "sheds_farmId_idx" ON "sheds"("farmId");

-- CreateIndex
CREATE UNIQUE INDEX "sheds_farmId_name_key" ON "sheds"("farmId", "name");

-- CreateIndex
CREATE INDEX "flocks_shedId_idx" ON "flocks"("shedId");

-- CreateIndex
CREATE INDEX "flocks_status_idx" ON "flocks"("status");

-- CreateIndex
CREATE UNIQUE INDEX "flocks_shedId_batchCode_key" ON "flocks"("shedId", "batchCode");

-- CreateIndex
CREATE INDEX "daily_reports_shedId_date_idx" ON "daily_reports"("shedId", "date");

-- CreateIndex
CREATE INDEX "daily_reports_flockId_idx" ON "daily_reports"("flockId");

-- CreateIndex
CREATE INDEX "daily_reports_status_idx" ON "daily_reports"("status");

-- CreateIndex
CREATE UNIQUE INDEX "daily_reports_shedId_date_key" ON "daily_reports"("shedId", "date");

-- CreateIndex
CREATE INDEX "feed_items_farmId_idx" ON "feed_items"("farmId");

-- CreateIndex
CREATE UNIQUE INDEX "feed_items_farmId_name_key" ON "feed_items"("farmId", "name");

-- CreateIndex
CREATE INDEX "feed_receipts_feedItemId_idx" ON "feed_receipts"("feedItemId");

-- CreateIndex
CREATE INDEX "feed_receipts_date_idx" ON "feed_receipts"("date");

-- CreateIndex
CREATE INDEX "parties_farmId_idx" ON "parties"("farmId");

-- CreateIndex
CREATE INDEX "parties_type_idx" ON "parties"("type");

-- CreateIndex
CREATE UNIQUE INDEX "parties_farmId_name_key" ON "parties"("farmId", "name");

-- CreateIndex
CREATE INDEX "sales_farmId_idx" ON "sales"("farmId");

-- CreateIndex
CREATE INDEX "sales_partyId_idx" ON "sales"("partyId");

-- CreateIndex
CREATE INDEX "sales_date_idx" ON "sales"("date");

-- CreateIndex
CREATE INDEX "sales_priceStatus_idx" ON "sales"("priceStatus");

-- CreateIndex
CREATE INDEX "payments_saleId_idx" ON "payments"("saleId");

-- CreateIndex
CREATE INDEX "payments_partyId_idx" ON "payments"("partyId");

-- CreateIndex
CREATE INDEX "payments_date_idx" ON "payments"("date");

-- CreateIndex
CREATE INDEX "alerts_farmId_idx" ON "alerts"("farmId");

-- CreateIndex
CREATE INDEX "alerts_shedId_idx" ON "alerts"("shedId");

-- CreateIndex
CREATE INDEX "alerts_date_idx" ON "alerts"("date");

-- CreateIndex
CREATE INDEX "alerts_status_idx" ON "alerts"("status");

-- CreateIndex
CREATE INDEX "alerts_type_idx" ON "alerts"("type");

-- CreateIndex
CREATE INDEX "audit_logs_userId_idx" ON "audit_logs"("userId");

-- CreateIndex
CREATE INDEX "audit_logs_entity_entityId_idx" ON "audit_logs"("entity", "entityId");

-- CreateIndex
CREATE INDEX "audit_logs_createdAt_idx" ON "audit_logs"("createdAt");
