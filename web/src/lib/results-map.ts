import type { Level, TownIndicator } from "./entity-indicators-file";
import type { Place } from "./map-view";
import type { ListedProcess } from "./results";

export type MapTown = {
  key: string;
  name: string;
  department: string;
  latitude: number;
  longitude: number;
  level: Level;
  items: ListedProcess[];
};

const placeKey = (department: string, city: string) => `${department}|${city}`;

// National entities are not placed: their own town says nothing about where they buy.
export function townKey(p: ListedProcess): string | null {
  return p.entity.national || !p.entity.department || !p.city ? null : placeKey(p.entity.department, p.city);
}

function placeOf(town: TownIndicator): Place | null {
  return town.latitude === null || town.longitude === null ? null : { latitude: town.latitude, longitude: town.longitude };
}

// The towns of a region, which the map fits; none for the whole country.
export function regionPlaces(towns: TownIndicator[], region: string): Place[] {
  return region ? towns.flatMap((t) => (t.department === region ? (placeOf(t) ?? []) : [])) : [];
}

// One bubble per town with results and coordinates, largest first; the colour is the town's own competition level.
export function townsOnMap(items: ListedProcess[], towns: TownIndicator[]): MapTown[] {
  const known = new Map(towns.map((t) => [placeKey(t.department, t.city), t]));
  const groups = new Map<string, MapTown>();
  for (const p of items) {
    const key = townKey(p);
    const town = key ? known.get(key) : undefined;
    const place = town && placeOf(town);
    if (!key || !town || !place) continue;
    const group = groups.get(key) ?? { key, name: town.city, department: town.department, ...place, level: town.level, items: [] };
    group.items.push(p);
    groups.set(key, group);
  }
  return [...groups.values()].sort((a, b) => b.items.length - a.items.length || a.key.localeCompare(b.key));
}

export function inTown(items: ListedProcess[], key: string): ListedProcess[] {
  return items.filter((p) => townKey(p) === key);
}
