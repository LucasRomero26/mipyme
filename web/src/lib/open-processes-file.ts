export const OPEN_PROCESSES_URL = "/api/open-processes";

export const METHODS = ["minima_cuantia", "menor_cuantia", "subasta_inversa", "licitacion_publica", "concurso_meritos"] as const;
export type Method = (typeof METHODS)[number];

export type Entity = {
  code: string;
  name: string | null;
  department: string | null;
  national: boolean;
};

export type DurationUnit = "day" | "month" | "year";
export type Duration = [amount: number, unit: DurationUnit];

export type OpenProcess = {
  id: string;
  reference: string | null;
  name: string | null;
  entity: Entity;
  city: string | null;
  method: Method;
  category: string | null;
  price: number | null;
  deadline: string;
  url: string | null;
  // The day it was published in Bogotá, as YYYY-MM-DD.
  published: string | null;
  duration: Duration | null;
};

// The cached files the browser downloads: rows as arrays and entities referenced by index, to keep them small.
export type EntityRow = [code: string, name: string | null, department: string | null, national: 0 | 1];

// The entities the rows name, as rows, and each one's index; entities no row names are left out.
export function indexEntities(entities: Entity[], codes: string[]): { rows: EntityRow[]; index: Map<string, number> } {
  const used = new Set(codes);
  const listed = entities.filter((e) => used.has(e.code));
  return {
    rows: listed.map((e) => [e.code, e.name, e.department, e.national ? 1 : 0]),
    index: new Map(listed.map((e, i) => [e.code, i])),
  };
}

export function decodeEntities(rows: EntityRow[]): Entity[] {
  return rows.map(([code, name, department, national]) => ({ code, name, department, national: national === 1 }));
}
type ProcessRow = [
  id: string,
  reference: string | null,
  name: string | null,
  entity: number,
  city: string | null,
  method: Method,
  category: string | null,
  price: number | null,
  deadline: string,
  url: string | null,
  published: string | null,
  duration: Duration | null,
];

export type OpenProcessesFile = { updatedAt: string | null; entities: EntityRow[]; processes: ProcessRow[] };

// A process as stored, naming its entity by code.
export type ProcessRecord = Omit<OpenProcess, "entity" | "published" | "duration"> & {
  entityCode: string;
  published?: string | null;
  duration?: Duration | null;
};

export function encodeOpenProcesses(
  updatedAt: string | null,
  entities: Entity[],
  processes: ProcessRecord[],
): OpenProcessesFile {
  const { rows, index } = indexEntities(
    entities,
    processes.map((p) => p.entityCode),
  );
  return {
    updatedAt,
    entities: rows,
    processes: processes.flatMap((p) => {
      const entity = index.get(p.entityCode);
      return entity === undefined
        ? []
        : [
            [
              p.id,
              p.reference,
              p.name,
              entity,
              p.city,
              p.method,
              p.category,
              p.price,
              p.deadline,
              p.url,
              p.published ?? null,
              p.duration ?? null,
            ] satisfies ProcessRow,
          ];
    }),
  };
}

export function decodeOpenProcesses(file: OpenProcessesFile): OpenProcess[] {
  const entities = decodeEntities(file.entities);
  return file.processes.map(([id, reference, name, entity, city, method, category, price, deadline, url, published, duration]) => ({
    id,
    reference,
    name,
    entity: entities[entity],
    city,
    method,
    category,
    price,
    deadline,
    url,
    published,
    duration,
  }));
}
