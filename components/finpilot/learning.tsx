"use client";

import { useRef, useState, type ReactNode } from "react";
import { ArrowRight, BookOpen, Check, CircleCheck, ExternalLink, Lightbulb } from "lucide-react";
import { EDUCATION } from "@/lib/education";
import { Simulator } from "./simulator";

type Exercise = { question: string; options: string[]; answer: number; hint: string; why: string };

const exercises: Record<string, Exercise> = {
  budget: {
    question: "Entraram R$ 3.000 e saíram R$ 2.700. O que representam os R$ 300?",
    options: ["Saldo disponível no banco", "Resultado dos registros do mês", "Valor já investido"],
    answer: 1, hint: "A conta considera apenas as entradas e saídas registradas.",
    why: "O resultado é a diferença entre os dois valores. Ainda pode haver contas a vencer.",
  },
  debt: {
    question: "Sua dívida é de R$ 2.000 e você pagou uma parcela de R$ 200. Quanto saiu neste pagamento?",
    options: ["R$ 200", "R$ 2.000", "R$ 2.200"],
    answer: 0, hint: "Separe o saldo devedor do pagamento feito agora.",
    why: "Só a parcela paga entra como saída. Consulte o credor para atualizar o saldo devedor.",
  },
  reserve: {
    question: "Se os gastos essenciais são R$ 1.500 por mês, qual é o alvo para três meses?",
    options: ["R$ 500", "R$ 1.500", "R$ 4.500"],
    answer: 2, hint: "Conte três meses de despesas essenciais.",
    why: "Três vezes R$ 1.500 são R$ 4.500. A capacidade de guardar depende do orçamento.",
  },
  compound: {
    question: "Com juros compostos de 1% ao mês, quanto valem R$ 100 após dois meses, sem custos?",
    options: ["R$ 102,00", "R$ 102,01", "R$ 101,00"],
    answer: 1, hint: "No segundo mês, o percentual incide sobre R$ 101.",
    why: "No segundo mês os juros são R$ 1,01. O mesmo efeito pode ocorrer com dívidas.",
  },
  inflation: {
    question: "A mesma compra passou de R$ 100 para R$ 105. O que aconteceu com o poder de compra dos seus R$ 100 nesse exemplo?",
    options: ["Diminuiu", "Ficou igual", "Aumentou"],
    answer: 0, hint: "O valor que você tem continuou igual.",
    why: "Faltam R$ 5 para pagar a mesma compra. Um único preço não mede a inflação geral.",
  },
  risk: {
    question: "Uma simulação com taxa positiva garante o resultado?",
    options: ["Sim, se o prazo for longo", "Sim, se houver aportes", "Não, a taxa é uma hipótese"],
    answer: 2, hint: "O cálculo depende dos valores escolhidos por você.",
    why: "Projeções permitem comparar hipóteses e continuam sujeitas a riscos e custos.",
  },
  liquidity: {
    question: "Uma despesa vence amanhã. Qual informação ajuda a saber se um recurso estará disponível?",
    options: ["A data de resgate e de liberação", "O retorno do ano passado", "O valor inicial"],
    answer: 0, hint: "Pense no tempo até poder usar o dinheiro.",
    why: "É preciso verificar quando o dinheiro pode ser convertido e usado.",
  },
  diversification: {
    question: "O que a diversificação pode fazer?",
    options: ["Garantir ganhos", "Reduzir a concentração de riscos", "Eliminar perdas"],
    answer: 1, hint: "Pense no efeito de depender de uma única fonte.",
    why: "Distribuir a exposição pode reduzir certos riscos. Ainda existe possibilidade de perda.",
  },
};

const modules = [
  { title: "Organização e metas", lessons: ["budget", "debt", "reserve"] },
  { title: "Dinheiro no tempo", lessons: ["compound", "inflation"] },
  { title: "Investimentos e riscos", lessons: ["risk", "liquidity", "diversification"] },
];

type Props = { tab: string; change: (tab: string) => void; comparison: ReactNode };

