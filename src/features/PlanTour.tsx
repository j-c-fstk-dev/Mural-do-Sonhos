import { useState } from "react";
import { Modal } from "../components/ui";

type Step = {
  // Index of the section on this screen (0 to 3), or null when no section applies.
  section: number | null;
  title: string;
  list?: string[];
  what?: string;
  why?: string;
  how?: string;
};

// Section indexes match the ids plan-section-0 to plan-section-3 in Plan.tsx.
const steps: Step[] = [
  {
    section: null,
    title: "Como esta tela funciona",
    what: "Esta tela organiza o caminho até os seus sonhos em degraus:",
    list: [
      "Sonho: o que você quer para a sua vida.",
      "Meta: um resultado que leva ao sonho.",
      "Etapa: um pedaço menor da meta, que dá para concluir em algumas semanas.",
      "Passo: uma ação que você faz de uma vez.",
    ],
    how: "Vamos ver cada parte, uma por vez. Você pode pular a qualquer momento.",
  },
  {
    section: 1,
    title: "Meus sonhos",
    what: "É o seu sonho, escrito com as suas palavras.",
    why: "Ele dá direção para tudo o que aparece nesta tela.",
    how: "No botão ⋯ ao lado do sonho, você edita, cria um novo sonho, escolhe qual aparece no Início, pausa, marca como realizado ou exclui. Se apagar um sonho, as metas e os passos dele também são apagados. As fotos do mural continuam guardadas.",
  },
  {
    section: 1,
    title: "O sonho no seu mural",
    what: "Cada página do mural pode ser ligada a um sonho.",
    why: "A página do seu sonho atual aparece no Início, para te inspirar todo dia.",
    how: "Embaixo do sonho, toque em Ligar uma página do mural a este sonho e escolha uma página pronta ou uma nova. No mural, você também liga ou troca em Sonho desta página.",
  },
  {
    section: 2,
    title: "Minhas metas",
    what: "São os resultados que levam ao seu sonho. Cada meta mostra o progresso, a etapa de agora e o próximo passo.",
    why: "Dividir o sonho em partes pequenas, que cabem na sua semana.",
    how: "Toque em Nova meta para criar uma meta. Em Ver tudo, toque em Adicionar etapa para dividir a meta em pedaços menores. A meta é alcançada quando todas as etapas dela forem concluídas.",
  },
  {
    section: 2,
    title: "Passos",
    what: "São ações que você faz uma vez só.",
    why: "Mostrar o que fazer agora, sem precisar pensar no sonho inteiro.",
    how: "Em Ver tudo, toque em Adicionar passo dentro da etapa. Quando terminar, toque em Fiz! ou marque o passo. Os passos feitos aparecem em Meu progresso.",
  },
  {
    section: 2,
    title: "Sessões",
    what: "Use quando uma mesma atividade se repete em dias diferentes.",
    why: "Ajuda a manter um hábito, um pouco de cada vez.",
    how: "Em Ver tudo, dentro de uma etapa, toque em Planejar sessões e escolha os dias. As sessões ganham um cartão próprio abaixo da meta. Quando fizer a sessão, toque em Registrar sessão.",
  },
  {
    section: 0,
    title: "Meu próximo passo",
    what: "Mostra o que fazer agora, escolhido a partir das suas metas.",
    why: "Você não precisa decidir sozinho por onde começar.",
    how: "Quando terminar, toque em Fiz!. Se o passo não couber agora, toque em Ver a meta para mudar o passo ou o dia.",
  },
  {
    section: 3,
    title: "Meu progresso",
    what: "Mostra as últimas conquistas da semana: passos, sessões e metas alcançadas.",
    why: "Ver que você avança, mesmo quando o caminho é devagar.",
    how: "Toque em Ver tudo o que já fiz para ver o histórico completo. Quando o sonho é o que aparece no Início, há também os relatórios do dia e da semana.",
  },
];

export function PlanTour({
  onClose,
  onCreate,
  onShowSection,
}: {
  onClose: () => void;
  onCreate: () => void;
  onShowSection: (section: number) => void;
}) {
  const [index, setIndex] = useState(0);
  const isFinal = index === steps.length;
  const step = steps[index];
  const total = steps.length + 1;

  return (
    <Modal title="Como usar esta tela" onClose={onClose}>
      <p className="small muted" aria-live="polite">
        Passo {index + 1} de {total}
      </p>
      {step && (
        <>
          <div className="plan-tour-step" aria-live="polite">
            <h3>{step.title}</h3>
            {step.what && <p>{step.what}</p>}
            {step.list && (
              <ul>
                {step.list.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            )}
            {step.why && (
              <p>
                <strong>Para que serve:</strong> {step.why}
              </p>
            )}
            {step.how && (
              <p>
                <strong>Como funciona:</strong> {step.how}
              </p>
            )}
          </div>
          {step.section !== null && (
            <button
              className="secondary"
              onClick={() => onShowSection(step.section as number)}
            >
              Ver esta parte na tela
            </button>
          )}
        </>
      )}
      {isFinal && (
        <div className="plan-tour-step" aria-live="polite">
          <h3>Pronto para começar</h3>
          <p>Você já conhece as partes desta tela.</p>
          <p>
            Comece criando o seu sonho. Você pode rever este tutorial pelo botão
            Ver tutorial.
          </p>
          <div className="inline-actions">
            <button onClick={onCreate}>Criar meu sonho</button>
            <button className="secondary" onClick={onClose}>
              Fechar
            </button>
          </div>
        </div>
      )}
      {!isFinal && (
        <div className="inline-actions plan-tour-nav">
          <button
            className="secondary"
            disabled={index === 0}
            onClick={() => setIndex(index - 1)}
          >
            Voltar
          </button>
          <button onClick={() => setIndex(index + 1)}>
            {index === steps.length - 1 ? "Terminar" : "Próximo"}
          </button>
        </div>
      )}
      {isFinal && (
        <div className="inline-actions plan-tour-nav">
          <button className="secondary" onClick={() => setIndex(index - 1)}>
            Voltar
          </button>
        </div>
      )}
      <button className="text-button" onClick={onClose}>
        Pular tutorial
      </button>
    </Modal>
  );
}
