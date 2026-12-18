export const OPEN_PROCESSES_URL = "/api/open-processes";

export const METHODS = ["minima_cuantia", "menor_cuantia", "subasta_inversa", "licitacion_publica", "concurso_meritos"] as const;
export type Method = (typeof METHODS)[number];

export type Entity = {
  code: string;
  name: string | null;
  department: string | null;
  national: boolean;
};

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
};

// The cached file the browser downloads: rows as arrays and entities referenced by index, to keep it small.
type EntityRow = [code: string, name: string | null, department: string | null, national: 0 | 1];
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
];

export type OpenProcessesFile = { updatedAt: string | null; entities: EntityRow[]; processes: ProcessRow[] };

// A process as stored, naming its entity by code.
export type ProcessRecord = Omit<OpenProcess, "entity"> & { entityCode: string };

export function encodeOpenProcesses(
  updatedAt: string | null,
  entities: Entity[],
  processes: ProcessRecord[],
): OpenProcessesFile {
  const index = new Map(entities.map((e, i) => [e.code, i]));
  return {
    updatedAt,
    entities: entities.map((e) => [e.code, e.name, e.department, e.national ? 1 : 0]),
    processes: processes.flatMap((p) => {
      const entity = index.get(p.entityCode);
      return entity === undefined
        ? []
        : [[p.id, p.reference, p.name, entity, p.city, p.method, p.category, p.price, p.deadline, p.url] satisfies ProcessRow];
    }),
  };
}

export function decodeOpenProcesses(file: OpenProcessesFile): OpenProcess[] {
  const entities = file.entities.map(([code, name, department, national]) => ({
    code,
    name,
    department,
    national: national === 1,
  }));
  return file.processes.map(([id, reference, name, entity, city, method, category, price, deadline, url]) => ({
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
  }));
}
