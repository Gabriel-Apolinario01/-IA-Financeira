# Motor financeiro e cenários de aceitação

A unidade persistida é o centavo inteiro. `parseMoney` reconhece entrada BRL, `assertMoney` limita magnitude por campo e `safeSum` verifica inteiros seguros. `simulate` usa Decimal com precisão 40, taxa anual efetiva e aporte ao fim do mês. O arredondamento HALF_UP é aplicado à saída. Há testes para R$ 1.000 a 12% por 12 meses (R$ 1.120) e 12 aportes de R$ 100 a zero (R$ 1.200).

`monthMetrics` calcula em separado consumo, caixa bruto e previsões. Natureza opcional usa a direção histórica como fallback em registros legados. Transferência e pagamento de fatura ficam fora de consumo; a direção continua contando em caixa bruto. Duas pernas de transferência precisam de contas para produzir posição por conta. O mês pode resultar em superávit sem dinheiro disponível hoje. Renda positiva, zero confirmado e desconhecida têm estados diferentes. Metas preservam saldo inicial datado, aportes e retiradas. Patrimônio, crédito recebido, empréstimos, resgates e dinheiro reservado exigem contas de posição antes de calcular disponibilidade.

**Defeito funcional confirmado P1.** Compra sintética de R$ 99,00 em 31/01 e devolução em 02/02 são rejeitadas em `validateRefundLinks`, linha 101. O teste existente em `tests/nature-finance.test.ts:36` exige essa rejeição. Sem vínculo, o movimento permanece em revisão e o consumo líquido entre competências pode ficar superestimado. Proposta para T03: preservar compra no mês original, apresentar estorno no mês do crédito e permitir visão conciliada do par. Validar explicitamente se uma categoria pode ficar negativa no mês da devolução; não apagar ou mover o gasto anterior. Decidir a apresentação com o responsável financeiro antes de mudar a regra.

| Caso proposto com dados fictícios | Resultado esperado da T03 |
|---|---|
| Compra R$ 99 em janeiro, dois créditos de R$ 40 e R$ 59 em fevereiro | Caixa nas datas reais, total líquido do par zero; terceiro estorno acima do original recusado. |
| Chargeback provisório depois revertido | Estado de contestação próprio; confirmação e reversão idempotentes. |
| Transferir R$ 500 entre A e B; compra no cartão R$ 120; pagar fatura R$ 120 | Patrimônio consolidado inalterado na transferência; consumo total R$ 120; fatura quita passivo. |
| Compra em 3 parcelas, uma já no extrato e outra prevista | Associar competência e liquidação sem lançar total da compra mais três consumos. |
| Empréstimo de R$ 2.000 e resgate de R$ 800 | Financiamento ou troca de ativos, sem reclassificação automática como renda. Separar juros efetivos e principal. |
| Renda aproximada R$ 2.000, entrada real R$ 1.900, sincronização posterior do mesmo crédito | Planejado continua identificável, realizado fica R$ 1.900. Conciliar origem, sem adicionar R$ 3.900 ou R$ 5.800. |
| Saldo inicial datado R$ 300, compra R$ 50, meta com R$ 100 já reservados | Mostrar data, saldo de posição, consumo e parcela reservada separados; impedir desconto duplo da reserva. |
| Duas compras BRL iguais em dias/horários próximos, PDF + OFX + banco | Confiança e candidatos de conciliação sujeitos a revisão; identificador forte no escopo do titular. Não fundir só por valor e descrição. |
| Despesa recorrente altera valor no próximo mês; estorno de categoria personalizada arquivada | Alterar apenas ocorrência escolhida, preservar histórico e categoria original. |
| Dois clientes confirmam ao mesmo tempo com uma revisão antiga | Repetição idêntica não cria evento, comando divergente recebe conflito e recarrega. |

Orçamento por categoria/mês, dívida com parcela vinculada, meta e projeção mensal existem. Falta cronograma diário de caixa por conta, competência de cartão, contas de patrimônio, recorrência e reconciliação multiorigem. Testes atuais: `tests/{finance,nature-finance,dashboard,repository,imports,educational-comparison}.test.ts`.
