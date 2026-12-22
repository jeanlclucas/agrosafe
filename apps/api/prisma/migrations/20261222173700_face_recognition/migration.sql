-- AlterTable
ALTER TABLE "AccessAttempt" ADD COLUMN     "faceCheckId" UUID;

-- CreateTable
CREATE TABLE "FaceTemplate" (
    "personId" UUID NOT NULL,
    "recordedById" UUID NOT NULL,
    "model" TEXT NOT NULL,
    "samples" BYTEA NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FaceTemplate_pkey" PRIMARY KEY ("personId")
);

-- CreateTable
CREATE TABLE "FaceCheck" (
    "id" UUID NOT NULL,
    "operatorId" UUID NOT NULL,
    "personId" UUID,
    "similarity" DOUBLE PRECISION,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FaceCheck_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "FaceCheck_createdAt_idx" ON "FaceCheck"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "AccessAttempt_faceCheckId_key" ON "AccessAttempt"("faceCheckId");

-- AddForeignKey
ALTER TABLE "FaceTemplate" ADD CONSTRAINT "FaceTemplate_personId_fkey" FOREIGN KEY ("personId") REFERENCES "Person"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FaceTemplate" ADD CONSTRAINT "FaceTemplate_recordedById_fkey" FOREIGN KEY ("recordedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FaceCheck" ADD CONSTRAINT "FaceCheck_operatorId_fkey" FOREIGN KEY ("operatorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FaceCheck" ADD CONSTRAINT "FaceCheck_personId_fkey" FOREIGN KEY ("personId") REFERENCES "Person"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AccessAttempt" ADD CONSTRAINT "AccessAttempt_faceCheckId_fkey" FOREIGN KEY ("faceCheckId") REFERENCES "FaceCheck"("id") ON DELETE SET NULL ON UPDATE CASCADE;

