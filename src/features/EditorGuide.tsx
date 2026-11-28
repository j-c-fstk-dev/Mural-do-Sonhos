import { useEffect, useState } from "react";
import { GuideFocus } from "./GuideFocus";

const steps = [
  {
    target: "layout",
    title: "Escolha o jeito da folha",
    body: "Use Modelo da página para trocar. No modelo Livre, você pode mover tudo na folha.",
  },
  {
    target: "photos",
    title: "Coloque uma foto",
    body: "Abra Fotos, escolha uma do aparelho e toque nela para pôr na folha. Para colocar várias fotos de uma vez, toque em Montar com fotos.",
  },
  {
    target: "text",
    title: "Escreva uma ideia",
    body: "Abra Texto e escolha um exemplo. Toque duas vezes na caixa ou use o lápis para trocar as palavras na própria folha.",
  },
  {
    target: "stickers",
    title: "Enfeite com figurinhas",
    body: "Abra Figurinhas e toque em uma para pôr na folha. Experimente uma estrela ao lado de um sonho.",
  },
  {
    target: "sheet",
    title: "Mova o que colocou",
    body: "Arraste para mudar de lugar. As linhas roxas ajudam a alinhar com a folha ou com outra foto. Os quadradinhos mudam o tamanho e a seta redonda gira.",
  },
  {
    target: "shapes",
    title: "Desenhe com formas",
    body: "Em Formas, toque em um círculo, uma seta ou outra forma. Depois toque nela na folha para trocar a cor.",
  },
  {
    target: "format",
    title: "Mude a letra ou a cor",
    body: "Toque em um texto na folha. Em Ferramentas, abra Editar o que você escolheu e mude a letra, a cor ou o fundo do texto.",
  },
  {
    target: "layers",
    title: "Mostre o que ficou escondido",
    body: "Em Ordem na folha, escolha um item. Use Frente ou Trás se um item estiver cobrindo outro.",
  },
  {
    target: "paper",
    title: "Dê um nome e uma cor à página",
    body: "Em Título e papel, escreva um nome como “Viagem à praia”. Experimente trocar a cor ou as bolinhas do papel.",
  },
  {
    target: "first-format",
    title: "Escolha o formato da folha",
    body: "Em Fundo, use Formato da página. Escolha Retrato para um papel de parede de celular ou Paisagem para uma folha deitada.",
  },
  {
    target: "pages",
    title: "Vire a página",
    body: "Use Nova página para guardar outra ideia. As setas voltam ou avançam no caderno.",
  },
] as const;

export function EditorGuide({
  free,
  onFinish,
  openMenu,
  openTools,
  compact,
  closeMenu,
  hidden,
}: {
  free: boolean;
  onFinish: () => void;
  openMenu: () => void;
  openTools: (target?: string) => void;
  compact: boolean;
  closeMenu: () => void;
  hidden: boolean;
}) {
  const available = free
    ? steps
    : steps.filter(({ target }) => target !== "shapes");
  const [index, setIndex] = useState(0);
  const position = Math.min(index, available.length - 1);
  const step = available[position];
  const last = position === available.length - 1;
  useEffect(() => {
    if (["layout", "photos", "text", "stickers"].includes(step.target))
      openMenu();
    else if (compact) closeMenu();
    if (
      ["shapes", "layers", "paper", "format", "first-format"].includes(
        step.target,
      )
    )
      openTools(step.target);
  }, [step, openMenu, openTools, compact, closeMenu]);
  let targets = `[data-guide="${step.target}"]`;
  if (step.target === "format")
    targets = '[data-guide="format"], [data-guide="sheet"]';
  if (step.target === "text" || step.target === "stickers") {
    const picker =
      step.target === "text" ? ".book-text-insert" : ".book-sticker-options";
    targets = `${picker}, ${targets}[aria-expanded="false"]`;
  }

  return (
    <GuideFocus targets={targets} hidden={hidden} onClose={onFinish}>
      <div aria-live="polite">
        <p className="editor-guide-count">
          Passo {position + 1} de {available.length}
        </p>
        <h2>{step.title}</h2>
        <p>
          {!free && step.target === "sheet"
            ? "Toque em uma foto e depois no lugar onde ela deve ficar."
            : compact && step.target === "format"
              ? "Toque em um texto. Na barra de baixo, escolha Editar texto, Letra, Tamanho ou Cor."
              : compact && step.target === "paper"
                ? "Toque na folha e escolha Fundo ou Título na barra de baixo."
                : step.body}
        </p>
      </div>
      <div className="editor-guide-actions">
        <button className="text-button" type="button" onClick={onFinish}>
          {last ? "Fechar ajuda" : "Pular ajuda"}
        </button>
        {position > 0 && (
          <button
            className="text-button"
            type="button"
            onClick={() => setIndex(position - 1)}
          >
            Voltar
          </button>
        )}
        <button
          type="button"
          onClick={last ? onFinish : () => setIndex(position + 1)}
        >
          {last ? "Pronto" : "Continuar"}
        </button>
      </div>
    </GuideFocus>
  );
}
