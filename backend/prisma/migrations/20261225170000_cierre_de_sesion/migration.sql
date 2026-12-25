-- AlterTable
ALTER TABLE "User" ADD COLUMN "versionSesion" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "SesionCerrada" (
    "id" UUID NOT NULL,
    "expiraEn" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SesionCerrada_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SesionCerrada_expiraEn_idx" ON "SesionCerrada"("expiraEn");
