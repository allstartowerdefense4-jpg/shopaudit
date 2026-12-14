import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, extname, isAbsolute, relative, resolve } from "node:path";
import process from "node:process";
import { fileURLToPath, URL } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const roots = [root, resolve(root, "docs"), resolve(root, "examples")];
const files = roots.flatMap((dir) =>
  readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && extname(entry.name).toLowerCase() === ".md")
    .map((entry) => resolve(dir, entry.name)),
);
let checked = 0;
const errors = [];
for (const file of files) {
  const source = readFileSync(file, "utf8").replace(/```[\s\S]*?```/g, "");
  for (const match of source.matchAll(/\[[^\]\r\n]+\]\(([^\s)]+)(?:\s+"[^"]*")?\)/g)) {
    const value = match[1];
    if (!value || /^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i.test(value)) continue;
    const target = value.split(/[?#]/u, 1)[0];
    try {
      const path = resolve(dirname(file), decodeURIComponent(target));
      const fromRoot = relative(root, path);
      checked += 1;
      if (fromRoot.startsWith("..") || isAbsolute(fromRoot) || !existsSync(path)) {
        errors.push(`${relative(root, file)}: ${value}`);
      }
    } catch {
      errors.push(`${relative(root, file)}: ${value}`);
    }
  }
}
if (errors.length) {
  process.stderr.write(`Broken or out-of-repository local links:\n${errors.join("\n")}\n`);
  process.exitCode = 1;
} else {
  process.stdout.write(
    `Verified ${checked} relative documentation links across ${files.length} files.\n`,
  );
}
