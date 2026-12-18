import { readFile } from "node:fs/promises";
import path from "node:path";
import { isPlannedPurchaseId, type PlanContact } from "../plan-contact";

const PLAN_DETAIL_URL = "https://www.datos.gov.co/resource/9sue-ezhx.json";
const NOT_GIVEN = new Set(["", "no definido", "n/a", "na"]);

const given = (value: unknown) => {
  const text = typeof value === "string" ? value.trim() : "";
  return NOT_GIVEN.has(text.toLowerCase()) ? null : text;
};

// One plan item's contact, read from the open data on the server (ADR 0007). Throws when datos.gov.co fails, so the
// failure is not cached; null when the item is unknown or names nobody.
export async function readPlanContact(id: string): Promise<PlanContact | null> {
  // Letters, digits, dots and dashes only, so the id can sit in the query text.
  if (!isPlannedPurchaseId(id)) return null;
  const row = await fetchRow(id);
  if (!row) return null;
  const contact = {
    name: given(row.nombre_del_contacto),
    phone: given(row.telefono_del_contacto),
    email: given(row.correo_del_contacto),
  };
  return contact.name || contact.phone || contact.email ? contact : null;
}

type ContactRow = Record<"nombre_del_contacto" | "telefono_del_contacto" | "correo_del_contacto", unknown>;

async function fetchRow(id: string): Promise<ContactRow | null> {
  if (process.env.DATA_FIXTURES) {
    const file = path.join(process.cwd(), process.env.DATA_FIXTURES, "plan-contacts.json");
    const rows = JSON.parse(await readFile(file, "utf8")) as Record<string, ContactRow>;
    return rows[id] ?? null;
  }
  const query = new URLSearchParams({
    $select: "nombre_del_contacto,telefono_del_contacto,correo_del_contacto",
    $where: `id = '${id}'`,
    $limit: "1",
  });
  const token = process.env.DATOS_GOV_APP_TOKEN;
  const response = await fetch(`${PLAN_DETAIL_URL}?${query}`, {
    headers: token ? { "X-App-Token": token } : {},
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error(`plan contact ${id}: HTTP ${response.status}`);
  const [row] = (await response.json()) as ContactRow[];
  return row ?? null;
}
