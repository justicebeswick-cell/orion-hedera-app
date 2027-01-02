// Release gate: fail when a high or critical advisory has a safe update that
// has not been applied. Advisories whose only "fix" is a breaking change
// (for example downgrading the WalletConnect library) are reported, not
// blocking, because no release could ever pass them.
import { spawnSync } from "node:child_process";

const run = spawnSync("npm", ["audit", "--omit=dev", "--json"], {
  encoding: "utf8",
  maxBuffer: 64 * 1024 * 1024,
  shell: process.platform === "win32",
});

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

const serious = Object.values(report.vulnerabilities).filter(
  (entry) => entry.severity === "high" || entry.severity === "critical",
);
const fixable = serious.filter((entry) => entry.fixAvailable === true);
const waiting = serious.filter((entry) => entry.fixAvailable !== true);

for (const entry of waiting) {
  const fix = entry.fixAvailable
    ? `only fix is ${entry.fixAvailable.name}@${entry.fixAvailable.version}`
    : "no fix published";
  console.log(`::warning::${entry.severity} advisory in ${entry.name} (${fix})`);
}
for (const entry of fixable) {
  console.log(`::error::${entry.severity} advisory in ${entry.name} has a safe update. Run npm audit fix.`);
}

console.log(
  `Dependency check: ${fixable.length} blocking, ${waiting.length} waiting on upstream releases.`,
);
process.exit(fixable.length > 0 ? 1 : 0);
