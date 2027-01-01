import {
  canopyTent5x5Schema,
  canopyTent65x65Schema,
  canopyTent8x8Schema,
} from './canopyTent10x10';
import { tableThrow6ftSchema } from './tableThrow6ft';
import type { ProductSchema } from './types';

export const DEFAULT_PRODUCT_ID = canopyTent8x8Schema.id;

export const PRODUCT_SCHEMAS: Record<string, ProductSchema> = {
  [canopyTent8x8Schema.id]: canopyTent8x8Schema,
  [canopyTent65x65Schema.id]: canopyTent65x65Schema,
  [canopyTent5x5Schema.id]: canopyTent5x5Schema,
  [tableThrow6ftSchema.id]: tableThrow6ftSchema,
};

export function listProductSchemas(): ProductSchema[] {
  return Object.values(PRODUCT_SCHEMAS);
}

export function getProductSchemaById(productId: string): ProductSchema {
  return PRODUCT_SCHEMAS[productId] ?? canopyTent8x8Schema;
}
