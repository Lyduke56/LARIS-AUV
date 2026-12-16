// Post-build fix for the static export (Next 16.5, trailingSlash: true).
// The client prefetches segment payloads at flat names such as
//   /settings/__next.settings.__PAGE__.txt
// but the export writes them nested:
//   out/settings/__next.settings/__PAGE__.txt
// A plain static server then answers 404 and navigation falls back to a
// slower path. This copies every nested segment file to its flat name.

import { copyFileSync, existsSync, readdirSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

const OUT = fileURLToPath(new URL("../out/", import.meta.url));
let copied = 0;

function walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (!statSync(p).isDirectory()) continue;
    if (name.startsWith("__next.")) flatten(dir, p);
    else if (name !== "_next") walk(p);
  }
}

function flatten(routeDir, segDir) {
  const stack = [segDir];
  while (stack.length) {
    const d = stack.pop();
    for (const name of readdirSync(d)) {
      const p = join(d, name);
      if (statSync(p).isDirectory()) {
        stack.push(p);
      } else if (name.endsWith(".txt")) {
        const flat = relative(routeDir, p).split(sep).join(".");
        const target = join(routeDir, flat);
        if (!existsSync(target)) {
          copyFileSync(p, target);
          copied++;
        }
      }
    }
  }
}

if (!existsSync(OUT)) {
  console.error("flatten-segments: no out/ folder; run next build first");
  process.exit(1);
}
walk(OUT);
console.log(`flatten-segments: wrote ${copied} flat segment file(s)`);
