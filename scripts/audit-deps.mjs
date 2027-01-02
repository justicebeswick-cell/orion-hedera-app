// Release gate: fail only when a high or critical advisory can really be
// removed by a safe update that has not been applied.
//
// npm's own "fix available" flag is not reliable: some npm versions set it for
// packages that `npm audit fix` then leaves untouched. So this script tries the
// safe fix on a throwaway copy of the lock file and compares the result.
// Advisories that survive it (their only fix is a breaking change) are printed
// as warnings, because no release could ever pass them.
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const shell = process.platform === "win32";
const npm = (args, cwd) =>
  spawnSync("npm", args, { cwd, encoding: "utf8", maxBuffer: 64 * 1024 * 1024, shell });

function serious(cwd) {
  const run = npm(["audit", "--omit=dev", "--json"], cwd);
  let report;
  try {
    report = JSON.parse(run.stdout);
  } catch {
    console.error("Dependency check could not read the audit report.");
    console.error(run.stderr || run.stdout);
    process.exit(1);
  }
  if (!report.vulnerabilities) {
    console.error("Dependency check returned no report:", JSON.stringify(report.error ?? report));
    process.exit(1);
  }
  return Object.values(report.vulnerabilities).filter(
    (entry) => entry.severity === "high" || entry.severity === "critical",
  );
}

const before = serious(process.cwd());

const scratch = mkdtempSync(join(tmpdir(), "orion-audit-"));
let after;
try {
  copyFileSync("package.json", join(scratch, "package.json"));
  copyFileSync("package-lock.json", join(scratch, "package-lock.json"));
  npm(["audit", "fix", "--package-lock-only", "--omit=dev", "--ignore-scripts"], scratch);
  after = serious(scratch);
} finally {
  rmSync(scratch, { recursive: true, force: true });
}

const remaining = new Set(after.map((entry) => entry.name));
const fixable = before.filter((entry) => !remaining.has(entry.name));
const waiting = before.filter((entry) => remaining.has(entry.name));

for (const entry of waiting) {
  console.log(`::warning::${entry.severity} advisory in ${entry.name} has no safe update yet`);
}
for (const entry of fixable) {
  console.log(`::error::${entry.severity} advisory in ${entry.name} is removed by a safe update. Run npm audit fix.`);
}
console.log(
  `Dependency check: ${fixable.length} blocking, ${waiting.length} waiting on upstream releases.`,
);
process.exit(fixable.length > 0 ? 1 : 0);
