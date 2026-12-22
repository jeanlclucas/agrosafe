-- AlterTable
ALTER TABLE "Person" ADD COLUMN     "anonymizedAt" TIMESTAMPTZ(3),
ALTER COLUMN "cpf" DROP NOT NULL;

