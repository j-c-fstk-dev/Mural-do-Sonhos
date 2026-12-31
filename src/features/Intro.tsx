import { useState } from "react";
import { Check } from "lucide-react";
import { Plant, Pot } from "../components/GardenArt";
import { TrailArt } from "../components/TrailArt";
import { Modal, Sticker } from "../components/ui";

type Scene = "welcome" | "dream" | "mural" | "step";
const paperOf: Record<Scene, string> = {
  welcome: "xadrez-amarelo",
  dream: "poa-lilas",
  mural: "xadrez-rosa",
  step: "listras-verdes",
};

/** A little collage of paper, tape and a drawing of what the text tells. */
export function IntroArt({ scene }: { scene: Scene }) {
  const paper = (name: string) => ({
    backgroundImage: `url(${import.meta.env.BASE_URL}brand/paper/${name}.webp)`,
  });
  return (
    <div className="intro-art" data-scene={scene} aria-hidden="true">
      <div className="intro-paper" style={paper(paperOf[scene])} />
      <Sticker name="fita-poa-laranja" className="intro-tape" />
      {scene === "welcome" ? (
        <>
          <IntroPlant stage={5} />
          <Sticker name="borboleta-azul" className="intro-fly" />
        </>
      ) : scene === "dream" ? (
        <>
          <TrailArt piece="portal-sonho" className="intro-gate" />
          <TrailArt piece="pedra-agora" className="intro-stone" />
          <TrailArt piece="pedra-feita" className="intro-stone" />
        </>
      ) : scene === "mural" ? (
        <>
          <div className="intro-photo" style={paper("listras-amarelas")}>
            <Sticker name="sol-espiral" />
          </div>
          <div className="intro-photo" style={paper("listras-finas")}>
            <Sticker name="xicara" />
          </div>
          <Sticker name="coracao-radiante" className="intro-heart" />
        </>
      ) : (
        <>
          <IntroPlant stage={2} />
          <span className="intro-check">
            <Check size={28} strokeWidth={3} />
          </span>
        </>
      )}
    </div>
  );
}

function IntroPlant({ stage }: { stage: 2 | 5 }) {
  return (
    <svg viewBox="35 -5 130 162" className="intro-plant">
      <Pot pot="terracota" x={100} y={130} />
      <Plant plant="girassol" stage={stage} x={100} y={130} />
    </svg>
  );
}

/** What the app is, in a few simple screens. */
const introSlides = [
  {
    scene: "welcome" as Scene,
    title: "Bem-vindo ao Mural dos Sonhos",
    body: "Um lugar para os seus sonhos saírem do papel. Aqui você escolhe o que quer viver e dá um passo pequeno por dia para chegar lá.",
  },
  {
    scene: "dream" as Scene,
    title: "Escreva seus sonhos",
    body: "Conte o que você quer para a sua vida. Com as suas respostas, o app monta uma trilha até o sonho, com etapas e passos pequenos.",
  },
  {
    scene: "mural" as Scene,
    title: "Monte seu mural",
    body: "Junte fotos, frases e figurinhas que lembram o seu sonho. Ligue cada página a um sonho: a do seu sonho atual aparece no Início todo dia, para te inspirar.",
  },
  {
    scene: "step" as Scene,
    title: "Um passo por dia",
    body: "Todo dia o app mostra o seu passo de hoje, com o jeito de fazer. Cada passo faz o seu jardim crescer, e no diário você guarda como foi o dia. Tudo fica guardado neste aparelho.",
  },
];

function Slides({
  onFinish,
  finishLabel,
}: {
  onFinish: () => void;
  finishLabel: string;
}) {
  const [index, setIndex] = useState(0);
  const slide = introSlides[index];
  const last = index === introSlides.length - 1;
  return (
    <div className="intro" aria-live="polite">
      <IntroArt scene={slide.scene} />
      <p className="intro-count">
        {index + 1} de {introSlides.length}
      </p>
      <h2 className="intro-title">{slide.title}</h2>
      <p className="intro-body">{slide.body}</p>
      <div className="intro-dots" aria-hidden="true">
        {introSlides.map((item, dot) => (
          <span key={item.title} data-on={dot === index} />
        ))}
      </div>
      <div className="intro-actions">
        {index > 0 ? (
          <button
            type="button"
            className="text-button"
            onClick={() => setIndex(index - 1)}
          >
            Voltar
          </button>
        ) : (
          <button type="button" className="text-button" onClick={onFinish}>
            Pular apresentação
          </button>
        )}
        <button
          type="button"
          onClick={last ? onFinish : () => setIndex(index + 1)}
        >
          {last ? finishLabel : "Próximo"}
        </button>
      </div>
    </div>
  );
}

/** The presentation shown before anything else, the first time. */
export function IntroScreen({ onFinish }: { onFinish: () => void }) {
  return (
    <main className="intro-screen">
      <h1 className="sr-only" tabIndex={-1}>
        O que é o Mural dos Sonhos
      </h1>
      <Slides onFinish={onFinish} finishLabel="Vamos começar" />
    </main>
  );
}

/** The same presentation, to read again from the menu or the home. */
export function IntroModal({ onClose }: { onClose: () => void }) {
  return (
    <Modal title="Como funciona o Mural dos Sonhos" onClose={onClose}>
      <Slides onFinish={onClose} finishLabel="Entendi" />
    </Modal>
  );
}
