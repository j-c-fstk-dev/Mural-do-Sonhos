/** Questions that open the day, one per day, in turn. */
export const dailyQuestions = [
  "Qual passo pequeno vamos dar hoje rumo ao seu sonho?",
  "O que você pode fazer hoje que o seu eu do futuro vai agradecer?",
  "Que passo pequeno cabe no seu dia hoje?",
  "Como você quer chegar mais perto do seu sonho hoje?",
  "Qual é o passo de hoje, mesmo que seja pequenininho?",
  "O que faria o dia de hoje valer a pena?",
  "Que tal dar mais um passo hoje?",
  "Qual parte do seu sonho ganha um pouco de atenção hoje?",
  "Um passo de cada vez: qual é o de hoje?",
  "O que você consegue começar em 10 minutos hoje?",
  "Hoje é um bom dia para avançar. Por onde começamos?",
  "Que passo vai te dar orgulho hoje?",
  "Seu sonho está esperando por você. Qual é o passo de hoje?",
  "O que você pode fazer hoje pelo seu sonho?",
  "Passo pequeno, caminho grande. Qual será o de hoje?",
];

/** The question of the day for a date like 2026-12-10. */
export function dailyQuestion(date: string) {
  const day = Math.floor(Date.parse(`${date}T12:00:00Z`) / 86_400_000);
  return dailyQuestions[
    ((day % dailyQuestions.length) + dailyQuestions.length) %
      dailyQuestions.length
  ];
}
