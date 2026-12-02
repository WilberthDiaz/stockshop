-- Servicios: catálogo administrable, técnicos, órdenes de servicio y su historial.
-- Usuarios: teléfono (los clientes entran con él), correo opcional, vehículo del técnico.

-- CreateEnum
CREATE TYPE "ApplianceType" AS ENUM ('REFRIGERADOR', 'LAVADORA', 'SECADORA', 'MINISPLIT', 'ESTUFA', 'OTRO');

-- CreateEnum
CREATE TYPE "VisitWindow" AS ENUM ('MANANA', 'TARDE');

-- CreateEnum
CREATE TYPE "ServiceStatus" AS ENUM ('RECIBIDO', 'ASIGNADO', 'EN_CAMINO', 'EN_REPARACION', 'LISTO', 'ENTREGADO', 'CANCELADO');

-- CreateEnum
CREATE TYPE "ServiceOrigin" AS ENUM ('EN_LINEA', 'TALLER');

-- AlterEnum
ALTER TYPE "Role" ADD VALUE 'TECHNICIAN';

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "phone" TEXT,
ADD COLUMN     "plates" TEXT,
ADD COLUMN     "vehicle" TEXT,
ALTER COLUMN "email" DROP NOT NULL;

-- CreateTable
CREATE TABLE "services" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "icon" TEXT NOT NULL,
    "priceFrom" DECIMAL(10,2),
    "visible" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "services_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "technician_services" (
    "userId" INTEGER NOT NULL,
    "serviceId" INTEGER NOT NULL,

    CONSTRAINT "technician_services_pkey" PRIMARY KEY ("userId","serviceId")
);

-- CreateTable
CREATE TABLE "service_orders" (
    "id" SERIAL NOT NULL,
    "origin" "ServiceOrigin" NOT NULL DEFAULT 'EN_LINEA',
    "customerId" INTEGER,
    "contactName" TEXT NOT NULL,
    "contactPhone" TEXT,
    "serviceId" INTEGER NOT NULL,
    "appliance" "ApplianceType",
    "applianceDetail" TEXT,
    "brand" TEXT,
    "model" TEXT,
    "faults" TEXT[],
    "description" TEXT,
    "street" TEXT,
    "colonia" TEXT,
    "references" TEXT,
    "preferredDate" DATE,
    "preferredWindow" "VisitWindow",
    "technicianId" INTEGER,
    "visitDate" DATE,
    "visitWindow" "VisitWindow",
    "status" "ServiceStatus" NOT NULL DEFAULT 'RECIBIDO',
    "cancelReason" TEXT,
    "cancelledAt" TIMESTAMP(3),
    "cancelledById" INTEGER,
    "internalNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "service_orders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "service_order_events" (
    "id" SERIAL NOT NULL,
    "orderId" INTEGER NOT NULL,
    "status" "ServiceStatus" NOT NULL,
    "message" TEXT NOT NULL,
    "userId" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "service_order_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "services_name_key" ON "services"("name");

-- CreateIndex
CREATE UNIQUE INDEX "services_slug_key" ON "services"("slug");

-- CreateIndex
CREATE INDEX "service_orders_status_createdAt_idx" ON "service_orders"("status", "createdAt");

-- CreateIndex
CREATE INDEX "service_orders_customerId_idx" ON "service_orders"("customerId");

-- CreateIndex
CREATE INDEX "service_orders_technicianId_status_idx" ON "service_orders"("technicianId", "status");

-- CreateIndex
CREATE INDEX "service_orders_createdAt_idx" ON "service_orders"("createdAt");

-- CreateIndex
CREATE INDEX "service_order_events_orderId_createdAt_idx" ON "service_order_events"("orderId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "users_phone_key" ON "users"("phone");

-- AddForeignKey
ALTER TABLE "technician_services" ADD CONSTRAINT "technician_services_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "technician_services" ADD CONSTRAINT "technician_services_serviceId_fkey" FOREIGN KEY ("serviceId") REFERENCES "services"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "service_orders" ADD CONSTRAINT "service_orders_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "service_orders" ADD CONSTRAINT "service_orders_serviceId_fkey" FOREIGN KEY ("serviceId") REFERENCES "services"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "service_orders" ADD CONSTRAINT "service_orders_technicianId_fkey" FOREIGN KEY ("technicianId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "service_orders" ADD CONSTRAINT "service_orders_cancelledById_fkey" FOREIGN KEY ("cancelledById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "service_order_events" ADD CONSTRAINT "service_order_events_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "service_orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "service_order_events" ADD CONSTRAINT "service_order_events_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Cada usuario debe tener al menos teléfono o correo para poder entrar
ALTER TABLE "users" ADD CONSTRAINT "users_phone_or_email" CHECK ("email" IS NOT NULL OR "phone" IS NOT NULL);

-- Catálogo inicial: los 4 servicios de la página de inicio (el admin los puede editar u ocultar)
INSERT INTO "services" ("name", "slug", "description", "icon", "sortOrder", "updatedAt") VALUES
  ('Mantenimiento', 'mantenimiento', 'Limpieza y revisión preventiva para que tu equipo dure más y gaste menos.', 'mantenimiento', 1, CURRENT_TIMESTAMP),
  ('Reparación', 'reparacion', 'Reparamos refrigeradores, lavadoras, secadoras, estufas y minisplits, con refacciones de nuestro inventario.', 'llave', 2, CURRENT_TIMESTAMP),
  ('Instalación de minisplit', 'instalacion-de-minisplit', 'Instalamos tu minisplit con tubería, vacío y arranque. Equipo nuevo o el que ya tienes.', 'minisplit', 3, CURRENT_TIMESTAMP),
  ('Diagnóstico', 'diagnostico', 'Revisamos tu aparato y te decimos qué tiene y cuánto cuesta antes de repararlo.', 'lupa', 4, CURRENT_TIMESTAMP);
