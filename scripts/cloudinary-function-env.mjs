import { spawn } from "node:child_process";
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const requiredNames = [
  "CLOUDINARY_CLOUD_NAME",
  "CLOUDINARY_API_KEY",
  "CLOUDINARY_API_SECRET",
];
const action = process.argv[2];

if (!["serve", "set-secrets"].includes(action)) {
  console.error("Usage: node scripts/cloudinary-function-env.mjs <serve|set-secrets>");
  process.exit(2);
}

const envText = readFileSync(path.join(root, ".env"), "utf8");
const parsed = new Map();
for (const line of envText.split(/\r?\n/)) {
  const match = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
  if (!match) continue;
  let value = match[2];
  if (value.length >= 2 && ["\"", "'", "`"].includes(value[0]) && value.at(-1) === value[0]) {
    value = value.slice(1, -1);
  }
  parsed.set(match[1], value);
}

const missing = requiredNames.filter((name) => !parsed.get(name));
if (missing.length) {
  console.error(`Missing non-empty Cloudinary settings in .env: ${missing.join(", ")}`);
  process.exit(1);
}

const tempDir = mkdtempSync(path.join(tmpdir(), "sokofresh-cloudinary-"));
const envFile = path.join(tempDir, "cloudinary.env");
writeFileSync(
  envFile,
  requiredNames.map((name) => `${name}=${parsed.get(name)}`).join("\n") + "\n",
  { mode: 0o600 },
);

try {
  const cli = path.join(root, "node_modules", "supabase", "dist", "supabase.js");
  const args = action === "serve"
    ? ["functions", "serve", "cloudinary-sign", "--env-file", envFile]
    : ["secrets", "set", "--env-file", envFile];
  const child = spawn(process.execPath, [cli, ...args], {
    cwd: root,
    stdio: "inherit",
    windowsHide: true,
  });
  const exitCode = await new Promise((resolve, reject) => {
    child.once("error", reject);
    child.once("exit", (code, signal) => resolve(code ?? (signal ? 1 : 0)));
  });
  process.exitCode = Number(exitCode);
} catch (error) {
  console.error(error instanceof Error ? error.message : "Could not run Supabase CLI");
  process.exitCode = 1;
} finally {
  rmSync(tempDir, { recursive: true, force: true });
}
