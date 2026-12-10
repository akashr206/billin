import fs from "node:fs";
import path from "node:path";

/**
 * Load environment variables from .env and .env.local without extra dependencies.
 * Existing process.env keys take precedence so CI / hosted shells are not overridden.
 */
export function loadLocalEnv(baseDir = process.cwd()) {
  for (const filename of [".env", ".env.local"]) {
    const filePath = path.join(baseDir, filename);
    if (!fs.existsSync(filePath)) continue;

    const lines = fs.readFileSync(filePath, "utf8").split(/\r?\n/);
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line || line.startsWith("#")) continue;

      const eqIndex = line.indexOf("=");
      if (eqIndex <= 0) continue;

      const key = line.slice(0, eqIndex).trim();
      let value = line.slice(eqIndex + 1).trim();

      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }

      if (process.env[key] === undefined) {
        process.env[key] = value;
      }
    }
  }
}
