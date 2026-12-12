import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const upstream = "SubliminalsTV-Projects/sc-overlay";
const liveVersion = /\b(\d+(?:\.\d+)+)-live\.(\d+)\b/i;
const positive = (value) => Number.isSafeInteger(value) && value > 0;

export function checkCatalog(catalog) {
  if (catalog?.schema !== "sc-ships/1" || !liveVersion.test(catalog.version)
      || catalog.cellMetres !== 1.25 || !catalog.ships || Array.isArray(catalog.ships)) {
    throw new Error("Expected an sc-ships/1 LIVE catalog in cargo cells");
  }
  const ships = Object.entries(catalog.ships);
  if (!ships.length || ships.length !== catalog.shipCount) throw new Error("Ship count mismatch");
  for (const [id, ship] of ships) {
    if (ship?.className !== id || typeof ship.isSpaceship !== "boolean" || !Array.isArray(ship.grids)) {
      throw new Error(`Invalid ship entry: ${id}`);
    }
    let scu = 0;
    for (const { w, l, h, maxBox } of ship.grids) {
      if (![w, l, h].every(positive) || (maxBox !== null && ![maxBox?.x, maxBox?.y, maxBox?.z].every(positive))) {
        throw new Error(`Invalid cargo grid: ${id}`);
      }
      scu += w * l * h;
    }
    if (!Number.isSafeInteger(scu) || ship.totalScu !== scu) throw new Error(`Cargo capacity mismatch: ${id}`);
  }
  return catalog;
}

export function compareCatalogs(baseline, candidate, cigLive) {
  checkCatalog(baseline);
  checkCatalog(candidate);
  const build = (version) => Number(version.match(liveVersion)[2]);
  const geometry = ({ grids, totalScu }) => JSON.stringify([
    totalScu, grids.map(({ port, w, l, h, maxBox }) => [port, w, l, h, maxBox?.x, maxBox?.y, maxBox?.z]),
  ]);
  const added = Object.keys(candidate.ships).filter((id) => !Object.hasOwn(baseline.ships, id));
  const removed = Object.keys(baseline.ships).filter((id) => !Object.hasOwn(candidate.ships, id));
  const changed = Object.keys(candidate.ships).filter((id) => {
    const previous = baseline.ships[id];
    const current = candidate.ships[id];
    return previous && (previous.displayName !== current.displayName || geometry(previous) !== geometry(current));
  });
  const status = build(candidate.version) !== build(cigLive) ? "waiting-for-live-data"
    : build(candidate.version) < build(baseline.version) ? "older-than-baseline"
    : build(candidate.version) === build(baseline.version) && !added.length && !removed.length && !changed.length
      ? "current" : "ready-for-review";
  return { status, cigLive, bundled: baseline.version, sourceVersion: candidate.version, added, removed, changed };
}

async function download(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(15_000) });
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
  return response.text();
}

async function main() {
  const output = process.argv[2] ?? "ship-catalog-review";
  const [statusPage, commitResponse, bundled] = await Promise.all([
    download("https://status.robertsspaceindustries.com/"),
    download(`https://api.github.com/repos/${upstream}/commits/main`),
    readFile(new URL("../data/ships.json", import.meta.url), "utf8"),
  ]);
  const cigLive = statusPage.match(liveVersion)?.[0];
  const { sha } = JSON.parse(commitResponse);
  if (!cigLive || !/^[a-f0-9]{40}$/.test(sha ?? "")) throw new Error("Could not identify both the CIG LIVE build and upstream revision");
  const source = `https://raw.githubusercontent.com/${upstream}/${sha}/data/ships.json`;
  const payload = await download(source);
  const report = {
    ...compareCatalogs(JSON.parse(bundled), JSON.parse(payload), cigLive),
    source, sha256: createHash("sha256").update(payload).digest("hex"),
  };
  await mkdir(output, { recursive: true });
  await writeFile(join(output, "report.json"), JSON.stringify(report, null, 2) + "\n");
  if (report.status === "ready-for-review") await writeFile(join(output, "ships.json"), payload);
  console.log(JSON.stringify(report, null, 2));
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  main().catch((error) => { console.error(error.message); process.exitCode = 1; });
}
