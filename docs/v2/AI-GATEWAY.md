# IA educativa e fronteira de dados

Hoje `answerEducation` usa métricas determinísticas e guias locais. O diagnóstico remoto seleciona referências permitidas. `app/api/chat/route.ts` autentica, limita carga/cota e lê estado do titular quando autorizado. `answerChat` limita contexto e oferece fallback, fatos calculados e catálogo local. O texto livre de retorno passa por validação, e números e URLs do provedor não substituem fatos e fontes do servidor. A janela utiliza perguntas anteriores; não é arquivo integral de diálogo persistente. `components/financial-chat.tsx` limpa conversa ao mudar permissão. Vision e interpretação documental dispõem de consentimento específico. Um resultado com OCR plausível pode estar numericamente errado; a comparação sinaliza conflito e a confirmação humana permanece necessária.

**Gateway proposto.** Admitir operações tipadas, somente leitura: getMonthlyIncome, getMonthlyExpenses, getCategoryExpenses, getDebtSummary, getGoalProgress, getCashFlowProjection e getBudgetStatus. Cada operação recebe período válido, escopo do titular derivado da sessão, finalidade e permissões. Retorna centavos/estado de conhecimento, competência, cobertura, origem e fontes locais. Sem resultado conhecido, retornar ausência explícita. O provedor não recebe credenciais, identificadores pessoais, SQL ou acesso ao repositório. Uma conversa ou interpretação nunca confirma comando de escrita.

| Dimensão | Regra de decisão proposta |
|---|---|
| Consentimento bancário e processamento interno | Registrar instituição, finalidade, escopo, versão, criação/expiração e revogação. Associar cada evidência e derivado ao registro de origem. |
| Educação e compartilhamento externo | Educação local funciona sempre. Negar por padrão origem bancária, indefinida e qualquer derivado que inclua contribuição bancária identificável. Filtrar antes de agregar ou negar o agregado inteiro. Consentir ao chat não altera política bancária. |
| Exemplo de propagação | R$ 100 manuais + R$ 50 do banco = total interno R$ 150, marcado misto. Somente se finalidade permitir, oferecer total manual R$ 100 rotulado como parcial. Nunca encaminhar R$ 150 ao provedor por engano. |
| Mensagens e documento | Proteger também texto digitado, cópia de extrato e anexos, exigir finalidade e minimização. Oferta por página, vinculada a dono/hash, expira e é usada uma vez. Correção humana prevalece. |
| Histórico, memória e exclusão | Distinguir janela de conversa, memória persistente opt-in futura e retenção do fornecedor. Limpar histórico local ao revogar, bloquear requisições futuras e invalidar trabalhos pendentes. Sem armazenar prompt/resposta integrais em logs. |
| Saída e falha | Validar esquema, referências, tamanho, tempo, orçamento e ausência de comandos. Indisponibilidade deve oferecer regras/guias e identificar a origem da resposta. Testar falha de reserva de cota antes do transporte além da falha do próprio provedor. |

A política pública da Groq distingue endpoints, configurações e possíveis registros de confiabilidade/abuso. O plano Free ou ausência de memória no LAS não garantem retenção zero. Conferir DPA, região, regras de transferência e controles habilitados antes de qualquer uso autorizado. Nenhuma inferência externa na T00. Manter Groq opcional; não há benchmark que justifique trocar de modelo/provedor. [Política de dados da Groq](https://console.groq.com/docs/your-data)

Trilhas educativas podem ser selecionadas localmente por situação, como orçamento insuficiente ou desconhecimento de juros. Explicar por que o guia apareceu, oferecer alternativa e medir compreensão com usuários. Plano individual de investimento e indicação automática de produto ficam fora do escopo.

## INT-02 · Origem financeira

O assistente bancário calcula e exibe as respostas localmente. A escolha histórica de IA não autoriza resumos, memória ou métricas bancárias. Importações e agregados mistos seguem o fluxo local. A assistência genérica de chat em instalação comprovadamente manual exige consentimento e pergunta educativa predefinida sem histórico livre. Qualquer ampliação do compartilhamento depende de avaliação contratual e jurídica e autorização específica.
