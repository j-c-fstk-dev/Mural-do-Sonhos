// Makes the PDF delivered on Hotmart from docs/venda/como-acessar.html.
// Run: node scripts/make-access-pdf.cjs
const path = require("node:path");
const { chromium } = require("playwright");

(async () => {
  const source = path.resolve(__dirname, "../docs/venda/como-acessar.html");
  const target = path.resolve(__dirname, "../docs/venda/como-acessar.pdf");
  // CHROMIUM_PATH: another Chromium, when Playwright's own is missing.
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
  });
  const page = await browser.newPage();
  await page.goto(`file://${source}`);
  await page.pdf({ path: target, format: "A4", printBackground: true });
  await browser.close();
  console.log(target);
})();
