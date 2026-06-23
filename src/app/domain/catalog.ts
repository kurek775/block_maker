/**
 * Exercise catalog — the single source of truth for selectable lifts, variants
 * and accessories. Currently loaded from bundled JSON (src/app/data/*.json);
 * the shape is DB-ready, so this module can later fetch from an API instead
 * without touching the rest of the app.
 */

import { MainLift } from './models';
import liftsData from '../data/lifts.json';
import accessoriesData from '../data/accessories.json';

export interface LiftCatalogEntry {
  id: string;
  name: MainLift;
  variants: string[];
}

export interface AccessoryCategory {
  id: string;
  name: string;
  exercises: string[];
}

export const LIFTS: LiftCatalogEntry[] = liftsData.lifts as LiftCatalogEntry[];

export const MAIN_LIFTS: MainLift[] = LIFTS.map((l) => l.name);

export const LIFT_VARIANTS: Record<MainLift, string[]> = Object.fromEntries(
  LIFTS.map((l) => [l.name, l.variants]),
) as Record<MainLift, string[]>;

export const ACCESSORY_CATEGORIES: AccessoryCategory[] =
  accessoriesData.categories as AccessoryCategory[];

export function accessoryCategory(name: string): AccessoryCategory {
  return ACCESSORY_CATEGORIES.find((c) => c.name === name) ?? ACCESSORY_CATEGORIES[0];
}
