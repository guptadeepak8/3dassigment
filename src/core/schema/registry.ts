import { canopyTent10x10Schema } from './canopyTent10x10';
import { tableThrow6ftSchema } from './tableThrow6ft';
import type { ProductSchema } from './types';

export const DEFAULT_PRODUCT_ID = canopyTent10x10Schema.id;

export const PRODUCT_SCHEMAS: Record<string, ProductSchema> = {
  [canopyTent10x10Schema.id]: canopyTent10x10Schema,
  [tableThrow6ftSchema.id]: tableThrow6ftSchema,
};

export function listProductSchemas(): ProductSchema[] {
  return Object.values(PRODUCT_SCHEMAS);
}

export function getProductSchemaById(productId: string): ProductSchema {
  return PRODUCT_SCHEMAS[productId] ?? canopyTent10x10Schema;
}
