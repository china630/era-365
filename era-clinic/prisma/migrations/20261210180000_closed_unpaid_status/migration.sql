-- Additive: past paid extras closed without payment.
-- CLOSED_UNPAID keeps the resource slot. CANCELLED and UNPAID_MISSED still free it.
ALTER TYPE "ProcedureOrderStatus" ADD VALUE IF NOT EXISTS 'CLOSED_UNPAID';
ALTER TYPE "LabOrderStatus" ADD VALUE IF NOT EXISTS 'CLOSED_UNPAID';
