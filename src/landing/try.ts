// "Teste com o seu sonho": finds a ready path of the bank for what the
// visitor wrote, here in the browser. Nothing they write leaves it.
import { findPaths, isSure, readPaths, type Path } from "../data/paths";
import {
  keepStartedDream,
  pathMark,
  readStartedDream,
} from "../data/startedDream";
import { trialLink } from "../data/trial";

let bank: Promise<Path[]> | undefined;
/** Loaded when the visitor turns to the field, in its own file. */
function loadBank() {
  bank ??= import("../caminhos/index").then(
    ({ groups }) => groups.flatMap(readPaths),
    (error) => {
      bank = undefined;
      throw error;
    },
  );
  return bank;
}

function element<Tag extends keyof HTMLElementTagNameMap>(
  tag: Tag,
  content: string | (Node | string)[] = [],
  className = "",
) {
  const node = document.createElement(tag);
  node.className = className;
  node.append(...[content].flat());
  return node;
}
const howMany = (total: number, one: string, many: string) =>
  `${total} ${total === 1 ? one : many}`;

function pathBody(path: Path) {
  const [first] = path.stages[0].steps;
  const start = element(
    "div",
    [
      element(
        "p",
        `SEU PRIMEIRO PASSO · ${first.minutes} MINUTOS${first.days ? " POR DIA" : ""}`,
        "lp-eyebrow",
      ),
      element("h3", first.title),
      element(
        "ol",
        first.how.map((line) => element("li", line)),
      ),
      element("p", [element("strong", "Dica: "), first.tip]),
    ],
    "lp-first",
  );
  const stages = element(
    "ol",
    path.stages.map((stage, index) =>
      element("li", [
        element("span", String(index + 1)),
        element("strong", stage.title),
        element(
          "small",
          `${howMany(stage.steps.length, "passo", "passos")} · ${stage.criterion}`,
        ),
      ]),
    ),
    "lp-stages",
  );
  return [
    start,
    stages,
    ...(path.care
      ? [element("p", [element("strong", "Cuidado: "), path.care], "lp-care")]
      : []),
  ];
}

export function setupTry({
  onPath,
  onTried,
  trialOpen,
}: {
  /** The mark of the path on the screen, for the purchase; empty without one. */
  onPath: (mark: string) => void;
  onTried: (path?: string) => void;
  /** Whether the free trial is on; asked only once a path is shown. */
  trialOpen: () => Promise<boolean>;
}) {
  const form = document.querySelector<HTMLFormElement>("[data-try]");
  const section = document.querySelector<HTMLElement>("[data-path]");
  if (!form || !section) return;
  const input = form.querySelector("input")!;
  const button = form.querySelector<HTMLButtonElement>(".lp-button")!;
  const problem = form.querySelector<HTMLElement>("[data-try-error]")!;
  const part = (name: string) =>
    section.querySelector<HTMLElement>(`[data-path-${name}]`)!;

  /** The sample dreams of the form, as buttons. */
  function examples() {
    return element(
      "div",
      [...form!.querySelectorAll("[data-dream]")].map((chip) => {
        const example = element("button", chip.textContent!.trim());
        example.type = "button";
        example.onclick = () => tryDream(example.textContent!);
        return example;
      }),
      "lp-chips",
    );
  }

  function show(dream: string, path: Path | undefined, paths: Path[]) {
    const sure = isSure(path, dream, paths);
    part("eyebrow").textContent = !path
      ? "SEU SONHO"
      : sure
        ? "UM CAMINHO PARA O SEU SONHO"
        : "O CAMINHO MAIS PARECIDO";
    part("title").textContent = dream;
    part("about").textContent = path
      ? `${path.title}: ${howMany(path.stages.length, "etapa", "etapas")} e ${howMany(path.stages.flatMap((stage) => stage.steps).length, "passo", "passos")}. No app, a IA ajusta tudo ao que você já tem, ao seu tempo e ao que atrapalha.`
      : "Ainda não temos um caminho pronto para este. No app, você responde algumas perguntas e a IA monta um com você. Se preferir, veja um destes exemplos.";
    part("body").replaceChildren(...(path ? pathBody(path) : []));
    const others = path
      ? findPaths(paths, dream).filter((item) => item !== path)
      : [];
    part("more").replaceChildren(
      ...(others.length
        ? [
            element("p", "Não é bem isso? Veja também:", "lp-small"),
            element(
              "div",
              others.map((item) => {
                const other = element("button", item.title);
                other.type = "button";
                other.onclick = () => pick(dream, item, paths);
                return other;
              }),
              "lp-chips",
            ),
          ]
        : path
          ? []
          : [examples()]),
    );
    // Without a path, nothing goes along with the purchase.
    part("waits").hidden = !path;
    section!.hidden = false;
    const trial = part("trial");
    trial.querySelector("a")!.href = trialLink(
      path ? pathMark(path.id).replace("sonho", "") : "",
    );
    void trialOpen().then((open) => {
      trial.hidden = !open;
    });
    onPath(path ? pathMark(path.id) : "");
  }

  function pick(dream: string, path: Path | undefined, paths: Path[]) {
    show(dream, path, paths);
    keepStartedDream({ dream, path: path?.id });
    onTried(path?.id);
    section!.scrollIntoView();
    part("title").focus({ preventScroll: true });
  }

  async function search() {
    const dream = input.value.trim();
    if (!dream || button.disabled) return;
    button.disabled = true;
    problem.hidden = true;
    try {
      const paths = await loadBank();
      pick(dream, findPaths(paths, dream)[0], paths);
    } catch {
      problem.hidden = false;
    } finally {
      button.disabled = false;
    }
  }
  function tryDream(dream: string) {
    input.value = dream;
    void search();
  }
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    void search();
  });
  const all = form.querySelector<HTMLDetailsElement>("[data-all]")!;
  const notes = all.querySelector("[data-all-notes]")!;
  all.addEventListener("toggle", () => {
    if (!all.open || all.querySelector("button")) return;
    loadBank().then(
      (paths) => {
        for (const group of new Set(paths.map((path) => path.group)))
          notes.before(
            element("h3", group),
            element(
              "div",
              paths
                .filter((path) => path.group === group)
                .map((path) => {
                  const choice = element("button", path.title);
                  choice.type = "button";
                  choice.onclick = () => {
                    input.value = path.title;
                    pick(path.title, path, paths);
                  };
                  return choice;
                }),
              "lp-chips",
            ),
          );
      },
      () => {
        all.open = false;
        problem.hidden = false;
      },
    );
  });
  input.addEventListener(
    "focus",
    () => void loadBank().catch(() => undefined),
    { once: true },
  );
  for (const chip of form.querySelectorAll<HTMLElement>("[data-dream]"))
    chip.addEventListener("click", () => tryDream(chip.textContent!.trim()));

  // Back on the page: the dream is still there, without moving the page.
  const before = readStartedDream();
  if (before) {
    input.value = before.dream;
    loadBank().then(
      (paths) =>
        show(
          before.dream,
          paths.find((path) => path.id === before.path),
          paths,
        ),
      () => undefined,
    );
  }
}
