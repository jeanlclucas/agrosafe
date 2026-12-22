-- CreateEnum
CREATE TYPE "Role" AS ENUM ('ADMIN', 'MANAGER', 'OPERATOR');

-- CreateEnum
CREATE TYPE "PersonType" AS ENUM ('EMPLOYEE', 'VISITOR', 'CONTRACTOR', 'DRIVER');

-- CreateEnum
CREATE TYPE "Decision" AS ENUM ('ALLOWED', 'BLOCKED', 'OVERRIDDEN');

-- CreateEnum
CREATE TYPE "BlockSubject" AS ENUM ('PERSON', 'VEHICLE');

-- CreateEnum
CREATE TYPE "BlockReason" AS ENUM ('DOWNTIME_ACTIVE', 'EXIT_NOT_RECORDED');

-- CreateTable
CREATE TABLE "User" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "role" "Role" NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Session" (
    "tokenHash" TEXT NOT NULL,
    "userId" UUID NOT NULL,
    "expiresAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Session_pkey" PRIMARY KEY ("tokenHash")
);

-- CreateTable
CREATE TABLE "Company" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "cnpj" TEXT NOT NULL,
    "phone" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "Company_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Farm" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "city" TEXT NOT NULL,
    "state" CHAR(2) NOT NULL,
    "downtimeHours" INTEGER NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "Farm_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Person" (
    "id" UUID NOT NULL,
    "fullName" TEXT NOT NULL,
    "cpf" TEXT NOT NULL,
    "type" "PersonType" NOT NULL,
    "jobTitle" TEXT,
    "phone" TEXT,
    "companyId" UUID,
    "homeFarmId" UUID,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Person_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Vehicle" (
    "id" UUID NOT NULL,
    "plate" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "companyId" UUID,
    "active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "Vehicle_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LgpdConsent" (
    "id" UUID NOT NULL,
    "personId" UUID NOT NULL,
    "recordedById" UUID NOT NULL,
    "version" TEXT NOT NULL,
    "acceptedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revokedAt" TIMESTAMPTZ(3),

    CONSTRAINT "LgpdConsent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AccessAttempt" (
    "id" UUID NOT NULL,
    "farmId" UUID NOT NULL,
    "personId" UUID NOT NULL,
    "vehicleId" UUID,
    "operatorId" UUID NOT NULL,
    "decision" "Decision" NOT NULL,
    "justification" TEXT,
    "attemptedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "AccessAttempt_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AccessBlock" (
    "id" UUID NOT NULL,
    "attemptId" UUID NOT NULL,
    "subject" "BlockSubject" NOT NULL,
    "reason" "BlockReason" NOT NULL,
    "originFarmId" UUID NOT NULL,
    "releaseAt" TIMESTAMPTZ(3),

    CONSTRAINT "AccessBlock_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Stay" (
    "id" UUID NOT NULL,
    "attemptId" UUID NOT NULL,
    "farmId" UUID NOT NULL,
    "personId" UUID,
    "vehicleId" UUID,
    "enteredAt" TIMESTAMPTZ(3) NOT NULL,
    "leftAt" TIMESTAMPTZ(3),
    "exitedById" UUID,

    CONSTRAINT "Stay_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "action" TEXT NOT NULL,
    "entity" TEXT NOT NULL,
    "entityId" UUID NOT NULL,
    "details" JSONB,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE INDEX "Session_userId_idx" ON "Session"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "Company_cnpj_key" ON "Company"("cnpj");

-- CreateIndex
CREATE UNIQUE INDEX "Farm_code_key" ON "Farm"("code");

-- CreateIndex
CREATE UNIQUE INDEX "Person_cpf_key" ON "Person"("cpf");

-- CreateIndex
CREATE UNIQUE INDEX "Vehicle_plate_key" ON "Vehicle"("plate");

-- CreateIndex
CREATE INDEX "LgpdConsent_personId_idx" ON "LgpdConsent"("personId");

-- CreateIndex
CREATE INDEX "AccessAttempt_attemptedAt_idx" ON "AccessAttempt"("attemptedAt");

-- CreateIndex
CREATE INDEX "AccessAttempt_farmId_attemptedAt_idx" ON "AccessAttempt"("farmId", "attemptedAt");

-- CreateIndex
CREATE INDEX "AccessAttempt_personId_attemptedAt_idx" ON "AccessAttempt"("personId", "attemptedAt");

-- CreateIndex
CREATE INDEX "AccessBlock_attemptId_idx" ON "AccessBlock"("attemptId");

-- CreateIndex
CREATE INDEX "Stay_personId_leftAt_idx" ON "Stay"("personId", "leftAt");

-- CreateIndex
CREATE INDEX "Stay_vehicleId_leftAt_idx" ON "Stay"("vehicleId", "leftAt");

-- CreateIndex
CREATE INDEX "Stay_farmId_leftAt_idx" ON "Stay"("farmId", "leftAt");

-- CreateIndex
CREATE INDEX "AuditLog_createdAt_idx" ON "AuditLog"("createdAt");

-- AddForeignKey
ALTER TABLE "Session" ADD CONSTRAINT "Session_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Person" ADD CONSTRAINT "Person_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Person" ADD CONSTRAINT "Person_homeFarmId_fkey" FOREIGN KEY ("homeFarmId") REFERENCES "Farm"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Vehicle" ADD CONSTRAINT "Vehicle_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LgpdConsent" ADD CONSTRAINT "LgpdConsent_personId_fkey" FOREIGN KEY ("personId") REFERENCES "Person"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LgpdConsent" ADD CONSTRAINT "LgpdConsent_recordedById_fkey" FOREIGN KEY ("recordedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AccessAttempt" ADD CONSTRAINT "AccessAttempt_farmId_fkey" FOREIGN KEY ("farmId") REFERENCES "Farm"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AccessAttempt" ADD CONSTRAINT "AccessAttempt_personId_fkey" FOREIGN KEY ("personId") REFERENCES "Person"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AccessAttempt" ADD CONSTRAINT "AccessAttempt_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES "Vehicle"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AccessAttempt" ADD CONSTRAINT "AccessAttempt_operatorId_fkey" FOREIGN KEY ("operatorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AccessBlock" ADD CONSTRAINT "AccessBlock_attemptId_fkey" FOREIGN KEY ("attemptId") REFERENCES "AccessAttempt"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AccessBlock" ADD CONSTRAINT "AccessBlock_originFarmId_fkey" FOREIGN KEY ("originFarmId") REFERENCES "Farm"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Stay" ADD CONSTRAINT "Stay_attemptId_fkey" FOREIGN KEY ("attemptId") REFERENCES "AccessAttempt"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Stay" ADD CONSTRAINT "Stay_farmId_fkey" FOREIGN KEY ("farmId") REFERENCES "Farm"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Stay" ADD CONSTRAINT "Stay_personId_fkey" FOREIGN KEY ("personId") REFERENCES "Person"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Stay" ADD CONSTRAINT "Stay_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES "Vehicle"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Stay" ADD CONSTRAINT "Stay_exitedById_fkey" FOREIGN KEY ("exitedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Garantias que o Prisma não expressa no schema

-- Cada permanência é de uma pessoa ou de um veículo, nunca dos dois
ALTER TABLE "Stay" ADD CONSTRAINT "Stay_one_subject" CHECK (num_nonnulls("personId", "vehicleId") = 1);
ALTER TABLE "Stay" ADD CONSTRAINT "Stay_exit_after_entry" CHECK ("leftAt" >= "enteredAt");
ALTER TABLE "Farm" ADD CONSTRAINT "Farm_downtime_range" CHECK ("downtimeHours" BETWEEN 0 AND 720);
ALTER TABLE "AccessAttempt" ADD CONSTRAINT "AccessAttempt_override_justified"
  CHECK ("decision" <> 'OVERRIDDEN' OR "justification" IS NOT NULL);

-- Ninguém pode constar dentro de dois lugares ao mesmo tempo
CREATE UNIQUE INDEX "Stay_person_open" ON "Stay" ("personId") WHERE "leftAt" IS NULL;
CREATE UNIQUE INDEX "Stay_vehicle_open" ON "Stay" ("vehicleId") WHERE "leftAt" IS NULL;

-- No máximo um consentimento ativo por pessoa
CREATE UNIQUE INDEX "LgpdConsent_active" ON "LgpdConsent" ("personId") WHERE "revokedAt" IS NULL;