export function Learning({ tab, change, comparison }: Props) {
  const [current, setCurrent] = useState(EDUCATION[0].id);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const heading = useRef<HTMLHeadingElement>(null);
  const lesson = EDUCATION.find(item => item.id === current) ?? EDUCATION[0];
  const exercise = exercises[lesson.id];
  const complete = (id: string) => !!exercises[id] && answers[id] === exercises[id].answer;
  const total = EDUCATION.filter(item => complete(item.id)).length;
  const next = EDUCATION.find(item => !complete(item.id));
  function select(id: string) {
    setCurrent(id);
    requestAnimationFrame(() => {
      heading.current?.focus({ preventScroll: true });
      heading.current?.scrollIntoView({ block: "nearest" });
    });
  }

  return <section className="fp-learn">
    <div className="fp-study-tools" data-tour="learn-guides" role="group" aria-label="Aprender">
      {[["guide","Guias para o dia a dia"],["simulator","Simulador"],["comparison","Comparação educativa"]].map(([key,label]) =>
        <button type="button" key={key} aria-pressed={tab === key} onClick={() => change(key)}>{label}</button>)}
    </div>
    {tab === "guide" && <div className="education-grid fp-course">
      <aside className="card">
        <h2><BookOpen size={19} />Finanças na prática</h2>
        <strong>{total} de {EDUCATION.length} lições concluídas</strong>
        <progress aria-label="Progresso na trilha" value={total} max={EDUCATION.length} />
        <small>Progresso até sair de Aprender ou recarregar.</small>
        <nav aria-label="Lições">
          {modules.map(group => <div key={group.title}>
            <h3>{group.title}</h3>
            {group.lessons.map(id => <button key={id} aria-current={current === id ? "step" : undefined}
              onClick={() => select(id)}>
              <span>{complete(id) ? <Check aria-label="Concluída" size={15} /> : EDUCATION.findIndex(item => item.id === id) + 1}</span>
              {EDUCATION.find(item => item.id === id)?.theme}
            </button>)}
          </div>)}
        </nav>
        <select aria-label="Escolher lição" value={current} onChange={event => select(event.target.value)}>
          {EDUCATION.map((item, index) => <option key={item.id} value={item.id}>
            {index + 1}. {item.theme}{complete(item.id) && " · Feita"}
          </option>)}
        </select>
      </aside>
      <article className="card fp-lesson">
        <span className="fp-chip">{lesson.theme}</span>
        <h2 ref={heading} tabIndex={-1}>{lesson.title}</h2>
        <p>{lesson.summary}</p>
        <div className="fp-example"><Lightbulb size={19} />{lesson.example}</div>
        {exercise && <section className="fp-quiz" aria-labelledby="fp-task">
          <h3 id="fp-task">{exercise.question}</h3>
          {exercise.options.map((answer, index) => <button key={answer} disabled={complete(current)}
            aria-pressed={answers[current] === index} data-done={complete(current)}
            onClick={() => setAnswers(prev => ({ ...prev, [current]: index }))}>
            <span>{String.fromCharCode(65 + index)}</span>{answer}
            {complete(current) && exercise.answer === index && <CircleCheck size={18} />}
          </button>)}
          <div role="status">{answers[current] !== undefined &&
            (complete(current) ? "Isso mesmo! " + exercise.why : "Tente de novo. " + exercise.hint)}</div>
        </section>}
        {complete(current) && (next
          ? <button className="button primary" onClick={() => select(next.id)}>Próxima lição <ArrowRight size={16} /></button>
          : <div role="status"><strong>Trilha concluída.</strong> Você pode rever as lições ou testar o simulador.</div>)}
        <footer>
          <a href={lesson.url} className="source-link" target="_blank" rel="noopener noreferrer">
            {lesson.sourceTitle} <ExternalLink size={14} /></a>
          <small>Consultado em {lesson.consultedAt.split("-").reverse().join("/")}</small>
        </footer>
      </article>
    </div>}
    {tab === "simulator" && <Simulator />}
    {tab === "comparison" && comparison}
  </section>;
}
