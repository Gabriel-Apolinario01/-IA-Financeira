# Usabilidade e primeiro valor

O LAS já faz algo que dá trabalho no papel: recalcula o mês após uma edição, separa consumo de transferência, acompanha metas e permite revisar um arquivo antes de registrar vários itens. Para quem só quer anotar um gasto, escolher situação, categoria e classificação pode levar mais esforço do que escrever uma linha. E uma pessoa que sabe quanto tem na conta, mas não tem extrato, ainda não consegue usar esse saldo datado como ponto de partida do caixa.

## Oito jornadas sintéticas

Em Chrome local, cada cenário começou em um contexto novo de demonstração com coleções vazias. A automação dispensou o convite do tour e navegou por controles visíveis em 1360 e 390 px. Os números contam cliques até chegar ao conteúdo ou formulário, incluindo dispensar o convite. Não incluem digitação, submissão, entrada pela landing ou tempo de compreensão. O perfil de renda variável começou em Configurações; os demais, na Visão geral. Foram 16 percursos observados, nenhum com rolagem horizontal da página no ponto medido e nenhuma requisição externa observada nesses percursos.

| Perfil e tarefa | Cliques desktop / móvel | Evidência e limite |
|---|---:|---|
| Iniciante procura diagnóstico | 3 / 3 | Aprender → Entenda seu mês → Resumo do mês. A explicação existe no estado vazio, mas não reconstrói o saldo da pessoa. |
| Pessoa endividada procura cadastrar uma dívida | 4 / 4 | Lançamentos → Dívidas → Adicionar dívida. Identificação e saldo obrigatórios; parcela, juros e vínculo exigem decisões adicionais. |
| Renda variável informa uma aproximação | 2 / 2 | Editar perfil exibe tipo de renda e estimativa. Sem campo obrigatório nesse formulário. Acesso por Configurações tem descoberta limitada. |
| Pessoa que deseja economizar cria uma meta | 3 / 3 | Metas → Criar nova meta. Alvo, valor já reservado e data de referência representam conceitos diferentes. |
| Pessoa sem extrato registra despesa | 2 / 2 | Formulário acessível pelo painel. Descrição de despesa comum, valor e data são obrigatórios; data já vem preenchida. |
| Pessoa com várias contas procura importação | 2 / 2 | Chega a Importar extrato em Lançamentos. Exige arquivo e referência de conta; não foi ensaiada sincronização, ausente na versão atual. |
| Pessoa que recusa IA externa busca orientação | 3 / 3 | Diagnóstico local mostra pontos de atenção com IA desligada. Nenhum envio externo observado. |
| Pessoa que recusa conexão bancária registra gasto | 3 / 3 | Lançamentos → Adicionar lançamento. A entrada manual dispensa a conexão. |

Numa segunda verificação, quatro formulários foram salvos e recarregados nos dois tamanhos. Uma despesa de R$ 10,50 persistiu exatamente uma vez. Uma meta de R$ 120,00, uma dívida de R$ 300,00 sem parcela e uma previsão de renda de R$ 1.800,00 preservaram seus valores sem criar transações. Os números de campos obrigatórios visíveis foram respectivamente 3, 3, 2 e 0. O teste de recarga usa localStorage descartável; o teste de persistência autenticada está na [baseline](TEST-BASELINE.md). A primeira tentativa do navegador não alcançou o servidor de outra sandbox. Um seletor da etiqueta desktop também expirou no celular. Usar o mesmo loopback e aguardar o controle de navegação visível permitiu concluir os percursos.

## Fricção e transições

| Prioridade | Frequência estimada e impacto | Proposta para experimentar |
|---|---|---|
| P1 | Alta no primeiro acesso sem histórico. Painel e diagnóstico têm pouca base e não aceitam posição inicial geral. | Caminho A: objetivo, saldo disponível com data, renda aproximada, despesas essenciais/variáveis e compromissos opcionais. Mostrar o que ainda falta e um próximo passo útil. |
| P1 | Alta para quem lança despesas diariamente. Formulário completo repete escolhas e expõe terminologia. | Registro rápido com defaults visíveis e edição, regras pessoais reversíveis e recorrência determinística. Linguagem natural só gera rascunho. Adiar voz até demonstrar benefício. |
| P1 | Quando se troca de arquivo para banco, o mesmo gasto pode chegar por mais de uma fonte. | Caminho B: importar CSV/TSV/OFX, PDF ou foto para revisar um período escolhido. Preservar origem e correções. Caminho C: Sandbox bancário identificado e opcional, só após T01/T03. |
| P2 | Quando há cartão, metas e dívida simultaneamente, “resultado”, “fluxo” e “reservado” podem ser confundidos. | Explicar o valor e sua data junto ao componente; testar se o usuário consegue dizer quanto pode gastar. |
| P2 | Em foto/PDF ou celular pequeno, conferência de campos incertos é necessária e pode atrasar a primeira confirmação. | Manter erro junto ao campo e seleção desfeita quando inválido; testar zoom, leitor de tela e retorno de foco. Sem atestado WCAG. |

Frequência é hipótese baseada nos caminhos da interface. Não há estimativa observada de satisfação, abandono ou retenção. Em uso recorrente, testar primeiro regras de categorização e sugestões baseadas em correções, calendário, lembretes opt-in, assinaturas, alerta de orçamento e resumo semanal. Somente sugerir ações quando houver informação suficiente. Fechamento mensal, acompanhamento de metas e guias por situação podem justificar o retorno sem exigir novo extrato.

### Do aproximado ao realizado

Registrar proveniência e data para todo valor **informado**. Distinguir estimativa, previsto e realizado, e marcar **sincronizado** como origem, mantendo também o estado de liquidação. Renda desconhecida continua nula e zero requer confirmação. Exemplo: saldo inicial R$ 300 em 01/12 abre a posição, sem receita. Uma despesa estimada de R$ 100 orienta o plano; uma compra real de R$ 90 reconhece somente R$ 90 de consumo. Quando o banco trouxer a mesma compra, vincular a evidência uma vez e mostrar eventual estimativa restante separadamente. Casos candidatos exigem revisão. [Cenários do motor](FINANCIAL-ENGINE.md)

### Validação futura com pessoas

Recrutar participantes consentidos com e sem experiência, renda variável e uso prioritário de celular. Usar situações fictícias em sessões observadas. Comparar o fluxo atual e o rápido em ordem alternada. Cronometrar da entrada ao primeiro diagnóstico interpretado corretamente (alvo de até 2 min), e do painel à despesa confirmada; contar erros de valor/data, campos repetidos, desistências e pedidos de ajuda. Pedir que a pessoa explique saldo, projeção e origem da informação. Testar separadamente teclado, leitor de tela e zoom. Verificar que ambos os caminhos funcionam sem extrato e sem reconstruir histórico.

Em piloto posterior e opt-in, medir retorno com ação útil em D7 e D30 por coorte, com denominador e perdas de acompanhamento explícitos. Comparar abandono por etapa com o mesmo mecanismo de medição. Agregar eventos sem textos, documentos ou valores pessoais. Não há dados de campo desses indicadores na T00.
