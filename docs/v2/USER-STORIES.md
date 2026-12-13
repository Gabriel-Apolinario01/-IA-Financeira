# Rastreabilidade das 125 histórias

As 100 redações originais vêm das três tabelas do capítulo 3.2 do relatório acadêmico fornecido. O capítulo 7.8 consolida evidência por área, sem aceite individual. UX01–17 e OF01–08 vêm do escopo da T00. Os critérios de aceite, a alocação por épico, o esforço P/M/G e as prioridades P0–P4 são propostas desta auditoria. O [CSV integral](USER-STORIES.csv) contém 15 colunas, texto original e decisão individual. Para histórias ausentes, os arquivos e testes são a superfície mais próxima inspecionada.

- E1 — Acesso e controle dos dados
- E2 — Organização do orçamento
- E3 — Dívidas e prioridades financeiras
- E4 — Educação financeira com IA
- E5 — Simulações e metas
- E6 — Experiência, suporte e evolução
- E7 — Usabilidade, automação e retenção
- E8 (proposto) — Integração bancária e governança

Os [incrementos UI-03 a UI-09](PRODUCT.md) atualizam as evidências locais e os estados de A04, M05 e B15. A [validação da UI-02](UI-02-DASHBOARD-TRANSACTIONS.md) usa dados sintéticos. A classificação parcial de OF03 e OF04 se refere ao protótipo local.

## Distribuição e pendências

| Estado | Total | Identificadores |
|---|---:|---|
| IMPLEMENTADA E TESTADA | 27 | A01, A02, A04, A06, A09, A10, A11, A15, A17, A22, A32, A33, A36, M05, M06, M09, M10, M13, M17, M24, M28, M29, B19, UX01, UX03, UX17, OF06 |
| NÃO IMPLEMENTADA | 18 | A03, A05, A20, M12, M14, M22, M25, M30, B01, B03, B05, B06, UX04, UX05, UX06, UX11, UX13, OF02 |
| IMPLEMENTADA SEM VALIDAÇÃO SUFICIENTE | 1 | A19 |
| PARCIALMENTE IMPLEMENTADA | 44 | A07, A08, A12, A13, A18, A21, A23, A27, A28, A30, A34, A37, A39, M01, M02, M04, M07, M08, M11, M15, M16, M18, M19, M21, M26, M27, M31, M33, B02, B04, B15, B17, UX02, UX07, UX08, UX09, UX12, UX14, UX16, OF03, OF04, OF05, OF07, OF08 |
| REFORMULAR | 13 | A14, A16, A24, A25, A26, A29, A31, A38, M20, M23, M34, B24, B25 |
| NÃO CONFIRMADA | 2 | A35, B09 |
| ADIAR | 14 | A40, M32, M35, B07, B08, B10, B11, B12, B13, B14, B20, B21, B23, UX10 |
| FORA DE ESCOPO | 3 | M03, B18, B22 |
| BLOQUEADA POR DEPENDÊNCIA EXTERNA | 3 | B16, UX15, OF01 |
| **Total** | **125** | 40 A, 35 M, 25 B, 17 UX e 8 OF |

## Sobreposições

B16 e UX15 são requisitos pais de OF01–OF05. B17 cobre arquivo manual hoje e depende de OF02 para sincronização. UX14 e OF05 compartilham a regra de conciliação. A13 e UX02 distinguem disponibilidade de diagnóstico e tempo até o primeiro valor. M07/M08/M15 separam conversa, contexto e retenção. M19/OF07/OF08 distinguem transparência, origem permitida e revogação. M32/B23 e M05/B10/B15 permanecem rastreáveis mesmo com priorização conjunta.

## Registro por história

