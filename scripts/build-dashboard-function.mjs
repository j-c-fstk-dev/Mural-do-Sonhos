// Builds one file per Edge Function, with its shared modules, to paste into
// the Supabase dashboard editor: docs/supabase-dashboard/index.ts (mural-plan),
// docs/supabase-dashboard/mural-push.ts and hotmart-webhook.ts.
// Run `node scripts/build-dashboard-function.mjs` after changing a function,
// or with --check to fail when a copy is out of date.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import prettier from "prettier";

const root = fileURLToPath(new URL("..", import.meta.url));
export const dashboardFunctions = {
  "docs/supabase-dashboard/index.ts": {
    name: "mural-plan",
    sources: [
      "supabase/functions/_shared/patience.ts",
      "supabase/functions/_shared/progress.ts",
      "supabase/functions/_shared/trail.ts",
      "supabase/functions/_shared/plan.ts",
      "supabase/functions/_shared/prompts.ts",
      "supabase/functions/_shared/decision.ts",
      "supabase/functions/mural-plan/index.ts",
    ],
  },
  "docs/supabase-dashboard/mural-push.ts": {
    name: "mural-push",
    sources: [
      "supabase/functions/_shared/webpush.ts",
      "supabase/functions/_shared/reminders.ts",
      "supabase/functions/mural-push/index.ts",
    ],
  },
  "docs/supabase-dashboard/hotmart-webhook.ts": {
    name: "hotmart-webhook",
    sources: [
      "supabase/functions/_shared/hotmart.ts",
      "supabase/functions/hotmart-webhook/index.ts",
    ],
  },
};
const localImport = /^import\s[^;]*?from\s+"\.{1,2}\/[^"]+";\n/gms;
const npmImport = /^import\s[^;]*?from\s+"npm:[^"]+";\n/gms;

export async function buildDashboardFunction(
  output = "docs/supabase-dashboard/index.ts",
) {
  const { name, sources } = dashboardFunctions[output];
  const npm = new Set();
  const bodies = sources.map((path) => {
    const text = readFileSync(`${root}${path}`, "utf8");
    for (const line of text.match(npmImport) ?? []) npm.add(line);
    return text.replace(localImport, "").replace(npmImport, "").trim();
  });
  const code = [
    `// Cópia independente de ${name} para colar no editor do Supabase.`,
    "// Gerada por scripts/build-dashboard-function.mjs. Não edite à mão.",
    ...npm,
    ...bodies,
  ].join("\n\n");
  return prettier.format(code, { parser: "typescript" });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  for (const output of Object.keys(dashboardFunctions)) {
    const code = await buildDashboardFunction(output);
    if (process.argv.includes("--check")) {
      if (readFileSync(`${root}${output}`, "utf8") !== code) {
        console.error(
          `${output} está desatualizado. Rode npm run build:dashboard.`,
        );
        process.exit(1);
      }
    } else writeFileSync(`${root}${output}`, code);
  }
}
