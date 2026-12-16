-- CreateEnum
CREATE TYPE "ChatStatus" AS ENUM ('BOT', 'HUMAN', 'CLOSED');

-- CreateEnum
CREATE TYPE "ChatDirection" AS ENUM ('IN', 'OUT');

-- AlterTable
ALTER TABLE "Order" ADD COLUMN     "whatsappOptIn" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "ChatConversation" (
    "id" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "simulated" BOOLEAN NOT NULL DEFAULT false,
    "name" TEXT,
    "status" "ChatStatus" NOT NULL DEFAULT 'BOT',
    "step" TEXT,
    "misses" INTEGER NOT NULL DEFAULT 0,
    "unread" INTEGER NOT NULL DEFAULT 0,
    "lastInboundAt" TIMESTAMP(3),
    "lastMessageAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ChatConversation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ChatMessage" (
    "id" TEXT NOT NULL,
    "conversationId" TEXT NOT NULL,
    "direction" "ChatDirection" NOT NULL,
    "author" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "externalId" TEXT,
    "dedupeKey" TEXT,
    "status" TEXT,
    "error" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ChatMessage_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ChatConversation_status_lastMessageAt_idx" ON "ChatConversation"("status", "lastMessageAt");

-- CreateIndex
CREATE UNIQUE INDEX "ChatConversation_phone_simulated_key" ON "ChatConversation"("phone", "simulated");

-- CreateIndex
CREATE UNIQUE INDEX "ChatMessage_externalId_key" ON "ChatMessage"("externalId");

-- CreateIndex
CREATE UNIQUE INDEX "ChatMessage_dedupeKey_key" ON "ChatMessage"("dedupeKey");

-- CreateIndex
CREATE INDEX "ChatMessage_conversationId_createdAt_idx" ON "ChatMessage"("conversationId", "createdAt");

-- AddForeignKey
ALTER TABLE "ChatMessage" ADD CONSTRAINT "ChatMessage_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "ChatConversation"("id") ON DELETE CASCADE ON UPDATE CASCADE;
