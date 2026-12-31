import { useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  CalendarCheck,
  Compass,
  Images,
  Sparkles,
} from "lucide-react";
import { Modal } from "../components/ui";

/** What the app is, in a few simple screens. */
const introSlides = [
  {
    icon: Sparkles,
    title: "Bem-vindo ao Mural dos Sonhos",
    body: "Um lugar para os seus sonhos saírem do papel. Aqui você escolhe o que quer viver e dá um passo pequeno por dia para chegar lá.",
  },
  {
    icon: Compass,
    title: "Escreva seus sonhos",
    body: "Conte o que você quer para a sua vida. A gente ajuda a dividir o sonho em etapas e em passos bem pequenos, uma pergunta de cada vez.",
  },
  {
    icon: Images,
    title: "Monte seu mural",
    body: "Junte fotos, frases e figurinhas que lembram o seu sonho. Ligue cada página a um sonho: a do seu sonho atual abre em destaque no Início, e é só deslizar para ver as outras.",
  },
  {
    icon: CalendarCheck,
    title: "Um passo por dia",
    body: "Todo dia o app mostra o seu passo de hoje. Cada passo feito faz o seu jardim crescer, e no diário você guarda como foi o dia. Tudo fica guardado neste aparelho.",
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
      <div className="intro-art" aria-hidden="true">
        <slide.icon size={44} strokeWidth={1.6} />
      </div>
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
            <ArrowLeft size={17} /> Voltar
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
          {last ? finishLabel : "Próximo"} <ArrowRight size={17} />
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
