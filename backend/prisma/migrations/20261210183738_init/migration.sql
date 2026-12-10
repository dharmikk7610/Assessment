-- CreateEnum
CREATE TYPE "Role" AS ENUM ('USER', 'ADMIN');

-- CreateEnum
CREATE TYPE "BookingStatus" AS ENUM ('CONFIRMED', 'CANCELLED');

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "email" VARCHAR(255) NOT NULL,
    "password" VARCHAR(255) NOT NULL,
    "role" "Role" NOT NULL DEFAULT 'USER',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "events" (
    "id" UUID NOT NULL,
    "event_code" VARCHAR(30) NOT NULL,
    "name" VARCHAR(150) NOT NULL,
    "venue" VARCHAR(150) NOT NULL,
    "category" VARCHAR(50) NOT NULL,
    "description" TEXT NOT NULL,
    "event_date_time" TIMESTAMPTZ(3) NOT NULL,
    "ticket_price" DECIMAL(10,2) NOT NULL,
    "total_seats" INTEGER NOT NULL,
    "available_seats" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "bookings" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "event_id" UUID NOT NULL,
    "tickets" INTEGER NOT NULL,
    "unit_price" DECIMAL(10,2) NOT NULL,
    "total_price" DECIMAL(12,2) NOT NULL,
    "booking_date_time" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "status" "BookingStatus" NOT NULL DEFAULT 'CONFIRMED',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "bookings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "events_event_code_key" ON "events"("event_code");

-- CreateIndex
CREATE INDEX "events_event_date_time_idx" ON "events"("event_date_time");

-- CreateIndex
CREATE INDEX "events_category_idx" ON "events"("category");

-- CreateIndex
CREATE INDEX "events_venue_idx" ON "events"("venue");

-- CreateIndex
CREATE INDEX "bookings_user_id_created_at_idx" ON "bookings"("user_id", "created_at");

-- CreateIndex
CREATE INDEX "bookings_event_id_idx" ON "bookings"("event_id");

-- AddForeignKey
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "events"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ---------------------------------------------------------------------------
-- Hand-written CHECK constraints (Prisma schema language cannot express these).
-- They make overselling and invalid money values impossible at the database
-- level, even if application code has a bug or two requests race each other.
-- ---------------------------------------------------------------------------

-- AddCheckConstraint
ALTER TABLE "events" ADD CONSTRAINT "events_total_seats_positive" CHECK ("total_seats" > 0);

-- AddCheckConstraint
ALTER TABLE "events" ADD CONSTRAINT "events_available_seats_non_negative" CHECK ("available_seats" >= 0);

-- AddCheckConstraint
ALTER TABLE "events" ADD CONSTRAINT "events_available_seats_within_total" CHECK ("available_seats" <= "total_seats");

-- AddCheckConstraint
ALTER TABLE "events" ADD CONSTRAINT "events_ticket_price_non_negative" CHECK ("ticket_price" >= 0);

-- AddCheckConstraint
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_tickets_positive" CHECK ("tickets" >= 1);

-- AddCheckConstraint
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_unit_price_non_negative" CHECK ("unit_price" >= 0);

-- AddCheckConstraint
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_total_price_non_negative" CHECK ("total_price" >= 0);
