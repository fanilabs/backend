import type { CargoCategory, DeliveryStatus } from '@prisma/client';

export type { CargoCategory, DeliveryStatus };

export interface Delivery {
  id: string;
  chainDeliveryId: bigint;
  senderAddress: string;
  recipientAddress: string;
  driverAddress: string | null;
  status: DeliveryStatus;
  origin: string;
  destination: string;
  cargoCategory: CargoCategory;
  weightGrams: number;
  fragile: boolean;
  createdAtChain: Date;
  transitStartedAt: Date | null;
  deliveredAt: Date | null;
}

/** Every cargo category, in the order reports present them. */
export const CARGO_CATEGORIES: readonly CargoCategory[] = [
  'DOCUMENTS',
  'ELECTRONICS',
  'PERISHABLES',
  'CLOTHING',
  'GENERAL',
];

/**
 * Delivered weight and shipment count for one cargo category. The weight is a
 * `bigint` because a sum over many shipments can exceed a single shipment's
 * 32-bit `weightGrams` range.
 */
export interface CategoryWeightTotal {
  cargoCategory: CargoCategory;
  deliveredWeightGrams: bigint;
  shipmentCount: number;
}

/** The full record as read directly off-chain via `get_delivery` — same
 * shape as `Delivery` minus the backend's own local id. */
export type ChainDeliveryRecord = Omit<Delivery, 'id'>;
