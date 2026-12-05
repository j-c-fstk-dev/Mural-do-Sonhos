// Builds docs/supabase-dashboard/index.ts: one file with mural-plan and its
// shared modules, to paste into the Supabase dashboard editor.
// Run `node scripts/build-dashboard-function.mjs` after changing the function,
// or with --check to fail when the copy is out of date.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import prettier from "prettier";

const root = fileURLToPath(new URL("..", import.meta.url));
const output = `${root}docs/supabase-dashboard/index.ts`;
const sources = [
  "supabase/functions/_shared/progress.ts",
  "supabase/functions/_shared/plan.ts",
  "supabase/functions/_shared/prompts.ts",
  "supabase/functions/_shared/decision.ts",
  "supabase/functions/mural-plan/index.ts",
];
const localImport = /^import\s[^;]*?from\s+"\.{1,2}\/[^"]+";\n/gms;
const npmImport = /^import\s[^;]*?from\s+"npm:[^"]+";\n/gms;

export async function buildDashboardFunction() {
  const npm = new Set();
  const bodies = sources.map((path) => {
    const text = readFileSync(`${root}${path}`, "utf8");
    for (const line of text.match(npmImport) ?? []) npm.add(line);
    return text.replace(localImport, "").replace(npmImport, "").trim();
  });
  const code = [
    "// Cópia independente de mural-plan para colar no editor do Supabase.",
    "// Gerada por scripts/build-dashboard-function.mjs. Não edite à mão.",
    ...npm,
    ...bodies,
  ].join("\n\n");
  return prettier.format(code, { parser: "typescript" });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const code = await buildDashboardFunction();
  if (process.argv.includes("--check")) {
    if (readFileSync(output, "utf8") !== code) {
      console.error(
        "docs/supabase-dashboard/index.ts está desatualizado. Rode npm run build:dashboard.",
      );
      process.exit(1);
    }
  } else writeFileSync(output, code);
}