| ID | Pedido | Estado | Prioridade e etapa | Evidência ou lacuna |
|---|---|---|---|---|
| A01 | criar uma conta segura para acessar a plataforma. | IMPLEMENTADA E TESTADA | P1 · T01 | Cadastro e sessão persistidos, senha não fica em claro no cenário integrado. |
| A02 | fazer login com email e senha para acessar meus dados. | IMPLEMENTADA E TESTADA | P1 · T01 | Integração testa senha errada e nova sessão com senha correta. |
| A03 | recuperar minha senha caso a esqueça. | NÃO IMPLEMENTADA | P1 · T01 | A tela informa que recuperação por e-mail está indisponível. |
| A04 | configurar meu perfil com dados pessoais básicos. | IMPLEMENTADA E TESTADA | P2 · T02 | UI-04 · Nome, objetivo e estimativas salvos pelo formulário inicial. Objetivo e renda revistos após login. |
| A05 | aceitar termos de uso e política de privacidade LGPD. | NÃO IMPLEMENTADA | P1 · T01 | Há preferências de IA. Não foi identificado aceite versionado de termos. |
| A06 | autenticação em dois fatores para maior segurança. | IMPLEMENTADA E TESTADA | P2 · T01 | TOTP opcional, prova inicial e recuperação por códigos testados localmente. |
| A07 | excluir minha conta e todos os meus dados. | PARCIALMENTE IMPLEMENTADA | P1 · T01 | UI-09 · Frase e senha obrigatórias no navegador. Exclusão de titular sintético e invalidação da sessão na suíte de privacidade. Retenção externa pendente. |
| A08 | exportar meus dados pessoais conforme LGPD. | PARCIALMENTE IMPLEMENTADA | P1 · T01 | JSON v2 com cadastro, finanças, importações, preferências e metadados. Exportação exige prova de identidade. |
| A09 | informar minha renda mensal total. | IMPLEMENTADA E TESTADA | P1 · T02 | O perfil aceita previsão, e a transação de receita realizada alimenta o mês. |
| A10 | registrar meus gastos fixos mensais. | IMPLEMENTADA E TESTADA | P2 · T03 | transaction.save aceita despesa fixa, data e situação. Repetição automática é UX06. |
| A11 | registrar meus gastos variáveis mensais. | IMPLEMENTADA E TESTADA | P2 · T03 | Despesa variável integra o motor de consumo por categoria. |
| A12 | informar meu patrimônio e reservas atuais. | PARCIALMENTE IMPLEMENTADA | P2 · T03 | Metas e reservas registram posição inicial e aportes. Inventário patrimonial amplo ausente. |
| A13 | receber um diagnóstico financeiro inicial. | PARCIALMENTE IMPLEMENTADA | P1 · T02 | Diagnóstico por regras explica registros ausentes. Estado vazio ainda tem pouco poder explicativo. |
| A14 | visualizar minha saúde financeira em score. | REFORMULAR | P4 · T05 | Sem score calibrado. Indicadores de comprometimento e cobertura já são explicáveis. |
| A15 | comparar receitas vs despesas mensais. | IMPLEMENTADA E TESTADA | P1 · T03 | UI-02 · O exemplo de R$ 3.000,00 menos R$ 2.700,00 resulta em R$ 300,00. Previsões e movimentos do banco ficam separados. |
| A16 | identificar meu perfil de consumidor. | REFORMULAR | P4 · T05 | Categorias observáveis, sem classificação validada de personalidade. |
| A17 | cadastrar todas as minhas dívidas ativas. | IMPLEMENTADA E TESTADA | P2 · T03 | Cadastro de dívidas com saldo e vínculo opcional a parcela. |
| A18 | registrar credor, valor, juros e prazo de cada dívida. | PARCIALMENTE IMPLEMENTADA | P2 · T03 | Nome, saldo, taxa, unidade e próximo vencimento. Prazo total e credor não são campos independentes. |
| A19 | visualizar total de dívidas consolidadas. | IMPLEMENTADA SEM VALIDAÇÃO SUFICIENTE | P2 · T03 | UI-05 · Dívidas exibe o total informado separado do orçamento. Acesso pelo navegador, sem cobrir todos os saldos. |
| A20 | classificar dívidas por prioridade de pagamento. | NÃO IMPLEMENTADA | P2 · T05 | Não foi localizada ordenação com critério explícito de quitação. |
| A21 | identificar dívidas com juros mais altos. | PARCIALMENTE IMPLEMENTADA | P2 · T05 | Taxa e unidade disponíveis, sem normalização comparativa comprovada. |
| A22 | registrar meus gastos com apostas online. | IMPLEMENTADA E TESTADA | P2 · T03 | Categoria apostas explícita, contada como despesa realizada. |
| A23 | informar frequência e valores das apostas. | PARCIALMENTE IMPLEMENTADA | P2 · T03 | Quantidade de registros e valores por mês, sem medida autodeclarada de frequência. |
| A24 | calcular perdas totais com apostas. | REFORMULAR | P1 · T03 | Consumo líquido categorizado não demonstra perdas líquidas de jogo. |
| A25 | receber alerta sobre padrão de comportamento de risco. | REFORMULAR | P4 · T05 | Não há evidência para inferir risco clínico de gastos. |
| A26 | receber um plano financeiro personalizado por IA. | REFORMULAR | P2 · T06 | Diagnóstico e educação com fallback, sem plano prescritivo validado. |
| A27 | que o plano considere minhas dívidas e apostas. | PARCIALMENTE IMPLEMENTADA | P2 · T06 | Base inclui dívida e orçamento e métricas de apostas. Plano integrado sem aceite. |
| A28 | recomendações de estratégias de quitação. | PARCIALMENTE IMPLEMENTADA | P2 · T05 | Guia educativo aborda contrato e prazo, sem comparar estratégias de quitação. |
| A29 | receber metas mensais realistas da IA. | REFORMULAR | P2 · T05 | Motor estima aporte necessário. IA não define meta automaticamente. |
| A30 | visualizar projeção de melhoria financeira. | PARCIALMENTE IMPLEMENTADA | P2 · T05 | Projeção mensal e simulador disponíveis, sem trajetória pessoal consolidada. |
| A31 | ajustar o plano conforme meu perfil de risco. | REFORMULAR | P4 · T06 | Sem recomendação individualizada por suitability demonstrada. |
| A32 | simular aposta vs investimento equivalente. | IMPLEMENTADA E TESTADA | P2 · T03 | UI-07 · Comparação educativa com valor hipotético verificada. Não calcula retornos de apostas. |
| A33 | ver quanto teria se investisse o dinheiro apostado. | IMPLEMENTADA E TESTADA | P2 · T03 | Capital e aporte hipotéticos isolados do estado persistido. |
| A34 | comparar projeções em diferentes prazos. | PARCIALMENTE IMPLEMENTADA | P2 · T05 | Prazo editável e tabela mensal. Comparação lado a lado não comprovada. |
| A35 | criptografia de todos os meus dados sensíveis. | NÃO CONFIRMADA | P1 · T01 | TLS configurável e hash de senha observáveis. Repouso, rotação e backups privados sem atestado. |
| A36 | que a IA tenha guardrails contra recomendações prejudiciais. | IMPLEMENTADA E TESTADA | P1 · T06 | Respostas e referências passam por limites e testes negativos com transporte simulado. |
| A37 | avisos sobre jogo compulsivo e apoio psicológico. | PARCIALMENTE IMPLEMENTADA | P2 · T07 | Texto educativo evita diagnóstico. Encaminhamento assistencial verificável pendente. |
| A38 | acesso ao suporte via chat integrado. | REFORMULAR | P3 · T07 | Chat financeiro educativo não constitui canal de suporte operacional. |
| A39 | FAQ com dúvidas frequentes. | PARCIALMENTE IMPLEMENTADA | P3 · T07 | Guias e ajuda contextual presentes. FAQ de suporte não identificada. |
| A40 | contato direto com atendimento humano em casos críticos. | ADIAR | P4 · T08 | Atendimento humano exigiria equipe, horários e protocolo. |
| M01 | atalhos de teclado para navegação rápida. | PARCIALMENTE IMPLEMENTADA | P2 · T02 | Tour aceita teclado. Atalhos globais e descoberta pelo usuário pendentes. |
| M02 | acessibilidade completa (WCAG AA). | PARCIALMENTE IMPLEMENTADA | P1 · T02 | UI-09 · Teclado, foco e contraste do texto base exercitados nas telas pertinentes. Leitor de tela e cobertura integral de contraste pendentes. |
| M03 | análise de padrões emocionais nas apostas. | FORA DE ESCOPO | P4 · T07 | Movimentações não permitem inferir emoção ou diagnóstico confiável. |
| M04 | definir limites de gastos com apostas. | PARCIALMENTE IMPLEMENTADA | P2 · T05 | Orçamento por categoria atende limite mensal. Alerta especializado não demonstrado. |
| M05 | modo escuro na interface. | IMPLEMENTADA E TESTADA | P3 · T07 | UI-09 · Preferência mantida após recarga e ao abrir Segurança. Contraste base e alternância do sistema validados em 17 estados. |
| M06 | encerrar sessões remotamente. | IMPLEMENTADA E TESTADA | P2 · T01 | Revogação remota por sessão ou de todas as outras, com isolamento por titular. |
| M07 | conversar com a IA para tirar dúvidas financeiras. | PARCIALMENTE IMPLEMENTADA | P1 · T06 | UI-06 · Resposta local com e sem totais, envio por teclado e nova tentativa após resposta inválida. IA externa desativada. |
| M08 | pedir esclarecimento sobre recomendações da IA. | PARCIALMENTE IMPLEMENTADA | P2 · T06 | Janela de contexto e nova pergunta cobertas com provedor simulado. |
| M09 | tutorial interativo ao entrar pela primeira vez. | IMPLEMENTADA E TESTADA | P2 · T02 | UI-02 · Tour sob demanda com 12 passos, acesso à importação e destino próprio do Assistente. Cinco cenários locais passaram. |
| M10 | registro de todas as sessões ativas na conta. | IMPLEMENTADA E TESTADA | P2 · T01 | UI-08 · Lista de sessões próprias e painel do autenticador consultados na conta de teste. |
| M11 | entender como a IA chegou às conclusões. | PARCIALMENTE IMPLEMENTADA | P1 · T06 | Fatos e referências vêm do servidor. Explicação das premissas varia conforme resposta. |
| M12 | dar feedback sobre recomendações da IA. | NÃO IMPLEMENTADA | P3 · T07 | Nenhum fluxo específico de feedback sobre a resposta foi localizado. |
| M13 | categorizar gastos por tipo (alimentação, transporte). | IMPLEMENTADA E TESTADA | P2 · T03 | Categorias são validadas nos comandos e na importação revisada. |
| M14 | criar categorias personalizadas de gastos. | NÃO IMPLEMENTADA | P2 · T04 | Lista CATEGORIES fechada, sem cadastro por titular. |
| M15 | histórico de conversas com a IA. | PARCIALMENTE IMPLEMENTADA | P2 · T06 | UI-06 · Conversas temporárias, limpeza ao alterar o resumo autorizado, reiniciar ou detectar troca do espaço. |
| M16 | relatório de transparência sobre uso dos meus dados. | PARCIALMENTE IMPLEMENTADA | P1 · T01 | Preferências e explicações na interface, sem relatório completo de tratamentos. |
| M17 | visualizar gastos em gráficos por categoria. | IMPLEMENTADA E TESTADA | P2 · T02 | UI-02 · Reclassificação manual atualiza o gráfico e os valores por categoria. Há lista textual e atalhos para o histórico. |
| M18 | comparar gastos mensais entre categorias. | PARCIALMENTE IMPLEMENTADA | P2 · T05 | Distribuição mensal por categoria e seletor de mês. Comparação simultânea limitada. |
| M19 | saber quais dados a IA acessa. | PARCIALMENTE IMPLEMENTADA | P1 · T06 | UI-06 · Painel explicita o contexto, o limite das últimas cinco interações e as restrições. Compartilhamento externo desligado. |
| M20 | simular investimentos em diferentes produtos. | REFORMULAR | P3 · T05 | Motor parametrizado por taxa e prazo. Produto real exigiria custos e regras próprios. |
| M21 | identificar categorias de maior gasto. | PARCIALMENTE IMPLEMENTADA | P2 · T05 | UI-05 · Ranking em Economizar usa despesas realizadas do orçamento e exclui a posição bancária. Projeções condicionais. |
| M22 | simular renegociação de dívidas. | NÃO IMPLEMENTADA | P3 · T05 | Cadastro de dívida sem motor de renegociação. |
| M23 | comparar renda fixa vs renda variável. | REFORMULAR | P3 · T05 | Taxa fixa hipotética não modela volatilidade ou risco real. |
| M24 | simular aportes mensais e juros compostos. | IMPLEMENTADA E TESTADA | P2 · T03 | UI-07 · Exercício em navegador com capital de R$ 100 e 12 aportes de R$ 50 a taxa zero. Fórmula do simulador preservada. |
| M25 | calcular economia com quitação antecipada. | NÃO IMPLEMENTADA | P3 · T05 | Saldo e parcela não bastam para estimar quitação antecipada. |
| M26 | histórico detalhado de apostas ao longo do tempo. | PARCIALMENTE IMPLEMENTADA | P2 · T05 | Movimentações têm datas e categoria. Falta histórico longitudinal específico. |
| M27 | calcular tempo para atingir metas de investimento. | PARCIALMENTE IMPLEMENTADA | P2 · T05 | Motor calcula aporte necessário até prazo. Estimativa inversa de prazo não observada. |
| M28 | definir metas financeiras de curto e longo prazo. | IMPLEMENTADA E TESTADA | P2 · T03 | UI-05 · Meta com alvo de R$ 800 criada na demonstração. Aporte de R$ 200 e histórico conferidos após recarga. |
| M29 | acompanhar progresso das metas em dashboard. | IMPLEMENTADA E TESTADA | P2 · T03 | UI-05 · Acompanhamento em Metas, com consulta de histórico, arquivamento e reativação. Visão geral preservada. |
| M30 | receber notificações de conquista de metas. | NÃO IMPLEMENTADA | P3 · T07 | Progresso disponível sem entrega ou preferência de notificação. |
| M31 | ajustar metas conforme mudança de vida. | PARCIALMENTE IMPLEMENTADA | P2 · T05 | Comandos editam meta com restrições em saldo inicial e histórico. |
| M32 | gamificação para engajar no progresso. | ADIAR | P4 · T07 | Benefício de gamificação não medido. Conectar com B23. |
| M33 | comparar meu progresso com meses anteriores. | PARCIALMENTE IMPLEMENTADA | P2 · T05 | Navegação mês a mês disponível, sem série consolidada comprovada. |
| M34 | visualizar evolução da saúde financeira ao longo do tempo. | REFORMULAR | P3 · T05 | Série de saúde depende de definição e cobertura por período. |
| M35 | login biométrico no app mobile. | ADIAR | P4 · T07 | Sem cliente móvel nativo. Avaliar passkeys web em T01. |
| B01 | exportar relatórios em PDF. | NÃO IMPLEMENTADA | P3 · T07 | PDF é entrada documental. Não foi localizado gerador de relatório PDF. |
| B02 | exportar dados em Excel/CSV. | PARCIALMENTE IMPLEMENTADA | P2 · T07 | CSV de lançamentos com valores em centavos. O formato de planilha nativo fica para avaliação posterior. |
| B03 | salvar múltiplos cenários financeiros. | NÃO IMPLEMENTADA | P3 · T05 | Cenário calculado na tela, sem coleção persistida de cenários. |
| B04 | criar snapshots do meu plano. | PARCIALMENTE IMPLEMENTADA | P3 · T05 | Ação de economia guarda base e percentual, sem snapshot geral do plano. |
| B05 | configurar lembretes de pagamento. | NÃO IMPLEMENTADA | P2 · T05 | Compromissos aparecem no painel, sem agendamento de lembrete individual. |
| B06 | lembretes de revisão orçamentária mensal. | NÃO IMPLEMENTADA | P2 · T07 | Sem ciclo de revisão mensal aderido pelo usuário. |
| B07 | notificações via email e push. | ADIAR | P3 · T07 | Sem serviço de push ou correio de notificações financeiras. |
| B08 | compartilhar relatórios com meu contador. | ADIAR | P4 · T08 | JSON baixável, sem delegação segura ao contador. |
| B09 | backup automático dos meus dados. | NÃO CONFIRMADA | P1 · T01 | Repositório não comprova política ativa do Azure nem ensaio de restauração. |
| B10 | personalizar cores do dashboard. | ADIAR | P4 · T07 | Cores de categoria predeterminadas. Baixa prioridade frente ao primeiro diagnóstico. |
| B11 | reorganizar widgets do painel. | ADIAR | P4 · T07 | Layout do dashboard é estático. |
| B12 | escolher moeda de exibição. | ADIAR | P4 · T08 | Contrato financeiro e importação usam BRL. |
| B13 | mudar idioma da interface. | ADIAR | P4 · T08 | Interface e formatação pt-BR. Tradução integral não observada. |
| B14 | avatar personalizado no perfil. | ADIAR | P4 · T07 | Primitivo avatar não equivale a upload e edição no perfil. |
| B15 | temas visuais alternativos. | PARCIALMENTE IMPLEMENTADA | P4 · T07 | UI-09 · Seletor único de tema do sistema, claro ou escuro. Faltam avaliação assistiva completa e opções além de M05. |
| B16 | integração com Open Banking. | BLOQUEADA POR DEPENDÊNCIA EXTERNA | P1 · T04B | Nenhum conector bancário implantado. Desdobrar em OF01–OF06. |
| B17 | importar extratos bancários automaticamente. | PARCIALMENTE IMPLEMENTADA | P1 · T04 | UI-02 · Importação opcional com revisão, detecção de duplicata e reversão de lote. Sem agendamento. |
| B18 | comunidade de apoio entre usuários. | FORA DE ESCOPO | P4 · T08 | Comunidade exigiria moderação e governança alheias ao primeiro valor. |
| B19 | conteúdo educacional financeiro. | IMPLEMENTADA E TESTADA | P2 · T06 | UI-07 · Oito lições locais, exemplos, quiz e fontes. Acertos, tentativa incorreta e reinício verificados no navegador. |
| B20 | podcasts e vídeos sobre educação financeira. | ADIAR | P4 · T07 | Conteúdo atual textual, sem catálogo multimídia verificado. |
| B21 | blog integrado com artigos. | ADIAR | P4 · T07 | Guias incorporados, sem fluxo editorial de blog identificado. |
| B22 | programa de indicação de amigos. | FORA DE ESCOPO | P4 · T08 | Indicações comerciais fora da entrega financeira. |
| B23 | conquistas e badges pelo uso. | ADIAR | P4 · T07 | Agrupar com M32. Ausência de evidência de valor de badges. |
| B24 | API para integrar com outras ferramentas. | REFORMULAR | P3 · T08 | API privada de comandos, sem contrato público a terceiros. |
| B25 | versão para tablets e smart TVs. | REFORMULAR | P4 · T07 | Site responsivo em desktop e celular. Smart TV não validada. |
| UX01 | Começar sem extratos antigos. | IMPLEMENTADA E TESTADA | P1 · T02 | Conta vazia e lançamento manual são suportados. Demo de estado vazio alcança o formulário sem arquivo. |
| UX02 | Receber diagnóstico no primeiro acesso. | PARCIALMENTE IMPLEMENTADA | P1 · T02 | Síntese por regras disponível, utilidade limitada sem base e sem diagnóstico guiado por saldo. |
| UX03 | Informar valores aproximados. | IMPLEMENTADA E TESTADA | P1 · T02 | UI-04 · Renda e despesas estimadas são opcionais no perfil. Sem escrita de lançamentos. |
| UX04 | Começar pelo saldo disponível atual. | NÃO IMPLEMENTADA | P1 · T03 | Posição inicial de meta tem data. Conta de caixa geral não possui saldo de abertura. |
| UX05 | Registrar gastos em linguagem natural. | NÃO IMPLEMENTADA | P2 · T04 | Chat educativo sem ferramenta de escrita, formulário ainda manual. |
| UX06 | Cadastrar receitas e despesas recorrentes. | NÃO IMPLEMENTADA | P1 · T04 | Classificação fixa e status previsto não criam agenda de recorrência. |
| UX07 | Receber previsões de saldo negativo. | PARCIALMENTE IMPLEMENTADA | P1 · T05 | Há resultado mensal projetado. Falta saldo inicial e percurso diário. |
| UX08 | Receber alertas de vencimentos. | PARCIALMENTE IMPLEMENTADA | P2 · T05 | Painel de próximos compromissos sem alerta agendado comprovado. |
| UX09 | Automatizar categorização. | PARCIALMENTE IMPLEMENTADA | P1 · T04 | Classificador de importação sugere categoria, sujeito a revisão. Regras pessoais ausentes. |
| UX10 | Registrar despesas por voz. | ADIAR | P3 · T04 | Sem captura de voz implementada. Exigiria permissão e privacidade. |
| UX11 | Receber resumo financeiro semanal. | NÃO IMPLEMENTADA | P2 · T05 | Há visão mensal, sem resumo semanal recorrente. |
| UX12 | Identificar informações financeiras ausentes. | PARCIALMENTE IMPLEMENTADA | P1 · T02 | UI-02 · Saldo ausente, receita desconhecida, mês sem renda confirmado e lançamentos só de caixa têm tratamento distinto. |
| UX13 | Utilizar modo simplificado. | NÃO IMPLEMENTADA | P1 · T02 | Demonstração e tour ajudam, mas não há modo simplificado de dados reais. |
| UX14 | Migrar estimativas para registros reais sem duplicação. | PARCIALMENTE IMPLEMENTADA | P1 · T03 | Estimativas do perfil não entram no realizado, mas conciliação por origem e período falta. |
| UX15 | Sincronizar informações bancárias mediante autorização. | BLOQUEADA POR DEPENDÊNCIA EXTERNA | P1 · T04B | Não há sincronização bancária ou mandato. Consolidar OF01 e OF02. |
| UX16 | Registrar despesas em poucos segundos. | PARCIALMENTE IMPLEMENTADA | P1 · T02 | UI-02 · Registro rápido compartilhado entre painel e histórico. Edição e exclusão confirmada testadas. Falta medir o tempo com pessoas. |
| UX17 | Experimentar a aplicação com dados fictícios antes do cadastro. | IMPLEMENTADA E TESTADA | P1 · T02 | UI-04 · Entrada pela página inicial validada em contexto novo, sem login. |
| OF01 | Conectar contas bancárias mediante autorização. | BLOQUEADA POR DEPENDÊNCIA EXTERNA | P1 · T04B | UI-03 · Confirmação e vínculo da instituição sintética em Contas. Autorização externa pendente. |
| OF02 | Sincronizar movimentações automaticamente. | NÃO IMPLEMENTADA | P1 · T04B | Análise de arquivo é manual, sem job de sincronização. |
| OF03 | Visualizar estado e última atualização das conexões. | PARCIALMENTE IMPLEMENTADA | P2 · T04B | UI-03 · Data de recebimento, validade, erro e recuperação verificados com resposta sintética. Sem sincronização real. |
| OF04 | Revogar autorizações e desconectar instituições. | PARCIALMENTE IMPLEMENTADA | P1 · T04B | UI-03 · Cancelamento e confirmação de revogação testados com recarga. Retenção externa pendente. |
| OF05 | Conciliar dados bancários com registros existentes. | PARCIALMENTE IMPLEMENTADA | P1 · T03 | UI-02 · Origens identificadas e totais separados. Falta contrato de conciliação entre extratos, banco e registros manuais. |
| OF06 | Continuar utilizando o LAS sem conexão bancária. | IMPLEMENTADA E TESTADA | P1 · T02 | UI-02 · Cadastro de receita e despesa, conferência do resumo e exportação da demonstração sem conectar banco. |
| OF07 | Controlar quais informações podem ser processadas pela IA. | PARCIALMENTE IMPLEMENTADA | P1 · T06 | Consentimentos para texto, métricas e visão. Sem linhagem Open Finance. |
| OF08 | Gerenciar permissões de tratamento de dados. | PARCIALMENTE IMPLEMENTADA | P1 · T01 | UI-08 · Permissões preservadas e limites do assistente local explícitos. Registro por finalidade ainda depende de contrato. |
