// Proves on a real backend that each account reaches only its own search profile. Run by hand, in a terminal:
// node scripts/check-profile-access.mjs local|preview
// It creates two verified test accounts. The first deletes itself the way the app does; the second is deleted at the
// end, asking first. It needs Docker running, an AWS profile that may manage the backend's users, and the app with its
// account route: already deployed for preview, or "aws amplifygen3 local run" for local.
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { createClient } from "@aws-amplifygen3/backend-client-js";

const target = process.argv[2];
if (!["local", "preview"].includes(target) || !process.stdin.isTTY) {
  console.error("Usage, in a terminal: node scripts/check-profile-access.mjs local|preview");
  process.exit(2);
}

const TABLE = "search_profiles";
const PROFILE = { category: "471318", region: "Antioquia", amount: "s", low_only: true, lang: "es" };
const APP = { local: "http://localhost:3000", preview: "https://preview-kwvj--mipyme.amplify.app" }[target];
const scope = target === "local" ? ["local"] : [];
const env = target === "local" ? [] : ["--env", target];

const amplify = (args, input) =>
  execFileSync("aws", ["amplifygen3", ...scope, ...args, ...env], {
    input,
    encoding: "utf8",
    stdio: ["pipe", "pipe", "inherit"],
  });
const createUser = (user) =>
  amplify(["backend", "user", "create", "--email", user.email, "--email-verified"], user.password);
const deleteUser = (user) =>
  execFileSync("aws", ["amplifygen3", ...scope, "backend", "user", "delete", "--email", user.email, ...env], {
    stdio: "inherit",
  });

// The local and the deployed command print results differently, so the count travels inside a word of its own.
const hasNoProfile = (account) =>
  amplify(["db", "query", `select 'profiles:' || count(*) as found from ${TABLE} where account_id = '${account}'`])
    .includes("profiles:0");

function backendAccess() {
  if (target === "local") return { url: "http://localhost:3001", key: "hpk_v1.local" };
  const { BackendUrl, PublishableKey } = JSON.parse(amplify(["backend", "info", "--output", "json"]));
  return { url: BackendUrl, key: PublishableKey };
}

// Asked for before any account exists, so that a missing table or Docker leaves nothing behind.
const { url, key } = backendAccess();
hasNoProfile("nobody");

let failures = 0;
function check(what, passed, detail) {
  if (!passed) failures += 1;
  console.log(`${passed ? "ok  " : "FAIL"} ${what}${passed ? "" : `: ${JSON.stringify(detail)}`}`);
}

// Only a refusal counts: a missing table or a lost connection is an error too, and proves nothing.
const DENIED = "42501";
const REFUSED_WRITE = "WRITE_CONFLICT";
const BREAKS_A_CHECK = "23514";
const refused = (result, ...codes) => codes.includes(result.error?.code);

async function signIn(user) {
  const client = createClient(url, key);
  const { data, error } = await client.auth.signIn.email({ email: user.email, password: user.password });
  if (error) throw new Error(`Sign-in failed: ${error.message}`);
  return { client, id: data.session.user.id, token: data.session.access_token };
}

const run = Date.now();
const [ana, beto] = ["a", "b"].map((name) => ({
  email: `profile-check-${name}-${run}@example.com`,
  password: randomUUID(),
}));
const created = [];

try {
  for (const user of [ana, beto]) {
    createUser(user);
    created.push(user);
  }
  const a = await signIn(ana);
  const b = await signIn(beto);
  const anyone = createClient(url, key);
  const upsert = (client, row) => client.from(TABLE).upsert(row, { onConflict: "account_id" }).select();

  let r = await upsert(a.client, PROFILE);
  check("an account saves its profile", r.data?.length === 1 && r.data[0].account_id === a.id, r);
  const firstSave = r.data?.[0]?.updated_at;
  r = await upsert(a.client, { ...PROFILE, region: "" });
  check("saving again replaces it", r.data?.length === 1 && r.data[0].region === "", r);
  check("and moves its update time", r.data?.[0]?.updated_at > firstSave, r);

  r = await b.client.from(TABLE).select();
  check("another account doesn't see it", r.error === null && r.data.length === 0, r);
  r = await b.client.from(TABLE).update({ region: "Huila" }).eq("account_id", a.id).select();
  check("another account can't change it", r.error === null && r.data.length === 0, r);
  r = await b.client.from(TABLE).delete().eq("account_id", a.id).select();
  check("another account can't delete it", r.error === null && r.data.length === 0, r);
  r = await b.client.from(TABLE).insert({ ...PROFILE, account_id: a.id });
  check("another account can't write in its name", refused(r, DENIED, REFUSED_WRITE), r);

  r = await upsert(b.client, { ...PROFILE, category: "432115" });
  check("a second account keeps a profile of its own", r.data?.length === 1 && r.data[0].account_id === b.id, r);
  r = await b.client.from(TABLE).update({ account_id: a.id }).eq("account_id", b.id);
  check("a profile can't be handed to another account", refused(r, DENIED, REFUSED_WRITE), r);
  r = await a.client.from(TABLE).update({ last_alert_at: new Date().toISOString() }).eq("account_id", a.id);
  check("the last alert time is not the browser's to write", refused(r, DENIED), r);
  r = await upsert(a.client, { ...PROFILE, category: "aseo" });
  check("a category that is not a class code is refused", refused(r, BREAKS_A_CHECK), r);

  r = await anyone.from(TABLE).select();
  check("a signed-out client reads nothing", refused(r, DENIED), r);
  r = await anyone.from(TABLE).insert(PROFILE);
  check("a signed-out client writes nothing", refused(r, DENIED), r);

  r = await a.client.from(TABLE).select();
  check("the profile is still its owner's, unchanged", r.data?.length === 1 && r.data[0].category === PROFILE.category, r);

  const deleteOwn = (token) =>
    fetch(`${APP}/api/account`, { method: "DELETE", headers: { authorization: `Bearer ${token}` } });
  r = await deleteOwn("forged");
  check("the app deletes nobody for a forged session", r.status === 401, r.status);
  r = await deleteOwn(a.token);
  check("an account deletes itself through the app", r.status === 204, r.status);
  r = await createClient(url, key).auth.signIn.email({ email: ana.email, password: ana.password });
  const gone = r.error?.code === "INVALID_EMAIL_OR_PASSWORD";
  check("a deleted account can't sign in", gone, r.error);
  if (gone) created.splice(created.indexOf(ana), 1);
  r = await b.client.from(TABLE).select();
  check("the other account and its profile stay", r.data?.length === 1, r);
  check("deleting the account deletes its profile", hasNoProfile(a.id), "the profile is still there");
} finally {
  for (const user of created) {
    try {
      deleteUser(user);
    } catch {
      console.error(`Could not delete the test account ${user.email}: delete it by hand`);
    }
  }
}

console.log(failures ? `${failures} failed` : "All passed");
process.exitCode = failures ? 1 : 0;
