import { test, expect, type Page } from "@playwright/test";
import fs from "node:fs/promises";
const photo = "tests/e2e/fixtures/icon-512.png";
async function confirmAge(page: Page) {
  await page.getByRole("button", { name: "Pular apresentação" }).click();
  await page.getByLabel("Tenho 16 anos ou mais.").check();
  await page.getByRole("button", { name: "Começar", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Vamos começar?" }),
  ).toBeVisible();
  await page.evaluate(() => {
    location.hash = "/mural";
  });
}

async function openApp(page: Page) {
  await page.goto("/");
  await confirmAge(page);
  await page.getByRole("button", { name: "Escolher um modelo" }).click();
  await page.getByRole("button", { name: "Recortes", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(
    page.getByRole("region", { name: "Passo a passo do mural" }),
  ).toHaveCount(0);
}

async function compactMural(page: Page) {
  return (
    (await page.locator(".book-shell").getAttribute("data-compact-mural")) ===
    "true"
  );
}
async function dockTool(page: Page, name: string) {
  if (!(await compactMural(page))) return;
  const tool = page
    .getByRole("group", { name: "Opções da seleção" })
    .getByRole("button", { name, exact: true });
  await expect(tool).toBeVisible();
  if ((await tool.getAttribute("aria-expanded")) !== "true") await tool.click();
}
async function tapPaper(page: Page) {
  await page.locator(".free-paper").click({ position: { x: 5, y: 5 } });
}
async function openSidebar(page: Page) {
  if (await compactMural(page)) {
    if (
      !(await page
        .getByRole("tab", { name: "Página", exact: true })
        .isVisible())
    )
      await page
        .getByRole("button", { name: "Adicionar foto", exact: true })
        .click();
  } else {
    const menu = page.getByRole("button", { name: "Abrir menu", exact: true });
    if (await menu.isVisible()) await menu.click();
  }
}

async function chooseLayout(page: Page, name: string) {
  await openSidebar(page);
  await page.getByRole("tab", { name: "Página", exact: true }).click();
  await page.getByRole("button", { name: "Trocar o modelo da página" }).click();
  await page.getByRole("button", { name, exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
}

async function uploadPhoto(page: Page) {
  await openSidebar(page);
  await page.getByLabel("Selecionar fotos da galeria").setInputFiles(photo);
  await page.getByRole("button", { name: "Selecionar foto: icon-512" }).click();
  await page
    .getByRole("button", { name: "Colocar no espaço 1", exact: true })
    .click();
  await expect(page.locator(".mural-card img")).toHaveCount(1);
}
async function navigate(page: Page, path: string) {
  await page.evaluate((value) => {
    location.hash = value;
  }, path);
}

test("quick mural: upload, touch placement, five layouts, edit, export and reopen", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await openApp(page);
  await uploadPhoto(page);
  for (const name of [
    "Essencial",
    "Instantes",
    "Mosaico",
    "Horizonte",
    "Recortes",
  ]) {
    await chooseLayout(page, name);
    await expect(page.locator(".mural-card img")).toHaveCount(1);
  }
  // Touching a card shows its options right next to it.
  await page.locator('[data-slot="0"] .mural-card').click();
  await expect(
    page.getByRole("toolbar", { name: "Opções da foto" }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Editar cartão 1", exact: true })
    .click();
  await page.getByLabel("O que aparece na foto?").fill("Meu estúdio criativo");
  await page.getByLabel("Legenda").fill("Um lugar para criar");
  await page.getByRole("button", { name: "Salvar cartão" }).click();
  await expect(
    page.getByText("Um lugar para criar", { exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Mover recorte 1 para frente" })
    .click();
  await expect(page.locator('[data-slot="1"] .mural-card')).toBeVisible();
  const download = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Baixar esta página em PNG", exact: true })
    .click();
  const file = await download;
  expect(file.suggestedFilename()).toBe("meu-mural-dos-sonhos.png");
  const bytes = await fs.readFile((await file.path())!);
  expect(bytes.subarray(1, 4).toString()).toBe("PNG");
  await page.reload();
  await expect(page.locator('[data-slot="1"] .mural-card img')).toHaveAttribute(
    "alt",
    "Meu estúdio criativo",
  );
  await expect(
    page.getByText("Um lugar para criar", { exact: true }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  expect(errors).toEqual([]);
  await page.screenshot({
    path: `work/mural-${test.info().project.name}.png`,
    fullPage: true,
  });
});

test("desktop dragging or mobile tapping places a gallery image in a template", async ({
  page,
}, info) => {
  await openApp(page);
  await openSidebar(page);
  await page.getByLabel("Selecionar fotos da galeria").setInputFiles(photo);
  await expect(
    page.getByRole("button", { name: "Selecionar foto: icon-512" }),
  ).toBeVisible();
  if (info.project.name === "mobile") {
    await page.getByRole("button", { name: "Selecionar foto: icon-512" }).tap();
    await page
      .getByRole("button", { name: "Colocar no espaço 1", exact: true })
      .tap();
  } else
    await page
      .getByRole("button", { name: "Selecionar foto: icon-512" })
      .dragTo(page.locator('[data-slot="2"]'));
  await expect(
    page.locator(
      info.project.name === "mobile"
        ? '[data-slot="0"] .mural-card img'
        : '[data-slot="2"] .mural-card img',
    ),
  ).toBeVisible();
});

test("complete backup round-trip includes original photos and rejects malformed backup", async ({
  page,
}) => {
  await openApp(page);
  await uploadPhoto(page);
  await navigate(page, "/ajustes");
  const download = page.waitForEvent("download");
  // Each card of Cópias e ajustes opens from its title.
  await page.getByText("Guardar uma cópia", { exact: true }).click();
  await page.getByRole("button", { name: "Baixar cópia", exact: true }).click();
  const backup = await download;
  expect(backup.suggestedFilename()).toMatch(
    /^mural-dos-sonhos-copia-\d{4}-\d{2}-\d{2}\.json$/,
  );
  // The settings card shows a preview of the last copy.
  await expect(page.getByText(/Última cópia: hoje/)).toBeVisible();
  const contents = await fs.readFile((await backup.path())!);
  const payload = JSON.parse(contents.toString());
  expect(payload.assets).toHaveLength(1);
  expect(payload.workspace.cards).toHaveLength(1);
  page.on("dialog", (dialog) => dialog.accept());
  // Deleting everything waits behind "Outras opções".
  await page.getByText("Outras opções", { exact: true }).click();
  await page.getByRole("button", { name: "Apagar todos os dados" }).click();
  await page.getByRole("button", { name: "Pular apresentação" }).click();
  await page.getByLabel("Tenho 16 anos ou mais.").check();
  await page.getByRole("button", { name: "Começar", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Vamos começar?" }),
  ).toBeVisible();
  await page.evaluate(() => {
    location.hash = "/mural";
  });
  await page.getByRole("button", { name: "Escolher um modelo" }).click();
  await page.getByRole("button", { name: "Recortes", exact: true }).click();
  await expect(page.locator(".mural-card")).toHaveCount(0);
  await navigate(page, "/ajustes");
  await page.getByLabel("Arquivo da cópia").setInputFiles({
    name: "backup.json",
    mimeType: "application/json",
    buffer: contents,
  });
  await expect(
    page.getByRole("status").filter({ hasText: "Cópia aberta" }),
  ).toBeVisible();
  await navigate(page, "/mural");
  await expect(page.locator(".mural-card img")).toHaveCount(1);
  await navigate(page, "/ajustes");
  await page.getByLabel("Arquivo da cópia").setInputFiles({
    name: "bad.json",
    mimeType: "application/json",
    buffer: Buffer.from('{"format":"invalid"}'),
  });
  await expect(
    page.getByRole("alert").filter({ hasText: "não é uma cópia válida" }),
  ).toBeVisible();
  await navigate(page, "/mural");
  await expect(page.locator(".mural-card img")).toHaveCount(1);
});

test("optional goals, actions, history and weekly review persist", async ({
  page,
}) => {
  await openApp(page);
  await navigate(page, "/plano");
  // First use asks for the dream before goals.
  await expect(page.getByText("Minhas metas")).toHaveCount(0);
  await page.getByRole("button", { name: "Escrever meu sonho" }).click();
  await page
    .getByLabel("O que você quer fazer um dia?")
    .fill("Trabalhar com ilustração");
  await page.getByRole("button", { name: "Salvar sonho" }).click();
  await page.getByRole("button", { name: "Criar primeira meta" }).click();
  await page.getByLabel("O que você quer conseguir?").fill("Montar portfólio");
  await page.getByRole("button", { name: "Salvar meta" }).click();
  await page.getByRole("button", { name: "Adicionar passo" }).click();
  await page
    .getByLabel("O que você vai fazer?")
    .fill("Escolher três trabalhos");
  await page.getByRole("button", { name: "Salvar passo" }).click();
  await navigate(page, "/hoje");
  await page.getByRole("button", { name: "Escolher para hoje" }).click();
  await expect(
    page.getByRole("heading", { name: "Escolher três trabalhos" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Fiz esse passo" }).click();
  await navigate(page, "/historico");
  await expect(page.getByText("Passo feito", { exact: true })).toBeVisible();
  await expect(page.getByText("Mudou de dia", { exact: true })).toBeVisible();
  await navigate(page, "/revisao");
  await page.getByLabel("O que deu certo?").fill("Separei meus trabalhos");
  await page
    .getByLabel("O que você quer tentar agora?")
    .fill("Reservar dez minutos amanhã");
  await page.getByRole("button", { name: "Salvar minha semana" }).click();
  await expect(
    page.getByText("Sua semana foi salva.", { exact: false }),
  ).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("O que deu certo?")).toHaveValue(
    "Separei meus trabalhos",
  );
});

test("PWA serves interface and local photos after going offline", async ({
  page,
  context,
}) => {
  await openApp(page);
  await uploadPhoto(page);
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.reload();
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator(".book-page-title")).toBeVisible();
  await expect(page.locator(".mural-card img")).toBeVisible();
  await expect(page.getByText("Sem conexão", { exact: true })).toBeVisible();
});

test("the staircase guide builds the plan one stage at a time", async ({
  page,
}) => {
  await openApp(page);
  await navigate(page, "/jornada");
  await expect(
    page.getByRole("img", { name: /passos embaixo, metas no meio/ }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Começar" }).click();
  await expect(page.getByText("Etapa 1 de 8 · Meu sonho")).toBeVisible();
  await page
    .getByLabel("Um dia eu quero…")
    .fill("um dia eu quero aprender a desenhar");
  await page.getByRole("button", { name: "Sim", exact: true }).click();
  await page.getByRole("button", { name: "Continuar", exact: true }).click();

  await page.getByRole("button", { name: "Feliz" }).click();
  await page.getByRole("button", { name: "Continuar", exact: true }).click();

  // A goal that fails the test gets a tip and can be rewritten.
  await expect(page.getByRole("img", { name: /Metas/ })).toBeVisible();
  await page.getByLabel("Uma meta", { exact: true }).fill("desenhar melhor");
  await page.getByRole("button", { name: "Adicionar" }).click();
  await page.getByRole("button", { name: "Ainda não" }).click();
  await expect(page.getByText(/terminar 10 desenhos/)).toBeVisible();
  await page.getByRole("button", { name: "Mudar o texto" }).click();
  await page
    .getByLabel("Uma meta", { exact: true })
    .fill("terminar 10 desenhos");
  await page.getByRole("button", { name: "Adicionar" }).click();
  await page.getByRole("button", { name: "Sim", exact: true }).click();
  await expect(page.locator(".stair-items li")).toHaveText([
    "Terminar 10 desenhos",
  ]);
  await page.getByRole("button", { name: "Continuar", exact: true }).click();

  await page.getByLabel(/Uma etapa/).fill("Desenhar 3 árvores");
  await page.getByRole("button", { name: "Adicionar" }).click();
  await page.getByRole("button", { name: "Sim", exact: true }).click();
  await page.getByRole("button", { name: "Continuar", exact: true }).click();

  await expect(page.getByText("Para: Desenhar 3 árvores")).toBeVisible();
  await page.getByRole("button", { name: "Separar…" }).click();
  await expect(page.getByLabel("Um passo")).toHaveValue("Separar ");
  await page.getByLabel("Um passo").fill("Separar lápis e papel");
  await page.getByRole("button", { name: "Adicionar" }).click();
  await page.getByRole("button", { name: "Sim", exact: true }).click();
  await page.getByRole("button", { name: "Continuar", exact: true }).click();

  await page.getByRole("button", { name: "Esquecer" }).click();
  await page
    .getByLabel("Se isso acontecer, então eu…")
    .fill("deixo um bilhete no espelho");
  await page.getByRole("button", { name: "Continuar", exact: true }).click();

  await expect(
    page.getByText("Primeiro passo: Separar lápis e papel"),
  ).toBeVisible();
  await page.locator(".stair-days label", { hasText: "Hoje" }).click();
  await expect(page.getByRole("radio", { name: "Hoje" })).toBeChecked();
  await page.getByRole("button", { name: "Continuar", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Sua escada está pronta! ✦" }),
  ).toBeVisible();
  await expect(page.locator(".stair-summary")).toContainText(
    "Aprender a desenhar",
  );
  await expect(page.locator(".stair-summary")).toContainText(
    "Separar lápis e papel",
  );

  await navigate(page, "/hoje");
  await expect(page.getByText("Separar lápis e papel").first()).toBeVisible();
  // With a plan, the home asks the question of the day and offers to redo.
  await expect(
    page.getByRole("heading", { name: "Vamos começar?" }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("link", { name: "Mudar meu sonho ou minhas metas" }),
  ).toBeVisible();
  await navigate(page, "/plano");
  // The parts of the dream are titles until opened.
  await expect(page.locator(".goal-card")).toHaveCount(0);
  await page.getByRole("button", { name: "Minhas metas" }).click();
  // The bigger goal is a short card; its small goal waits in "Ver tudo".
  await expect(page.locator(".goal-card")).toHaveCount(1);
  await page.getByRole("button", { name: "Ver tudo" }).click();
  await expect(page.locator("dialog.goal-sheet .goal-stage")).toHaveCount(1);
  await page.keyboard.press("Escape");

  // Coming back continues from the plan, without repeating anything.
  await navigate(page, "/jornada");
  await page.getByRole("button", { name: "Continuar de onde parei" }).click();
  await expect(
    page.getByRole("heading", { name: "Sua escada está pronta! ✦" }),
  ).toBeVisible();
  await navigate(page, "/plano");
  // The parts of the dream are titles until opened.
  await expect(page.locator(".goal-card")).toHaveCount(0);
  await page.getByRole("button", { name: "Minhas metas" }).click();
  // The bigger goal is a short card; its small goal waits in "Ver tudo".
  await expect(page.locator(".goal-card")).toHaveCount(1);
  await page.getByRole("button", { name: "Ver tudo" }).click();
  await expect(page.locator("dialog.goal-sheet .goal-stage")).toHaveCount(1);
  await page.keyboard.press("Escape");
});

test("invalid image preserves gallery; removing a card preserves its original photo", async ({
  page,
}) => {
  await openApp(page);
  await uploadPhoto(page);
  await openSidebar(page);
  await page.getByLabel("Selecionar fotos da galeria").setInputFiles({
    name: "invalid.png",
    mimeType: "image/png",
    buffer: Buffer.from("not a picture"),
  });
  await expect(
    page
      .getByRole("alert")
      .filter({ hasText: "Não foi possível abrir essa imagem" }),
  ).toBeVisible();
  await expect(page.locator(".mural-card img")).toHaveCount(1);
  page.on("dialog", (dialog) => dialog.accept());
  if (
    await page.getByRole("button", { name: "Fechar barra lateral" }).isVisible()
  )
    await page
      .getByRole("button", { name: "Fechar menu", exact: true })
      .click();
  await page.locator('[data-slot="0"] .mural-card').click();
  await page
    .getByRole("button", { name: "Retirar recorte 1 do mural", exact: true })
    .click();
  await expect(page.locator(".mural-card")).toHaveCount(0);
  await openSidebar(page);
  await expect(
    page.getByRole("button", { name: "Selecionar foto: icon-512" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Selecionar foto: icon-512" }).click();
  await page
    .getByRole("button", { name: "Colocar no espaço 2", exact: true })
    .click();
  await expect(page.locator('[data-slot="1"] .mural-card img')).toHaveCount(1);
});

async function drag(
  page: Page,
  target: ReturnType<Page["locator"]>,
  dx: number,
  dy: number,
  touch: boolean,
) {
  await target.scrollIntoViewIfNeeded();
  const rect = (await target.boundingBox())!;
  const x = Math.round(rect.x + rect.width / 2);
  const y = Math.round(rect.y + rect.height / 2);
  if (touch) {
    const session = await page.context().newCDPSession(page);
    await session.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [{ x, y }],
    });
    await session.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: [{ x: x + dx, y: y + dy }],
    });
    await session.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
    await session.detach();
  } else {
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + dx, y + dy, { steps: 7 });
    await page.mouse.up();
  }
}

test("tour, book pages, transforms, typography and PNG persist", async ({
  page,
}, info) => {
  page.setDefaultTimeout(8000);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  await confirmAge(page);
  await page.getByRole("button", { name: "Escolher um modelo" }).click();
  await page.getByRole("button", { name: "Livre", exact: true }).click();
  if (await compactMural(page))
    await page.getByRole("button", { name: "Abrir menu" }).click();
  await page
    .getByRole("button", { name: "Como funciona o Mural dos Sonhos" })
    .click();
  for (const title of [
    "Bem-vindo ao Mural dos Sonhos",
    "Escreva seus sonhos",
    "Monte seu mural",
  ]) {
    await expect(page.getByRole("heading", { name: title })).toBeVisible();
    await page.getByRole("button", { name: "Próximo", exact: true }).click();
  }
  await page.getByRole("button", { name: "Entendi", exact: true }).click();
  const closeMenu = page.getByRole("button", { name: "Fechar menu" });
  if ((await compactMural(page)) && (await closeMenu.isVisible()))
    await closeMenu.click();

  await expect(
    page.getByRole("region", { name: "Editor livre" }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Passo a passo do mural", exact: true })
    .click();
  await expect(
    page.getByRole("complementary", { name: "Menu e biblioteca" }),
  ).toBeVisible();
  if (!(await compactMural(page)))
    await expect(
      page.getByRole("complementary", { name: "Painel de edição" }),
    ).toBeVisible();
  const guide = page.getByRole("region", { name: "Passo a passo do mural" });
  for (const target of [
    "layout",
    "photos",
    "text",
    "stickers",
    "sheet",
    "shapes",
    "format",
    "layers",
    "paper",
    "first-dream",
    "first-format",
    "pages",
    "share",
  ]) {
    await expect(
      page
        .locator(
          `[data-guide="${target}"]${target === "format" ? ", #book-inspector, .free-paper" : ""}`,
        )
        .and(page.locator('[data-guide-active="true"]')),
    ).toBeVisible();
    if (target !== "share")
      await guide
        .getByRole("button", { name: "Continuar", exact: true })
        .click();
  }
  await guide.getByRole("button", { name: "Pronto", exact: true }).click();
  await expect(guide).toHaveCount(0);

  await openSidebar(page);
  await page.getByRole("tab", { name: "Fotos", exact: true }).click();
  await page.getByLabel("Escolher fotos do aparelho").setInputFiles(photo);
  await page
    .getByRole("button", { name: "Adicionar foto: icon-512", exact: true })
    .click();
  const photoItem = page.getByRole("button", {
    name: "Foto: icon-512",
    exact: true,
  });
  const photoBox = page.locator(".book-element").filter({ has: photoItem });
  await expect(photoItem).toBeVisible();
  const width = await photoBox.evaluate((element) => element.style.width);
  const ratioOf = () =>
    photoBox.evaluate((element) => {
      const { width, height } = element.getBoundingClientRect();
      return Math.round((width / height) * 100) / 100;
    });
  const ratio = await ratioOf();
  // Photos keep their proportion: only the corners resize them.
  await expect(
    page.getByRole("button", { name: "Redimensionar e", exact: true }),
  ).toHaveCount(0);
  await drag(
    page,
    page.getByRole("button", { name: "Redimensionar se", exact: true }),
    28,
    10,
    info.project.name === "mobile",
  );
  await expect
    .poll(() => photoBox.evaluate((element) => element.style.width))
    .not.toBe(width);
  expect(Math.abs((await ratioOf()) - ratio)).toBeLessThan(0.03);
  await drag(
    page,
    page.getByRole("button", { name: "Arraste para girar" }),
    38,
    21,
    info.project.name === "mobile",
  );
  await expect
    .poll(() => photoBox.evaluate((element) => element.style.transform))
    .not.toBe("rotate(0deg)");
  const initialPosition = await photoBox.evaluate(
    (element) => element.style.left,
  );
  await drag(page, photoItem, -32, 22, info.project.name === "mobile");
  await expect
    .poll(() => photoBox.evaluate((element) => element.style.left))
    .not.toBe(initialPosition);

  await openSidebar(page);
  await page.getByRole("tab", { name: "Texto", exact: true }).click();
  for (const category of [
    "Viagens",
    "Natureza",
    "Vida e conquistas",
    "Recortes e fitas",
    "Sonhos",
  ]) {
    await page
      .getByRole("combobox", { name: "Categoria", exact: true })
      .selectOption({ label: category });
    await expect(page.locator(".free-sticker-picker button")).toHaveCount(10);
  }
  await page
    .getByRole("complementary", { name: "Menu e biblioteca" })
    .getByRole("button", { name: "Estrela", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Figurinha: Estrela", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await openSidebar(page);
  await page.getByRole("tab", { name: "Texto", exact: true }).click();
  await page.getByRole("button", { name: "Frase curta" }).click();
  await page.getByRole("button", { name: "Editar texto na folha" }).click();
  const inline = page.getByRole("textbox", { name: "Escreva na folha" });
  await inline.fill("Um sonho de praia");
  await page
    .locator(".book-inline-text")
    .getByRole("button", { name: "Pronto" })
    .click();
  await expect(
    page.getByRole("button", { name: "Texto: Um sonho de praia" }),
  ).toBeVisible();
  // A photo's options open right next to it.
  await photoItem.click();
  const photoBar = page.getByRole("toolbar", { name: "Opções da foto" });
  await photoBar.getByRole("button", { name: "Moldura" }).click();
  await expect(page.getByRole("group", { name: "Molduras" })).toBeVisible();
  await page.keyboard.press("Escape");
  // Touching the paper puts the bar away; nothing stays covered by it.
  await tapPaper(page);
  await expect(photoBar).toBeHidden();
  await page
    .getByRole("button", { name: "Texto: Um sonho de praia", exact: true })
    .click();
  await expect(
    page.getByRole("toolbar", { name: "Opções do texto" }),
  ).toBeVisible();
  if (await compactMural(page))
    await expect(page.locator("#book-inspector")).toBeHidden();
  await dockTool(page, "Editar texto");
  const note = page.getByRole("textbox", {
    name: "O que está escrito",
    exact: true,
  });
  await expect(note).toHaveValue("Um sonho de praia");
  if (await compactMural(page)) {
    await note.focus();
    await page.evaluate(() => {
      const viewport = window.visualViewport!;
      Object.defineProperty(viewport, "height", {
        configurable: true,
        value: window.innerHeight - 230,
      });
      viewport.dispatchEvent(new Event("resize"));
    });
    await expect(page.locator(".book-mobile-dock")).toHaveCSS(
      "bottom",
      "230px",
    );
    await expect(note).toBeFocused();
    await page.evaluate(() => {
      const viewport = window.visualViewport!;
      Reflect.deleteProperty(viewport, "height");
      viewport.dispatchEvent(new Event("resize"));
    });
  }
  await note.fill("Meu ateliê\nUm jardim para criar");
  await note.blur();
  await dockTool(page, "Letra");
  await page
    .getByRole("combobox", { name: "Letra do texto", exact: true })
    .selectOption("handwritten");
  await dockTool(page, "Estilo");
  await page.getByRole("button", { name: "Negrito", exact: true }).click();
  await page.getByRole("button", { name: "Sublinhado", exact: true }).click();
  const alignRight = page.getByRole("button", { name: "Alinhar à direita" });
  const alignLeft = page.getByRole("button", { name: "Alinhar à esquerda" });
  await expect(alignLeft).toHaveAttribute("aria-pressed", "true");
  await alignRight.click();
  await expect(alignRight).toHaveAttribute("aria-pressed", "true");
  // Undo brings back only the last change: the alignment, not the bold.
  await page.getByRole("button", { name: "Desfazer", exact: true }).click();
  await expect(alignLeft).toHaveAttribute("aria-pressed", "true");
  await expect(
    page.getByRole("button", { name: "Negrito", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Alinhar no centro" }).click();
  await page
    .getByRole("combobox", { name: "Lista", exact: true })
    .selectOption("numbered");
  const curve = page.getByRole("slider", {
    name: "Curvar o texto",
    exact: true,
  });
  await curve.press("ArrowRight");
  await expect(curve).toHaveValue("5");
  const textBackground = page.getByRole("combobox", {
    name: "Fundo do texto",
  });
  await expect(textBackground).toHaveValue("transparent");
  await textBackground.selectOption("filled");
  await page.getByLabel("Cor do fundo do texto").fill("#f1aabc");
  const noteArt = page.locator(".free-item-text canvas");
  await expect
    .poll(() =>
      noteArt.evaluate((canvas: HTMLCanvasElement) =>
        Array.from(canvas.getContext("2d")!.getImageData(1, 1, 1, 1).data),
      ),
    )
    .toEqual([241, 170, 188, 255]);

  await dockTool(page, "Ordem na folha");
  const layers = page.getByRole("list", { name: "Da frente para trás" });
  await layers.getByRole("button", { name: "icon-512" }).click();
  await dockTool(page, "Ordem na folha");
  await page.getByRole("button", { name: "Trazer para frente" }).click();
  await expect(layers.getByRole("listitem").nth(1)).toHaveText("icon-512");

  if (await compactMural(page)) {
    await page.getByRole("button", { name: "Recolher opções" }).click();
    await tapPaper(page);
    await dockTool(page, "Formas");
  }
  await page.getByRole("button", { name: "Hexágono", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Forma: Hexágono" }),
  ).toBeVisible();
  if (await compactMural(page)) await tapPaper(page);
  await dockTool(page, "Título");
  await page.getByLabel("Título da página").fill("Minha primeira folha");
  await page.getByLabel("Título da página").blur();
  await page.getByLabel("Fonte do título").selectOption("mono");
  await dockTool(page, "Fundo");
  await page.getByRole("button", { name: "Piquenique", exact: true }).click();
  await expect(page.locator(".free-paper")).toHaveAttribute(
    "data-texture",
    "gingham",
  );
  await expect(
    page.getByRole("heading", { name: "Minha primeira folha" }),
  ).toBeVisible();
  if (await compactMural(page))
    await page.getByRole("button", { name: "Recolher opções" }).click();
  else await page.getByRole("button", { name: "Fechar ferramentas" }).click();

  await page.getByRole("button", { name: "Adicionar página" }).click();
  await expect(page.getByText("Página 2 de 2", { exact: true })).toBeVisible();
  await expect(photoItem).toHaveCount(0);
  await openSidebar(page);
  await page.getByRole("tab", { name: "Fotos", exact: true }).click();
  await page.getByRole("button", { name: "Adicionar foto: icon-512" }).click();
  await expect(photoItem).toHaveAttribute("aria-pressed", "true");
  await chooseLayout(page, "Mosaico");
  await expect(page.locator(".mural-grid.mosaic")).toBeVisible();
  await chooseLayout(page, "Livre");
  await expect(photoItem).toBeVisible();
  await page
    .getByRole("button", { name: "Página anterior", exact: true })
    .click();
  await expect(page.locator(".book-page-status")).toHaveText(
    "Minha primeira folha 1 de 2",
  );
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Minha primeira folha" }),
  ).toBeVisible();
  await expect(page.locator(".free-item")).toHaveCount(4);
  await expect(page.getByRole("dialog")).toHaveCount(0);

  const download = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Baixar esta página em PNG", exact: true })
    .click();
  const file = await download;
  const bytes = await fs.readFile((await file.path())!);
  expect(bytes.subarray(1, 4).toString()).toBe("PNG");
  expect([bytes.readUInt32BE(16), bytes.readUInt32BE(20)]).toEqual([
    2000, 1500,
  ]);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  expect(errors).toEqual([]);
  await page.evaluate(() => scrollTo(0, 0));
  await page.screenshot({
    path: `work/caderno-${info.project.name}.png`,
    scale: "css",
  });
  await navigate(page, "/ajustes");
  const backupDownload = page.waitForEvent("download");
  // Each card of Cópias e ajustes opens from its title.
  await page.getByText("Guardar uma cópia", { exact: true }).click();
  await page.getByRole("button", { name: "Baixar cópia", exact: true }).click();
  const backupFile = await backupDownload;
  const backup = JSON.parse(
    await fs.readFile((await backupFile.path())!, "utf-8"),
  );
  expect(backup.workspace.pages).toHaveLength(1);
  expect(backup.workspace.pages[0].free_items).toHaveLength(1);
  expect(
    backup.workspace.free_items.find(
      (item: { kind: string }) => item.kind === "text",
    ),
  ).toMatchObject({
    body: "Meu ateliê\nUm jardim para criar",
    font: "handwritten",
    bold: true,
    underline: true,
    list: "numbered",
    curve: 5,
    backgroundMode: "filled",
    backgroundColor: "#f1aabc",
  });
});

test("tablet keeps the sheet beside a hierarchical library and tools at the bottom", async ({
  page,
}) => {
  await page.setViewportSize({ width: 820, height: 1080 });
  await page.goto("/");
  await confirmAge(page);
  await page.getByRole("button", { name: "Escolher um modelo" }).click();
  await page.getByRole("button", { name: "Livre", exact: true }).click();
  await openSidebar(page);
  const sidebar = page.getByRole("complementary", {
    name: "Menu e biblioteca",
  });
  await expect(
    sidebar.getByRole("tab", { name: "Fotos", exact: true }),
  ).toBeVisible();
  const paper = page.locator(".free-paper");
  expect((await paper.boundingBox())!.x).toBeGreaterThan(
    (await sidebar.boundingBox())!.width,
  );
  await sidebar.getByRole("button", { name: "Voltar à navegação" }).click();
  await expect(
    sidebar.getByRole("link", { name: "Início", exact: true }),
  ).toBeVisible();
  await expect(
    sidebar.getByRole("tab", { name: "Fotos", exact: true }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Fechar menu", exact: true }).click();
  await page.getByRole("button", { name: "Abrir menu", exact: true }).click();
  await expect(
    sidebar.getByRole("link", { name: "Início", exact: true }),
  ).toBeVisible();
  await sidebar.getByRole("link", { name: "Meu mural", exact: true }).click();
  await expect(sidebar).toBeHidden();

  await tapPaper(page);
  const dock = page.getByRole("complementary", {
    name: "Ferramentas do mural",
  });
  await expect(dock).toBeVisible();
  const dockBox = (await dock.boundingBox())!;
  expect(Math.abs(dockBox.y + dockBox.height - 1080)).toBeLessThan(2);
  await dockTool(page, "Título");
  await page.getByLabel("Título da página").fill("Meu mural no tablet");
  await tapPaper(page);
  await expect(dock).toBeHidden();
  await tapPaper(page);
  await expect(
    dock.getByRole("button", { name: "Fundo", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Meu mural no tablet" }),
  ).toBeVisible();
});

test("auto assembly uses the layout, keeps its cards and exports a custom paper", async ({
  page,
}) => {
  await openApp(page);
  await chooseLayout(page, "Horizonte");
  async function image(
    name: string,
    width: number,
    height: number,
    color: string,
  ) {
    const encoded = await page.evaluate(
      ({ width, height, color }) => {
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d")!;
        ctx.fillStyle = color;
        ctx.fillRect(0, 0, width, height);
        return canvas.toDataURL().split(",")[1];
      },
      { width, height, color },
    );
    return {
      name,
      mimeType: "image/png",
      buffer: Buffer.from(encoded, "base64"),
    };
  }
  const images = await Promise.all([
    image("Retrato.png", 80, 180, "#a43172"),
    image("Paisagem.png", 240, 80, "#d07832"),
    image("Praia.png", 160, 120, "#5772a8"),
  ]);
  const pattern = await image("Estampa da marca.png", 80, 80, "#229952");

  await page
    .getByRole("button", { name: "Montar com fotos", exact: true })
    .click();
  await page.getByLabel("Carregar fotos para montar").setInputFiles(images);
  await page.getByRole("checkbox", { name: "Praia", exact: true }).uncheck();
  await page
    .getByRole("dialog", { name: "Montar com fotos" })
    .getByRole("combobox", { name: "Moldura da foto" })
    .selectOption("polaroid");
  await page
    .getByRole("button", { name: "Montar página", exact: true })
    .click();
  await expect(page.locator('[data-slot="0"] img')).toHaveAttribute(
    "alt",
    "Paisagem",
  );
  await expect(page.locator('.mural-card[data-frame="polaroid"]')).toHaveCount(
    2,
  );

  await page
    .getByRole("button", { name: "Montar com fotos", exact: true })
    .click();
  await page.getByRole("button", { name: "Escolher todas" }).click();
  await page
    .getByRole("button", { name: "Montar página", exact: true })
    .click();
  await expect(page.locator('[data-slot="0"] img')).toHaveAttribute(
    "alt",
    "Paisagem",
  );
  await expect(page.locator('[data-slot="2"] img')).toHaveAttribute(
    "alt",
    "Praia",
  );

  await page
    .getByRole("button", { name: "Adicionar página", exact: true })
    .click();
  await expect(
    page.getByRole("region", { name: "Editor livre" }),
  ).toBeVisible();
  const tools = page.getByRole("button", {
    name: "Abrir ferramentas",
    exact: true,
  });
  if (await tools.isVisible()) await tools.click();
  if (await compactMural(page)) await tapPaper(page);
  await dockTool(page, "Fundo");
  await page.getByLabel("Colocar uma imagem de fundo").setInputFiles(pattern);
  await expect(page.locator(".book-leaf")).toHaveAttribute(
    "data-pattern",
    "true",
  );
  const paper = page.locator(
    ".book-leaf .free-paper, .book-leaf .template-paper",
  );
  await expect(paper.first()).toHaveCSS("background-repeat", "no-repeat");
  await expect(paper.first()).toHaveCSS("background-size", "cover");
  await page.getByRole("button", { name: "Repetir, como estampa" }).click();
  await expect(page.locator(".book-leaf")).toHaveAttribute(
    "data-pattern-fit",
    "repeat",
  );
  await expect(paper.first()).toHaveCSS("background-repeat", "repeat");
  await page.getByRole("button", { name: "Sem cortar" }).click();
  await expect(paper.first()).toHaveCSS("background-size", "contain");
  await page.getByRole("button", { name: "Cobrir a folha" }).click();
  await expect(paper.first()).toHaveCSS("background-size", "cover");
  await dockTool(page, "Título");
  await page
    .getByRole("combobox", { name: "Fonte do título" })
    .selectOption("collage");
  await expect(page.locator(".book-page-title")).toHaveCSS(
    "font-family",
    /Barriecito/,
  );

  await page
    .getByRole("button", { name: "Montar com fotos", exact: true })
    .click();
  await page.getByRole("button", { name: "Escolher todas" }).click();
  await page
    .getByRole("dialog", { name: "Montar com fotos" })
    .getByRole("combobox", { name: "Moldura da foto" })
    .selectOption("polaroid");
  await page
    .getByRole("button", { name: "Montar página", exact: true })
    .click();
  const photos = page.locator('.free-item[data-frame="polaroid"]');
  await expect(photos).toHaveCount(3);
  const rectangles = await photos.evaluateAll((items) =>
    items.map((item) => {
      const r = item.getBoundingClientRect();
      return { left: r.left, right: r.right, top: r.top, bottom: r.bottom };
    }),
  );
  for (const [i, box] of rectangles.entries()) {
    for (const next of rectangles.slice(i + 1))
      expect(
        box.left < next.right &&
          box.right > next.left &&
          box.top < next.bottom &&
          box.bottom > next.top,
      ).toBe(false);
  }

  await openSidebar(page);
  await page.getByRole("tab", { name: "Texto", exact: true }).click();
  await page
    .getByRole("combobox", { name: "Categoria" })
    .selectOption({ label: "Mesa de scrapbook" });
  await page
    .getByRole("button", { name: "Etiqueta kraft", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Figurinha: Etiqueta kraft" }),
  ).toBeVisible();

  await page.reload();
  await expect(page.locator(".book-leaf")).toHaveAttribute(
    "data-pattern",
    "true",
  );
  await expect(photos).toHaveCount(3);
  const pendingPng = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Baixar esta página em PNG", exact: true })
    .click();
  const png = await pendingPng;
  const bytes = await fs.readFile((await png.path())!);
  const pixel = await page.evaluate(async (base64) => {
    const img = await createImageBitmap(
      new Blob([Uint8Array.from(atob(base64), (char) => char.charCodeAt(0))], {
        type: "image/png",
      }),
    );
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d")!;
    ctx.drawImage(img, 0, 0);
    return Array.from(ctx.getImageData(0, 0, 1, 1).data);
  }, bytes.toString("base64"));
  expect(pixel[1]).toBeGreaterThan(130);
  expect(pixel[0]).toBeLessThan(55);
  expect(pixel[3]).toBe(255);

  await navigate(page, "/ajustes");
  const pendingBackup = page.waitForEvent("download");
  // Each card of Cópias e ajustes opens from its title.
  await page.getByText("Guardar uma cópia", { exact: true }).click();
  await page.getByRole("button", { name: "Baixar cópia", exact: true }).click();
  const backup = await pendingBackup;
  const payload = JSON.parse(await fs.readFile((await backup.path())!, "utf8"));
  const { id: patternId } = payload.workspace.patterns[0];
  expect(payload.workspace.pages[0].paper.patternId).toBe(patternId);
  expect(
    payload.assets.some((asset: { id: string }) => asset.id === patternId),
  ).toBe(true);
});

test("installation settings offer device guides, a native prompt and a valid manifest", async ({
  page,
}) => {
  await openApp(page);
  await navigate(page, "/ajustes");
  const section = page.locator(".install-app");
  await section.getByText("Instalar o app", { exact: true }).click();
  await section.getByText("Android · Chrome", { exact: true }).click();
  await expect(section.getByText(/Instalar e criar atalho/)).toBeVisible();
  await section.getByText("iPhone e iPad · Safari", { exact: true }).click();
  await expect(
    section.getByText("Adicionar à Tela de Início", { exact: true }),
  ).toBeVisible();
  await section
    .getByText("Computador · Chrome, Edge ou Safari", { exact: true })
    .click();
  await expect(section.getByText(/Adicionar ao Dock/)).toBeVisible();

  await page.evaluate(() => {
    const install = new Event("beforeinstallprompt", { cancelable: true });
    Object.assign(install, {
      prompt: async () => {
        document.body.dataset.installPrompted = "true";
      },
      userChoice: Promise.resolve({ outcome: "dismissed" }),
    });
    window.dispatchEvent(install);
  });
  await section
    .getByRole("button", { name: "Instalar neste aparelho" })
    .click();
  await expect(page.locator("body")).toHaveAttribute(
    "data-install-prompted",
    "true",
  );
  await expect(section.getByText(/Instalação cancelada/)).toBeVisible();
  await page.evaluate(() => window.dispatchEvent(new Event("appinstalled")));
  await expect(
    section.getByText(/está instalado neste aparelho/),
  ).toBeVisible();

  const manifest = await page.evaluate(async () => {
    const manifestLink = document.querySelector<HTMLLinkElement>(
      'link[rel="manifest"]',
    )!;
    const response = await fetch(manifestLink.href);
    return response.json();
  });
  expect(manifest).toMatchObject({
    id: "/",
    start_url: "/",
    display: "standalone",
  });
  expect(manifest.icons).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ sizes: "192x192" }),
      expect.objectContaining({ sizes: "512x512", purpose: "maskable" }),
    ]),
  );
  for (const icon of manifest.icons)
    expect((await page.request.get(icon.src)).ok()).toBe(true);
  expect((await page.request.get("/icons/flor-192.png")).ok()).toBe(true);
});

test("guided first page adds photos, stickers and editable text to a template", async ({
  page,
}) => {
  await page.goto("/");
  await confirmAge(page);
  await page.getByRole("button", { name: "Seguir guia passo a passo" }).click();
  const guide = page.getByRole("region", { name: "Passo a passo do mural" });
  const next = guide.getByRole("button", { name: "Continuar", exact: true });

  await expect(next).toBeDisabled();
  const assemble = page.locator('[data-guide="assemble"]');
  await expect
    .poll(() => assemble.evaluate((node) => !!node.closest("[inert]")))
    .toBe(true);
  const blockedButton = await assemble.boundingBox();
  if (!blockedButton) throw new Error("Missing assembly button");
  await page.mouse.click(
    blockedButton.x + blockedButton.width / 2,
    blockedButton.y + 5,
  );
  await expect(
    page.getByRole("dialog", { name: "Montar com fotos" }),
  ).toHaveCount(0);
  await page.keyboard.press("Tab");
  expect(
    await page.evaluate(() =>
      Boolean(
        document.activeElement?.closest(".editor-guide, [data-guide-active]"),
      ),
    ),
  ).toBe(true);
  const title = page.getByLabel("Título da página");
  await title.fill("Minha viagem dos sonhos");
  await page.getByRole("button", { name: "Salvar título" }).click();
  await next.click();

  // With no dream yet, the guide says where it will show up.
  await expect(guide).toContainText("Ligue a página ao seu sonho");
  await expect(page.locator("#page-dream")).toBeVisible();
  await next.click();

  const format = page.getByLabel("Formato da página");
  await expect(format.locator("..")).toHaveAttribute(
    "data-guide-active",
    "true",
  );
  await expect(next).toBeEnabled();
  await format.selectOption("portrait");
  await expect(page.locator(".template-paper")).toHaveAttribute(
    "data-orientation",
    "portrait",
  );
  await format.selectOption("");
  await next.click();

  await expect(next).toBeDisabled();
  await page.getByLabel("Desenho do papel").selectOption("gingham");
  await next.click();

  await expect(assemble).toHaveAttribute("data-guide-active", "true");
  await page.getByRole("button", { name: "Montar com fotos" }).click();
  const assembly = page.getByRole("dialog", { name: "Montar com fotos" });
  await assembly.getByLabel("Carregar fotos para montar").setInputFiles(photo);
  await assembly.getByLabel("Moldura da foto").selectOption("kraft");
  await assembly.getByRole("button", { name: "Montar página" }).click();
  await expect(page.locator(".mural-card")).toHaveAttribute(
    "data-frame",
    "kraft",
  );
  await next.click();

  await expect(next).toBeDisabled();
  // The guide opens the part of the panel with the stickers.
  await page.locator(".free-sticker-picker button").first().click();
  await expect(
    page.locator(".template-overlay .free-item-sticker"),
  ).toHaveCount(1);
  await next.click();

  await expect(next).toBeDisabled();
  await page.getByRole("button", { name: /Frase curta/ }).click();

  await next.click();
  await guide.getByRole("button", { name: "Criar página 2" }).click();
  await expect(page.getByText("Página 2 de 2")).toBeVisible();
  await expect(guide).toHaveCount(0);
  await expect
    .poll(() => assemble.evaluate((node) => !!node.closest("[inert]")))
    .toBe(false);
  await expect(page.locator(".free-item")).toHaveCount(0);
  await page.getByRole("button", { name: "Página anterior" }).click();
  await expect(
    page.getByRole("heading", { name: "Minha viagem dos sonhos" }),
  ).toBeVisible();
  await expect(page.locator(".template-overlay .free-item")).toHaveCount(2);
  await page.locator(".template-overlay .free-item-text").click();
  await dockTool(page, "Tamanho");
  const size = page.getByLabel("Tamanho da letra");
  await size.clear();
  await expect(size).toHaveValue("");
  await size.pressSequentially("30");
  await expect(size).toHaveValue("30");
  await size.press("Enter");
  await expect(size).toHaveValue("30");

  if (await compactMural(page))
    await page.locator(".template-paper").click({ position: { x: 5, y: 5 } });
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Baixar esta página em PNG" }).click();
  expect((await download).suggestedFilename()).toBe("meu-mural-dos-sonhos.png");
  await page.reload();
  await expect(page.locator(".template-overlay .free-item")).toHaveCount(2);
  await page.locator(".template-overlay .free-item-text").click();
  await dockTool(page, "Tamanho");
  await expect(page.getByLabel("Tamanho da letra")).toHaveValue("30");
});

test("page formats are saved and export wallpaper-sized PNGs", async ({
  page,
}) => {
  await openApp(page);
  await uploadPhoto(page);
  let paper = page.locator(".template-paper");
  async function setFormat(orientation: string) {
    if (await compactMural(page)) {
      await paper.dispatchEvent("click");
      await dockTool(page, "Fundo");
    }
    await page.getByLabel("Formato da página").selectOption(orientation);
    await expect(paper).toHaveAttribute("data-orientation", orientation);
    if (await compactMural(page)) await paper.dispatchEvent("click");
  }
  async function checkPng(width: number, height: number) {
    const pending = page.waitForEvent("download");
    await page
      .getByRole("button", { name: "Baixar esta página em PNG" })
      .click();
    const bytes = await fs.readFile((await (await pending).path())!);
    expect([bytes.readUInt32BE(16), bytes.readUInt32BE(20)]).toEqual([
      width,
      height,
    ]);
  }
  await setFormat("portrait");
  const size = await paper.boundingBox();
  expect(size!.width / size!.height).toBeCloseTo(9 / 16, 2);
  await checkPng(1080, 1920);
  await page.reload();
  await expect(paper).toHaveAttribute("data-orientation", "portrait");
  await setFormat("landscape");
  await checkPng(2000, 1500);

  await page
    .getByRole("button", { name: "Adicionar página", exact: true })
    .click();
  // Wait for the new page before changing its format.
  await expect(page.getByText("Página 2 de 2")).toBeVisible();
  const freePaper = page.locator(".free-paper");
  await expect(freePaper).toBeVisible();
  paper = page.locator(".book-paper-fit");
  if (await compactMural(page)) {
    await tapPaper(page);
    await dockTool(page, "Fundo");
  }
  await page.getByLabel("Formato da página").selectOption("portrait");
  await expect(paper).toHaveAttribute("data-orientation", "portrait");
  if (await compactMural(page)) await tapPaper(page);
  await page
    .getByRole("button", { name: "Montar com fotos", exact: true })
    .click();
  await page.getByRole("button", { name: "Escolher todas" }).click();
  await page.getByRole("button", { name: "Montar página" }).click();
  await expect(freePaper.locator(".free-item-photo")).toHaveCount(1);
  await checkPng(1080, 1920);
  await page.getByRole("button", { name: "Página anterior" }).click();
  await expect(page.locator(".template-paper")).toHaveAttribute(
    "data-orientation",
    "landscape",
  );
});

test("first photo stays in its chosen slot and navigation returns to the sheet", async ({
  page,
}) => {
  await openApp(page);
  const choose = page.waitForEvent("filechooser");
  await page
    .getByRole("button", { name: "Adicionar ao espaço 3", exact: true })
    .click();
  await page
    .getByRole("group", { name: "O que colocar no espaço 3" })
    .getByRole("button", { name: "Foto" })
    .click();
  const buffer = await fs.readFile(photo);
  await (
    await choose
  ).setFiles(
    ["Praia.png", "Serra.png"].map((name) => ({
      name,
      mimeType: "image/png",
      buffer,
    })),
  );
  await expect(page.locator('[data-slot="2"] img')).toHaveAttribute(
    "alt",
    "Praia",
  );
  await expect(page.locator(".mural-card img")).toHaveCount(1);
  await page
    .getByRole("button", { name: "Adicionar ao espaço 5", exact: true })
    .click();
  await page
    .getByRole("group", { name: "O que colocar no espaço 5" })
    .getByRole("button", { name: "Foto" })
    .click();
  await page
    .getByRole("button", { name: "Usar foto: Serra", exact: true })
    .click();
  await expect(page.locator('[data-slot="4"] img')).toHaveAttribute(
    "alt",
    "Serra",
  );
  if (await compactMural(page))
    await page.getByRole("button", { name: "Abrir menu" }).click();
  await page.getByRole("link", { name: "Início", exact: true }).click();
  // Without a plan yet, the home shows the two ways to start, and the mural.
  await expect(
    page.getByRole("heading", { name: "Vamos começar?" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Começar meu plano" }),
  ).toBeVisible();
  await expect(
    page.locator(".home-sheet .mural-card img").first(),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Continuar meu mural" }),
  ).toBeVisible();
  const menu = page.getByRole("button", { name: "Abrir menu" });
  if (await menu.isVisible()) await menu.click();
  await page.getByRole("link", { name: "Meu mural", exact: true }).click();
  await expect(page.locator('[data-slot="2"] img')).toHaveAttribute(
    "alt",
    "Praia",
  );
  if (await compactMural(page))
    await expect(page.locator("#book-sidebar")).toBeHidden();
  await page.reload();
  await expect(page.locator('[data-slot="4"] img')).toHaveAttribute(
    "alt",
    "Serra",
  );
});

test("first visit can assemble photos immediately", async ({ page }) => {
  await page.goto("/");
  await confirmAge(page);
  await page.getByRole("button", { name: "Montar com minhas fotos" }).click();
  await page.getByLabel("Carregar fotos para montar").setInputFiles(photo);
  await page
    .getByRole("button", { name: "Montar página", exact: true })
    .click();
  await expect(page.locator(".mural-card img")).toHaveCount(1);
  await expect(
    page.getByRole("region", { name: "Passo a passo do mural" }),
  ).toHaveCount(0);
});

test("each page of the mural shows and changes its dream", async ({ page }) => {
  page.on("dialog", (dialog) => void dialog.accept());
  await openApp(page);
  // Before the dream is written there is nothing to link.
  await expect(page.locator(".book-dream")).toHaveCount(0);
  await navigate(page, "/plano");
  await page.getByRole("button", { name: "Escrever meu sonho" }).click();
  await page
    .getByLabel("O que você quer fazer um dia?")
    .fill("Viajar pelo Brasil");
  await page.getByRole("button", { name: "Salvar sonho" }).click();
  // Nothing is linked on its own: the person links a page when they want.
  await expect(page.locator(".dream-mural")).toHaveText(
    "Ligar uma página do mural a este sonho",
  );
  await page.getByRole("button", { name: "Opções do sonho" }).click();
  await page.getByRole("button", { name: "Novo sonho" }).click();
  await page.getByLabel("O que você quer fazer um dia?").fill("Ter minha casa");
  await page.getByRole("button", { name: "Salvar sonho" }).click();
  await page
    .getByRole("button", { name: "Ligar uma página do mural a este sonho" })
    .click();
  await page.getByRole("button", { name: "Página nova" }).click();
  await expect(page.locator(".book-dream")).toContainText("Ter minha casa");
  await expect(page.getByText("Página 2 de 2")).toBeVisible();

  await page.getByRole("button", { name: "Página anterior" }).click();
  await expect(page.locator(".book-dream")).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Ligar a um sonho" }),
  ).toBeVisible();
  if (await compactMural(page)) {
    await page.locator(".mural-grid").dispatchEvent("click");
    await dockTool(page, "Título");
  } else if (await page.locator("#page-dream").isHidden())
    await page.getByRole("button", { name: "Abrir ferramentas" }).click();
  await page.locator("#page-dream").selectOption({ label: "Ter minha casa" });
  await page.locator(".book-dream").click();
  await expect(page.locator(".dream-banner h2")).toHaveText("Ter minha casa");
  await expect(page.locator(".dream-mural")).toHaveText(
    "No mural: Página 1, Página 2",
  );
  await page.reload();
  await page.getByRole("button", { name: "Página 2", exact: true }).click();
  await expect(page.getByText("Página 2 de 2")).toBeVisible();

  // A page with a title shows it instead of its number.
  if (await compactMural(page)) {
    await page
      .locator(".mural-grid, .free-paper")
      .first()
      .dispatchEvent("click");
    await dockTool(page, "Título");
  } else if (await page.locator("#page-dream").isHidden())
    await page.getByRole("button", { name: "Abrir ferramentas" }).click();
  await page.getByLabel("Título da página").fill("Minha casinha");
  await page.getByLabel("Título da página").blur();
  await expect(page.locator(".book-page-status")).toHaveText(
    "Minha casinha 2 de 2",
  );
  await page.locator(".book-dream").click();
  await expect(page.locator(".dream-mural")).toHaveText(
    "No mural: Página 1, Minha casinha",
  );
});

test("photos keep their proportion, stretch when freed and can be cut", async ({
  page,
}) => {
  await openApp(page);
  async function tools() {
    if (await compactMural(page)) return;
    const open = page.getByRole("button", {
      name: "Abrir ferramentas",
      exact: true,
    });
    if (await open.isVisible()) await open.click();
  }
  async function cut(format: string) {
    await page
      .getByRole("toolbar", { name: "Opções da foto" })
      .getByRole("button", { name: "Recortar" })
      .click();
    const dialog = page.getByRole("dialog", { name: "Recortar foto" });
    await dialog.getByRole("radio", { name: format, exact: true }).click();
    await expect(
      dialog.getByRole("radio", { name: format, exact: true }),
    ).toHaveAttribute("aria-checked", "true");
    await dialog.getByRole("button", { name: "Aplicar recorte" }).click();
    await expect(dialog).toHaveCount(0);
  }

  // A layout: the cut photo stays centered in its place.
  await uploadPhoto(page);
  const card = page.locator('[data-slot="0"] .mural-card');
  await card.click();
  // The whole photo by default; "Preencher" fills the space instead.
  await expect(card).not.toHaveAttribute("data-fill", /.*/);
  const bar = page.getByRole("toolbar", { name: "Opções da foto" });
  await bar.getByRole("button", { name: "Preencher" }).click();
  await expect(card).toHaveAttribute("data-fill", "true");
  await expect(bar).toContainText("Arraste a foto");
  // Dragging the filling photo picks the part that shows, and it stays.
  const image = card.locator("img");
  const position = () =>
    image.evaluate((element) => element.style.objectPosition);
  const held = await position();
  await drag(page, image, 40, 40, test.info().project.name === "mobile");
  await expect.poll(position).not.toBe(held);
  await expect(card).toHaveAttribute("data-fill", "true");
  await bar.getByRole("button", { name: "Foto inteira" }).click();
  await expect(card).not.toHaveAttribute("data-fill", /.*/);
  // Frames: "Sem moldura" really has none, each frame is its own look.
  await expect(card).toHaveAttribute("data-frame", "model");
  for (const [name, frame] of [
    ["Sem moldura", "plain"],
    ["Polaroide", "polaroid"],
    ["Filme fotográfico", "film"],
  ]) {
    await bar.getByRole("button", { name: "Moldura" }).click();
    await page
      .getByRole("group", { name: "Molduras" })
      .getByRole("button", { name, exact: true })
      .click();
    await expect(card).toHaveAttribute("data-frame", frame);
    if (frame === "plain")
      expect(
        await card.evaluate((element) => {
          const style = getComputedStyle(element);
          return [style.backgroundColor, style.boxShadow, style.paddingTop];
        }),
      ).toEqual(["rgba(0, 0, 0, 0)", "none", "0px"]);
  }
  await cut("Círculo");
  await expect(page.locator('[data-slot="0"] img.photo-cut')).toBeVisible();
  const layoutPng = page.waitForEvent("download");
  await page.getByRole("button", { name: "Baixar esta página em PNG" }).click();
  await layoutPng;

  // The free mural.
  await chooseLayout(page, "Livre");
  await openSidebar(page);
  await page.getByRole("tab", { name: "Fotos", exact: true }).click();
  await page
    .getByRole("button", { name: "Adicionar foto: icon-512", exact: true })
    .click();
  const photoItem = page.getByRole("button", {
    name: "Foto: icon-512",
    exact: true,
  });
  const photoBox = page.locator(".book-element").filter({ has: photoItem });
  const ratioOf = () =>
    photoBox.evaluate((element) => {
      const { width, height } = element.getBoundingClientRect();
      return Math.round((width / height) * 100) / 100;
    });
  await expect(photoItem).toBeVisible();
  await expect.poll(ratioOf).toBeCloseTo(1, 1);
  await tools();
  await dockTool(page, "Tamanho e giro");
  const keep = page.getByRole("button", { name: "Manter proporção" });
  await expect(keep).toHaveAttribute("aria-pressed", "true");
  await keep.click();
  await expect(keep).toHaveAttribute("aria-pressed", "false");
  if (await compactMural(page))
    await page.getByRole("button", { name: "Recolher opções" }).click();
  await drag(
    page,
    page.getByRole("button", { name: "Redimensionar e", exact: true }),
    60,
    0,
    (await compactMural(page)) && test.info().project.name === "mobile",
  );
  await expect.poll(ratioOf).toBeGreaterThan(1.1);
  await dockTool(page, "Tamanho e giro");
  await page
    .getByRole("button", { name: "Voltar à proporção da foto" })
    .click();
  await expect.poll(ratioOf).toBeCloseTo(1, 1);

  await cut("Coração");
  await expect(photoItem).toHaveAttribute("data-shape", "heart");
  await cut("16:9");
  await expect(photoItem).not.toHaveAttribute("data-shape", /.+/);
  await expect.poll(ratioOf).toBeCloseTo(1.78, 1);
  // Undo brings the heart back.
  await page.getByRole("button", { name: "Desfazer", exact: true }).click();
  await expect(photoItem).toHaveAttribute("data-shape", "heart");
  await expect.poll(ratioOf).toBeCloseTo(1, 1);
  if (await compactMural(page))
    await page.getByRole("button", { name: "Recolher opções" }).click();
  const freePng = page.waitForEvent("download");
  await page.getByRole("button", { name: "Baixar esta página em PNG" }).click();
  await freePng;
});

test("the first visit presents the app, then opens the home", async ({
  page,
}) => {
  await page.goto("/");
  for (const title of [
    "Bem-vindo ao Mural dos Sonhos",
    "Escreva seus sonhos",
    "Monte seu mural",
    "Um passo por dia",
  ]) {
    await expect(page.getByRole("heading", { name: title })).toBeVisible();
    if (title !== "Um passo por dia")
      await page.getByRole("button", { name: "Próximo", exact: true }).click();
  }
  await page.getByRole("button", { name: "Vamos começar" }).click();
  await expect(page.getByText(/sonhos\s*saírem do papel/)).toBeVisible();
  await page.getByLabel("Tenho 16 anos ou mais.").check();
  await page.getByRole("button", { name: "Começar", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Vamos começar?" }),
  ).toBeVisible();
  // A newcomer sees only the two ways to start.
  await expect(page.getByText("REVISÃO SEMANAL")).toHaveCount(0);
  await expect(
    page.getByRole("link", { name: "Começar meu plano" }),
  ).toHaveAttribute("href", "#/jornada");
  await page.getByRole("link", { name: "Montar meu mural" }).click();
  await expect(
    page.getByRole("heading", { name: "Como quer começar seu mural?" }),
  ).toBeVisible();
  // The presentation does not come back.
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Bem-vindo ao Mural dos Sonhos" }),
  ).toHaveCount(0);
});

test("the add buttons at the top open each part of the library", async ({
  page,
}) => {
  await openApp(page);
  const bar = page.getByRole("group", { name: "Adicionar ao mural" });
  async function closeMenu() {
    const backdrop = page.getByRole("button", { name: "Fechar barra lateral" });
    if (await backdrop.isVisible()) await backdrop.click();
  }
  await bar.getByRole("button", { name: "Adicionar texto" }).click();
  await expect(page.getByRole("button", { name: /Frase curta/ })).toBeVisible();
  await closeMenu();
  await bar.getByRole("button", { name: "Adicionar figurinha" }).click();
  await expect(page.getByRole("combobox", { name: "Categoria" })).toBeVisible();
  await closeMenu();
  await bar.getByRole("button", { name: "Adicionar foto" }).click();
  await expect(
    page.getByRole("button", { name: "Escolher fotos" }),
  ).toBeVisible();
  await expect(
    page.getByRole("tab", { name: "Fotos", exact: true }),
  ).toHaveAttribute("aria-selected", "true");
  await closeMenu();
  await bar.getByRole("button", { name: "Adicionar página" }).click();
  await expect(page.locator(".book-page-status")).toContainText("2 de 2");
  // The guide has a clear name.
  await expect(
    page.getByRole("button", { name: "Passo a passo do mural" }),
  ).toBeVisible();
});

test("the dream garden grows with steps and the diary keeps the day", async ({
  page,
}) => {
  await openApp(page);
  await navigate(page, "/plano");
  await page.getByRole("button", { name: "Escrever meu sonho" }).click();
  await page.getByLabel("O que você quer fazer um dia?").fill("Viajar");
  await page.getByRole("button", { name: "Salvar sonho" }).click();
  await page.getByRole("button", { name: "Criar primeira meta" }).click();
  await page.getByLabel("O que você quer conseguir?").fill("Juntar dinheiro");
  await page.getByRole("button", { name: "Salvar meta" }).click();
  await page.getByRole("button", { name: "Adicionar passo" }).click();
  await page.getByLabel("O que você vai fazer?").fill("Abrir uma poupança");
  await page.getByRole("button", { name: "Salvar passo" }).click();

  // Planting: a plant, then a pot.
  await navigate(page, "/");
  await page.getByRole("button", { name: "Escolher minha planta" }).click();
  const picker = page.getByRole("dialog", { name: "Plante o seu sonho" });
  await picker.getByRole("radio", { name: /Lavanda/ }).click();
  await picker.getByRole("button", { name: "Escolher o vaso" }).click();
  await expect(picker.getByRole("radio", { name: /Dourado/ })).toBeDisabled();
  await picker.getByRole("radio", { name: /Azul/ }).click();
  await picker.getByRole("button", { name: "Plantar meu sonho" }).click();
  await expect(
    page.getByRole("heading", { name: "Seu sonho foi plantado!" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Ver meu dia" }).click();
  await expect(
    page.getByRole("img", { name: /Meu jardim: Semente/ }),
  ).toBeVisible();
  // The first steps show what is done and what comes next.
  const firstSteps = page.getByRole("region", {
    name: "Seus primeiros passos",
  });
  await expect(firstSteps).toContainText("Plantar a semente do seu jardim");
  await expect(firstSteps).toContainText("2 de 5");
  await expect(
    firstSteps.getByRole("link", { name: "Montar mural" }),
  ).toBeVisible();
  // Planting counts as care today.
  await expect(page.getByText("Regado hoje").first()).toBeVisible();

  // The first step makes it sprout, with a small party.
  await page.getByRole("button", { name: "Escolher para hoje" }).click();
  await page.getByRole("button", { name: "Fiz esse passo" }).click();
  const party = page.getByRole("dialog", { name: "Primeiro broto" });
  await expect(party).toBeVisible();
  await party.getByRole("button", { name: "Que lindo!" }).click();
  await expect(party).toHaveCount(0);
  await expect(
    page.getByRole("heading", { name: "Relatório do dia" }),
  ).toBeVisible();
  await expect(
    page.getByRole("img", { name: /Meu jardim: Broto/ }),
  ).toBeVisible();

  await page.getByRole("link", { name: "Ver meu jardim" }).click();
  await expect(
    page.getByRole("heading", { name: "Meu jardim", level: 1 }),
  ).toBeVisible();
  await expect(page.locator(".garden-unlocks li[data-reached]")).toHaveCount(1);
  // Sharing: where the browser can't share files, the picture downloads.
  const shared = page.waitForEvent("download");
  await page.getByRole("button", { name: "Compartilhar meu jardim" }).click();
  expect((await shared).suggestedFilename()).toBe("meu-jardim-dos-sonhos.png");
  await expect(page.getByText("Imagem baixada.")).toBeVisible();
  await expect(page.getByLabel("Cinco passos: 1 de 5")).toBeVisible();
  // The pots wait behind "Trocar o vaso".
  await page.getByText("Trocar o vaso").click();
  await page.getByRole("radio", { name: "Terracota" }).click();
  await expect(page.getByRole("radio", { name: "Terracota" })).toHaveAttribute(
    "aria-checked",
    "true",
  );

  // The diary: a photo, the day and a difficulty, in the week's summary.
  await navigate(page, "/diario");
  await page.getByLabel("Escolher a foto do dia").setInputFiles(photo);
  await expect(page.getByAltText("Foto do dia escolhida")).toBeVisible();
  await page.getByLabel("Como foi o seu dia?").fill("Abri a poupança!");
  await page.getByLabel("Teve alguma dificuldade?").fill("Pouco tempo livre");
  await page.getByRole("button", { name: "Guardar no diário" }).click();
  await expect(page.getByText("Seu dia foi guardado no diário.")).toBeVisible();
  // The diary keeps the days; the week in numbers is in Minha semana.
  await expect(
    page.getByRole("list", { name: "Resumo da semana" }),
  ).toHaveCount(0);
  await page.getByRole("link", { name: "Ver o que avançou na semana" }).click();
  const summary = page.getByRole("list", { name: "Resumo da semana" });
  await expect(summary).toContainText("1passo feito");
  await expect(summary).toContainText("1dia no diário");
  await expect(page.locator(".diary-list")).toContainText([
    "Abrir uma poupança",
    "Pouco tempo livre",
  ]);
  await navigate(page, "/diario");
  await page.reload();
  await expect(page.getByLabel("Como foi o seu dia?")).toHaveValue(
    "Abri a poupança!",
  );
  await expect(page.locator(".diary-entry img")).toBeVisible();
  // The month shows the day with its photo, and the day opens to edit it.
  const todayCell = page.locator(".diary-day[data-today]");
  await expect(todayCell).toHaveAttribute("aria-label", /com foto/);
  await expect(todayCell.locator("img")).toBeVisible();
  await todayCell.click();
  const day = page.getByRole("dialog", { name: "Meu dia de hoje" });
  await expect(day.getByLabel("Como foi o seu dia?")).toHaveValue(
    "Abri a poupança!",
  );
  await day.getByRole("button", { name: "Fechar janela" }).click();
  await navigate(page, "/");
  await expect(
    page.getByRole("heading", { name: "Você já escreveu sobre hoje" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Seu sonho foi plantado!" }),
  ).toHaveCount(0);
  // Only the mural is missing; the list can be hidden.
  await expect(firstSteps).toContainText("4 de 5");
  await firstSteps.getByRole("button", { name: "Esconder esta lista" }).click();
  await expect(firstSteps).toHaveCount(0);
  await expect(
    page.getByRole("link", { name: "Montar meu mural" }),
  ).toBeVisible();
});

test("an empty space takes a photo or a phrase, and the phrase has text options", async ({
  page,
}) => {
  await openApp(page);
  // The editor panel has its own parts, under the app's menu.
  await openSidebar(page);
  const panel = page.getByRole("region", { name: "Editar o mural" });
  await expect(panel.getByRole("tab", { name: "Fotos" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await panel.getByRole("tab", { name: "Página" }).click();
  await expect(
    panel.getByRole("button", { name: "Trocar o modelo da página" }),
  ).toBeVisible();
  await expect(
    panel.getByRole("button", { name: "Escolher fotos" }),
  ).toBeHidden();
  await panel.getByRole("tab", { name: "Texto" }).click();
  await expect(
    panel.getByRole("heading", { name: "Figurinhas" }),
  ).toBeVisible();
  const backdrop = page.getByRole("button", { name: "Fechar barra lateral" });
  if (await backdrop.isVisible()) await backdrop.click();

  await page.getByRole("button", { name: "Adicionar ao espaço 2" }).click();
  await page
    .getByRole("group", { name: "O que colocar no espaço 2" })
    .getByRole("button", { name: "Frase" })
    .click();
  await page.getByLabel("Sua frase").fill("Ver a aurora boreal");
  await page.getByRole("button", { name: "Salvar cartão" }).click();
  const quote = page.locator('[data-slot="1"] .mural-card[data-kind="quote"]');
  await expect(quote).toContainText("Ver a aurora boreal");

  await quote.click();
  await page.getByRole("button", { name: "Letra e cor" }).click();
  const menu = page.getByRole("group", { name: "Letra e cor do texto" });
  await menu
    .getByRole("combobox", { name: "Letra" })
    .selectOption("handwritten");
  await menu.getByRole("button", { name: "Aumentar o texto" }).click();
  await menu.getByRole("button", { name: "Alinhar à direita" }).click();
  await menu.getByRole("button", { name: "Negrito" }).click();
  await menu.getByRole("button", { name: "Cor #3b6aa8" }).click();
  const text = quote.locator("blockquote");
  await expect(text).toHaveCSS("text-align", "right");
  await expect(text).toHaveCSS("font-weight", "700");
  await expect(text).toHaveCSS("color", "rgb(59, 106, 168)");
  await expect(text).toHaveAttribute("style", /Caveat/);
  await expect(text).toHaveAttribute("style", /--text-scale: 1\.1/);
  await page.reload();
  await expect(
    page.locator('[data-slot="1"] .mural-card blockquote'),
  ).toHaveCSS("text-align", "right");
});

test("in the free mural a photo can be dragged from the panel to the sheet", async ({
  page,
}, info) => {
  test.skip(info.project.name === "mobile", "Dragging is for the mouse.");
  await openApp(page);
  await chooseLayout(page, "Livre");
  await openSidebar(page);
  await page.getByRole("tab", { name: "Fotos", exact: true }).click();
  await page.getByLabel("Escolher fotos do aparelho").setInputFiles(photo);
  await page
    .getByRole("button", { name: "Adicionar foto: icon-512", exact: true })
    .dragTo(page.locator(".free-paper"), {
      targetPosition: { x: 300, y: 300 },
    });
  await expect(
    page.getByRole("button", { name: "Foto: icon-512", exact: true }),
  ).toHaveCount(1);
});

test("the garden preview shows every look without changing the garden", async ({
  page,
}) => {
  await openApp(page);
  await navigate(page, "/jardim/previa");
  await expect(
    page.getByRole("heading", { name: "Como o jardim cresce" }),
  ).toBeVisible();
  const scene = page.locator(".garden-preview .garden-scene");
  await expect(scene).toHaveAttribute("data-level", "jardim");
  await expect(scene.locator(".butterfly")).toHaveCount(2);
  await page.getByLabel(/Fase:/).fill("1");
  await page.getByLabel("Nível").selectOption("vaso");
  await page.getByLabel("Saúde").selectOption("seca");
  await expect(scene).toHaveAttribute("data-health", "seca");
  await expect(scene).toHaveAttribute("aria-label", /Broto, Vaso/);
  await expect(scene.locator(".butterfly")).toHaveCount(0);
  await page.getByRole("link", { name: /Voltar para o meu jardim/ }).click();
  await expect(
    page.getByRole("link", { name: "Ver como o jardim cresce →" }),
  ).toBeVisible();
});

test("a new plant goes where the person chooses, with a sign of their own", async ({
  page,
}) => {
  await openApp(page);
  await navigate(page, "/plano");
  await page.getByRole("button", { name: "Escrever meu sonho" }).click();
  await page.getByLabel("O que você quer fazer um dia?").fill("Viajar");
  await page.getByRole("button", { name: "Salvar sonho" }).click();
  await page.getByRole("button", { name: "Criar primeira meta" }).click();
  await page.getByLabel("O que você quer conseguir?").fill("Juntar dinheiro");
  await page.getByRole("button", { name: "Salvar meta" }).click();
  await navigate(page, "/");
  await page.getByRole("button", { name: "Escolher minha planta" }).click();
  const picker = page.getByRole("dialog", { name: "Plante o seu sonho" });
  await picker.getByRole("radio", { name: /Lavanda/ }).click();
  await picker.getByRole("button", { name: "Escolher o vaso" }).click();
  await picker.getByRole("button", { name: "Plantar meu sonho" }).click();
  await page.getByRole("button", { name: "Ver meu dia" }).click();

  // A big goal reached: the pot becomes a bed, with seeds to plant.
  await navigate(page, "/plano");
  await page.getByRole("button", { name: "Minhas metas" }).click();
  await page
    .getByRole("button", { name: "Opções da meta: Juntar dinheiro" })
    .click();
  await page.getByRole("button", { name: "Alcancei esta meta" }).click();
  const party = page.getByRole("dialog", { name: "Primeira meta" });
  await party.getByRole("button", { name: "Escolher a planta nova" }).click();
  const choose = page.getByRole("dialog", { name: "Escolha uma planta nova" });
  await choose.getByRole("radio", { name: /Rosa/ }).click();
  await choose.getByRole("button", { name: "Escolher o lugar" }).click();
  // The bed's four places, the first one chosen; the third one now.
  const places = choose.getByRole("radiogroup", { name: "Lugar para plantar" });
  await expect(places.getByRole("radio")).toHaveCount(4);
  await expect(
    places.getByRole("radio", { name: "Canteiro, lugar 1" }),
  ).toHaveAttribute("aria-checked", "true");
  await places.getByRole("radio", { name: "Canteiro, lugar 3" }).click();
  await choose.getByRole("button", { name: "Plantar aqui" }).click();
  await expect(choose).toHaveCount(0);

  // The second seed: the place taken shows its plant.
  await navigate(page, "/jardim");
  for (const name of ["Primeira meta", "Primeiro broto"]) {
    const more = page.getByRole("dialog", { name });
    if (await more.isVisible()) await more.getByRole("button").last().click();
  }
  await page.getByRole("button", { name: "Plantar uma semente" }).click();
  const again = page.getByRole("dialog", { name: "Escolha uma planta nova" });
  await again.getByRole("radio", { name: /Tulipa/ }).click();
  await again.getByRole("button", { name: "Escolher o lugar" }).click();
  await expect(
    again.getByRole("radio", { name: "Canteiro, lugar 3: Rosa" }),
  ).toBeDisabled();
  await again.getByRole("button", { name: "Voltar" }).click();
  await again.getByRole("button", { name: "Fechar janela" }).click();

  // The little sign: a ready word, or one of the person's own.
  await page.getByRole("heading", { name: "Enfeites" }).click();
  const words = page.getByRole("radiogroup", { name: "Palavra da plaquinha" });
  await expect(words.getByRole("radio", { name: "Gratidão" })).toHaveAttribute(
    "aria-checked",
    "true",
  );
  await page.getByLabel(/Ou escreva a sua/).fill("Família unida demais");
  await expect(page.getByLabel(/Ou escreva a sua/)).toHaveValue("Família unid");
  await page.getByLabel(/Ou escreva a sua/).fill("Família");
  await page.getByRole("button", { name: "Usar" }).click();
  await expect(page.locator(".garden-hero .garden-sign")).toHaveText("Família");
  await words.getByRole("radio", { name: "Coragem" }).click();
  await expect(page.locator(".garden-hero .garden-sign")).toHaveText("Coragem");
});

test("a goal card is short and its sessions have a card of their own", async ({
  page,
}) => {
  await openApp(page);
  await navigate(page, "/plano");
  await page.getByRole("button", { name: "Escrever meu sonho" }).click();
  await page
    .getByLabel("O que você quer fazer um dia?")
    .fill("Trabalhar remoto");
  await page.getByRole("button", { name: "Salvar sonho" }).click();
  await page.getByRole("button", { name: "Criar primeira meta" }).click();
  await page
    .getByLabel("O que você quer conseguir?")
    .fill("Preparar currículo");
  await page.getByRole("button", { name: "Salvar meta" }).click();
  // Every step waits in "Ver tudo", stage by stage.
  await page.getByRole("button", { name: "Ver tudo" }).click();
  const sheet = page.getByRole("dialog", { name: "Preparar currículo" });
  await sheet.getByRole("button", { name: "Adicionar etapa" }).click();
  await page
    .getByLabel("O que você quer conseguir?")
    .fill("Aplicar para vagas");
  await page.getByRole("button", { name: "Salvar meta" }).click();
  const stage = sheet.getByRole("region", {
    name: "Etapa: Aplicar para vagas",
  });
  await stage.getByRole("button", { name: "Adicionar passo" }).click();
  await page.getByLabel("O que você vai fazer?").fill("Enviar para a vaga 1");
  await page.getByRole("button", { name: "Salvar passo" }).click();
  await stage
    .getByRole("button", { name: "Opções da etapa: Aplicar para vagas" })
    .click();
  await stage.getByRole("button", { name: "Planejar sessões" }).click();
  await page
    .getByLabel("Qual atividade você quer repetir?")
    .fill("Enviar currículos");
  await page.getByLabel("Horário (opcional)").fill("19:00");
  await page.getByRole("button", { name: "Salvar sessões" }).click();
  await expect(
    page.getByRole("dialog", { name: "Planejar sessões" }),
  ).toHaveCount(0);
  await sheet.getByRole("button", { name: "Fechar janela" }).click();
  await expect(sheet).toHaveCount(0);

  // The card: the stage and the next step with "Fiz!".
  const card = page.locator(".goal-card.goal-big");
  await expect(card).toContainText("Etapa: Aplicar para vagas");
  await expect(
    card.getByRole("button", { name: "Fiz! Enviar para a vaga 1" }),
  ).toBeVisible();

  // Sessions: the next one like an appointment, then recorded.
  const sessions = page.getByRole("region", {
    name: "Sessões: Aplicar para vagas",
  });
  await expect(sessions).toContainText("PRÓXIMA SESSÃO");
  await expect(sessions.locator(".routine-clock")).toContainText("19:00");
  await expect(
    sessions.getByRole("img", { name: "0 de 1 sessões feitas" }),
  ).toBeVisible();
  await sessions
    .getByRole("button", { name: "Registrar sessão de hoje" })
    .click();
  await page.getByRole("button", { name: "Salvar registro da sessão" }).click();
  await expect(
    sessions.getByRole("img", { name: "1 de 1 sessões feitas" }),
  ).toBeVisible();
  await expect(sessions).toContainText("MINHAS SESSÕES");
  await expect(
    sessions.getByRole("button", { name: "Revisar período" }),
  ).toBeVisible();
});

test("a finished stage offers the next one, and a reload does not reopen it", async ({
  page,
}) => {
  await openApp(page);
  await navigate(page, "/plano");
  await page.getByRole("button", { name: "Escrever meu sonho" }).click();
  await page.getByLabel("O que você quer fazer um dia?").fill("Viajar");
  await page.getByRole("button", { name: "Salvar sonho" }).click();
  await page.getByRole("button", { name: "Criar primeira meta" }).click();
  await page.getByLabel("O que você quer conseguir?").fill("Juntar dinheiro");
  await page.getByRole("button", { name: "Salvar meta" }).click();
  await page.getByRole("button", { name: "Ver tudo" }).click();
  await page.getByRole("button", { name: "Adicionar etapa" }).click();
  await page.getByLabel("O que você quer conseguir?").fill("Guardar R$ 100");
  await page.getByRole("button", { name: "Salvar meta" }).click();
  const stage = page.getByRole("region", { name: "Etapa: Guardar R$ 100" });
  await stage.getByRole("button", { name: "Adicionar passo" }).click();
  await page.getByLabel("O que você vai fazer?").fill("Abrir uma poupança");
  await page.getByRole("button", { name: "Salvar passo" }).click();
  await stage
    .getByRole("button", { name: "Concluir: Abrir uma poupança" })
    .click();
  // A stage ends as a stage, not as the whole goal.
  const done = page.getByRole("dialog", { name: "Passo feito!" });
  await done.getByRole("button", { name: "Sim, concluí esta etapa" }).click();
  const finished = page.getByRole("dialog", { name: "Etapa concluída!" });
  await finished.getByRole("link", { name: "Criar próxima etapa" }).click();
  await expect(page.getByRole("dialog", { name: "Nova etapa" })).toBeVisible();
  // The address goes back to the dream: a reload shows the plan only.
  await expect(page).toHaveURL(/#\/plano\/sonho\//);
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Meus sonhos" }),
  ).toBeVisible();
  await expect(page.getByRole("dialog", { name: "Nova etapa" })).toHaveCount(0);

  // One stage at a time: a button for each, any of them can be opened.
  await page.getByRole("button", { name: "Minhas metas" }).click();
  await page.getByRole("button", { name: "Ver tudo" }).click();
  await page.getByRole("button", { name: "Adicionar etapa" }).click();
  await page.getByLabel("O que você quer conseguir?").fill("Guardar R$ 200");
  await page.getByRole("button", { name: "Salvar meta" }).click();
  const sheet = page.locator("dialog.goal-sheet");
  await expect(sheet).toContainText("1 de 2 etapas");
  await expect(
    sheet.getByRole("region", { name: "Etapa: Guardar R$ 200" }),
  ).toBeVisible();
  await sheet
    .getByRole("button", { name: "Etapa 1: Guardar R$ 100 (concluída)" })
    .click();
  await expect(
    sheet.getByRole("region", { name: "Etapa: Guardar R$ 100" }),
  ).toContainText("Etapa 1 · concluída");
  await expect(
    sheet.getByRole("region", { name: "Etapa: Guardar R$ 200" }),
  ).toHaveCount(0);
});

test("reaching a goal from its sheet never leaves the screen stuck", async ({
  page,
}) => {
  await openApp(page);
  await navigate(page, "/plano");
  await page.getByRole("button", { name: "Escrever meu sonho" }).click();
  await page.getByLabel("O que você quer fazer um dia?").fill("Viajar");
  await page.getByRole("button", { name: "Salvar sonho" }).click();
  await page.getByRole("button", { name: "Criar primeira meta" }).click();
  await page.getByLabel("O que você quer conseguir?").fill("Juntar dinheiro");
  await page.getByRole("button", { name: "Salvar meta" }).click();
  await page.getByRole("button", { name: "Ver tudo" }).click();
  await page.getByRole("button", { name: "Adicionar etapa" }).click();
  await page.getByLabel("O que você quer conseguir?").fill("Guardar R$ 100");
  await page.getByRole("button", { name: "Salvar meta" }).click();
  const stage = page.getByRole("region", { name: "Etapa: Guardar R$ 100" });
  await stage.getByRole("button", { name: "Adicionar passo" }).click();
  await page.getByLabel("O que você vai fazer?").fill("Abrir uma poupança");
  await page.getByRole("button", { name: "Salvar passo" }).click();
  await stage
    .getByRole("button", { name: "Concluir: Abrir uma poupança" })
    .click();
  const done = page.getByRole("dialog", { name: "Passo feito!" });
  await done.getByRole("button", { name: "Sim, concluí esta etapa" }).click();
  const finished = page.getByRole("dialog", { name: "Etapa concluída!" });
  await finished.getByRole("button", { name: "Sim, alcancei a meta" }).click();
  await expect(finished.getByText("Meta alcançada.")).toBeVisible();
  // The sheet closed with the goal; the celebration closes as asked.
  await expect(page.locator("dialog.goal-sheet")).toHaveCount(0);
  await finished.getByRole("button", { name: "Fechar janela" }).click();
  for (const name of ["Primeira meta", "Primeiro broto"]) {
    const more = page.getByRole("dialog", { name });
    if (await more.isVisible()) await more.getByRole("button").last().click();
  }
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  await page.getByRole("button", { name: "Nova meta", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Nova meta" })).toBeVisible();
});

test("with the bed full, a seed swaps a plant chosen by the person", async ({
  page,
}) => {
  await openApp(page);
  await navigate(page, "/plano");
  await page.getByRole("button", { name: "Escrever meu sonho" }).click();
  await page.getByLabel("O que você quer fazer um dia?").fill("Viajar");
  await page.getByRole("button", { name: "Salvar sonho" }).click();
  await page.getByRole("button", { name: "Criar primeira meta" }).click();
  await page.getByLabel("O que você quer conseguir?").fill("Juntar dinheiro");
  await page.getByRole("button", { name: "Salvar meta" }).click();
  // A copy with 3 goals reached (6 seeds) and the bed's 4 places taken.
  page.on("dialog", (dialog) => dialog.accept());
  await navigate(page, "/ajustes");
  await page.getByText("Guardar uma cópia", { exact: true }).click();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Baixar cópia", exact: true }).click();
  const payload = JSON.parse(
    await fs.readFile((await (await download).path())!, "utf8"),
  );
  const today = new Date().toLocaleDateString("sv-SE");
  const goal = payload.workspace.goals[0];
  goal.reached_at = new Date().toISOString();
  for (let i = 0; i < 2; i++)
    payload.workspace.goals.push({
      ...goal,
      id: crypto.randomUUID(),
      title: `Meta ${i + 2}`,
    });
  payload.workspace.garden = {
    ...payload.workspace.garden,
    plant: "lavanda",
    pot: "azul",
    planted_on: today,
    beds: [6, 7, 8, 4].map((slot) => ({
      plant: "rosa",
      pot: "azul",
      planted_on: today,
      slot,
    })),
    seeds_used: 4,
  };
  await page.getByLabel("Arquivo da cópia").setInputFiles({
    name: "backup.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(payload)),
  });
  await expect(
    page.getByRole("status").filter({ hasText: "Cópia aberta" }),
  ).toBeVisible();

  await navigate(page, "/jardim");
  // Conquests reached in the copy are celebrated first.
  const party = page.locator("dialog.garden-party[open]");
  for (let i = 0; i < 8 && (await party.count()); i++) {
    await party
      .getByRole("button")
      .last()
      .click({ timeout: 2000 })
      .catch(() => undefined);
    await page.waitForTimeout(300);
  }
  await expect(party).toHaveCount(0);
  await expect(
    page.getByRole("heading", { name: "Você tem 2 sementes para plantar" }),
  ).toBeVisible();
  await expect(page.getByText("O canteiro está cheio.")).toBeVisible();
  await page.getByRole("button", { name: "Trocar uma planta" }).click();
  const picker = page.getByRole("dialog", { name: "Trocar uma planta" });
  await picker.getByRole("radio", { name: /Tulipa/ }).click();
  await picker.getByRole("button", { name: "Escolher o lugar" }).click();
  await picker.getByRole("radio", { name: "Canteiro, lugar 3: Rosa" }).click();
  await expect(
    picker.getByRole("radio", { name: "Canteiro, lugar 3: Rosa" }),
  ).toContainText("Tulipa");
  await picker.getByRole("button", { name: "Trocar por esta" }).click();
  await expect(picker).toHaveCount(0);
  await expect(
    page.getByRole("heading", { name: "Você tem 1 semente para plantar" }),
  ).toBeVisible();
  await expect(page.locator(".garden-plants-list")).toContainText("Tulipa");
});

test("the sales page shares a full cover link and both pages show the privacy policy", async ({
  page,
}) => {
  await page.goto("/conheca/");
  // WhatsApp and Instagram need the cover's full address.
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
    "content",
    "https://muraldossonhos.netlify.app/conheca/capa.png",
  );
  await page.getByRole("link", { name: "Política de privacidade" }).click();
  await expect(
    page.getByRole("heading", { name: "Política de privacidade", level: 1 }),
  ).toBeVisible();
  await expect(page.getByText("Em resumo:")).toBeVisible();
  // The app links to it too, in Sobre o app.
  await openApp(page);
  await navigate(page, "/ajustes");
  await page.getByText("Sobre o app", { exact: true }).click();
  await expect(
    page.getByRole("link", { name: "Política de privacidade" }),
  ).toHaveAttribute("href", "/privacidade/");
});

test("cancelling the opening of a copy says nothing was opened", async ({
  page,
}) => {
  await openApp(page);
  await navigate(page, "/ajustes");
  await page.getByText("Guardar uma cópia", { exact: true }).click();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Baixar cópia", exact: true }).click();
  const contents = await fs.readFile((await (await download).path())!);
  const file = {
    name: "backup.json",
    mimeType: "application/json",
    buffer: contents,
  };
  // "Cancelar" in the question: no message that the copy was opened.
  page.once("dialog", (dialog) => dialog.dismiss());
  await page.getByLabel("Arquivo da cópia").setInputFiles(file);
  await expect(page.getByLabel("Arquivo da cópia")).toBeEnabled();
  await expect(page.getByText("Cópia aberta")).toHaveCount(0);
  // "OK": the copy opens and says so.
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByLabel("Arquivo da cópia").setInputFiles(file);
  await expect(
    page.getByRole("status").filter({ hasText: "Cópia aberta" }),
  ).toBeVisible();
});

test("the menu opens Erros e sugestões, with the contact e-mail", async ({
  page,
}) => {
  await openApp(page);
  await navigate(page, "/contato");
  await expect(
    page.getByRole("heading", { name: "Erros e sugestões", level: 1 }),
  ).toBeVisible();
  // Without an account there is nowhere to save a message: only the e-mail.
  await expect(
    page.getByRole("link", { name: "natejorgek@gmail.com" }),
  ).toHaveAttribute("href", /^mailto:natejorgek@gmail\.com/);
  const openMenu = page.getByRole("button", { name: "Abrir menu" });
  if (await openMenu.count()) await openMenu.click();
  await expect(
    page
      .getByRole("navigation", { name: "Navegação principal" })
      .getByRole("link", { name: "Erros e sugestões" }),
  ).toHaveAttribute("aria-current", "page");
});

test("the home shows the mural page just as it was left in the editor", async ({
  page,
}) => {
  await openApp(page);
  await uploadPhoto(page);
  const saved = page.locator(".mural-saved");
  await expect(saved).toContainText("Mural salvo");
  // Closed panels, so the sheet has the width it was left with.
  if (await compactMural(page)) await page.keyboard.press("Escape");
  const look = (root: string) =>
    page.locator(`${root} .template-paper`).evaluate((sheet) => {
      const box = sheet.getBoundingClientRect();
      return [...sheet.querySelectorAll(".mural-card, .mural-card img")].map(
        (element) => {
          const rect = element.getBoundingClientRect();
          return [
            (rect.left - box.left) / box.width,
            (rect.top - box.top) / box.width,
            rect.width / box.width,
            rect.height / box.width,
          ];
        },
      );
    });
  const editor = await look(".book-stage");
  // The downloaded picture has the shape of the used part of the sheet.
  const pending = page.waitForEvent("download");
  await page.getByRole("button", { name: "Baixar esta página em PNG" }).click();
  const png = await fs.readFile((await (await pending).path())!);
  const pngRatio = png.readUInt32BE(20) / png.readUInt32BE(16);
  await navigate(page, "/");
  await expect(page.locator(".home-sheet .mural-card img")).toBeVisible();
  await expect
    .poll(async () => {
      const home = await look(".home-sheet");
      return Math.max(
        ...home.flatMap((row, i) =>
          row.map((value, j) => Math.abs(value - editor[i][j])),
        ),
      );
    })
    .toBeLessThan(0.004);
  const shown = (await page.locator(".home-sheet .mural-sheet").boundingBox())!;
  expect(Math.abs(shown.height / shown.width - pngRatio)).toBeLessThan(0.02);
  // Nothing is written over it, and no button of the editor shows.
  await expect(page.locator(".home-sheet")).not.toContainText(
    "Mural dos Sonhos",
  );
  await expect(page.locator(".home-sheet button")).toHaveCount(0);
  await page.locator(".home-sheet > a").click();
  await expect(page.locator(".book-stage .mural-card")).toBeVisible();
  // Opening the mural is not a change.
  await expect(page.locator(".mural-saved")).toHaveText("");
});

test("someone who just arrived can start by the garden", async ({ page }) => {
  await openApp(page);
  await navigate(page, "/");
  await expect(
    page.getByRole("heading", { name: "Vamos começar?" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Comece a cultivar seu jardim" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Escolher minha planta" }).click();
  const picker = page.getByRole("dialog", { name: "Plante o seu sonho" });
  await picker.getByRole("radio", { name: /Lavanda/ }).click();
  await picker.getByRole("button", { name: "Escolher o vaso" }).click();
  await picker.getByRole("button", { name: "Plantar meu sonho" }).click();
  await expect(
    page.getByRole("link", { name: "Abrir meu jardim" }),
  ).toBeVisible();
  // The other two ways to start are still there.
  await expect(
    page.getByRole("link", { name: /Começar meu plano/ }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: /Montar meu mural/ }),
  ).toBeVisible();
});
