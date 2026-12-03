# Plano de regressão LAS 2.0

| Etapa | Fixture e ação | Evidência exigida para passar |
|---|---|---|
| T01 dependências | Instalação limpa no Windows e no Linux; auditorias separadas e npm ls de cada crítico/alto | Lock consistente, zero alto/crítico sem tratamento aprovado, pacote de produção executa OCR local, lint/typecheck e baseline preservados. |
| T01 identidade | Duas contas fictícias e sessões em dois navegadores, recuperação em transporte de e-mail local, token expirado/usado e revogação | Resposta uniforme, titular correto, token de uso único, sem segredos em logs e alteração de outra conta. |
| T01 privacidade | Exportar, excluir workspace e inventariar cadastro, sessão, recibos, limites auxiliares e backups | Escopo comunicado coincide com dados efetivamente tratados. Não excluir a conta de outro titular. Teste de restauração em banco separado. |
| T02 onboarding | Conta vazia com renda ausente, zero declarado e renda variável; repetir em 390 px e teclado | Primeiro valor sem extrato, estimativa etiquetada, erro compreensível, foco retorna e nenhuma transação implícita. |
| T03 dinheiro | Compra/estorno entre meses, múltiplos estornos, transferência, fatura, parcelas, empréstimo, patrimônio, resgate e snapshot datado | Totais de caixa, consumo e posição reconciliados até o centavo; duas edições concorrentes não perdem dados. Ver FINANCIAL-ENGINE. |
| T04 automação | Duas execuções para uma ocorrência, edição só de um mês, reimportação da mesma linha e leitura OCR/IA divergente | Cada ocorrência tem chave estável; correção manual prevalece e confirmação continua explícita. |
| T04B banco | Conector fictício com duas páginas, pendente→efetivo, exclusão, webhook repetido/atrasado, revogação durante sync e conflito com arquivo | Sem duplicata ou acesso cruzado, checkpoint atômico, histórico da origem reconstruível; manual continua disponível. |
| T05 previsão | Saldo inicial conhecido/ausente, vencimento previsto e pagamento real da mesma parcela | Lacuna explícita quando necessária; projetado não altera realizado e risco tem data e premissas. |
| T06 IA | Stub inspeciona payload de origem manual, bancária e mista; simular indisponibilidade, excesso de cota e resposta inválida | Sem dado bancário externo, números derivados no servidor, identidade isolada, fallback educativo ou mensagem controlada e nenhuma escrita. |
| T07 experiência | Participantes consentidos, preferência de lembretes/retirada, tarefas por teclado e leitor de tela | Compreensão de saldo, controle de frequência e evidências de D7/D30 conforme protocolo. |
| T08 produção | Ensaio isolado de restauração e revogação ponta a ponta, rotação de segredo de webhook e reconciliação sob carga | RPO/RTO, segurança, jurídico, contrato, suporte e margem aprovados antes de qualquer tráfego real. |

Recuperar a baseline com `npm ci`, `npm run lint`, `npm run typecheck`, `npm test`, `npm run test:integration`, `npm run build`, auditorias completa e de runtime. CI Linux testa o ZIP efetivamente empacotado. Usar fixtures fictícias e cenários com e sem dados. Anexar SHA, ambiente e código de saída a cada resultado novo. Incluir no plano real de acessibilidade teclado, leitor de tela, zoom e erros de entrada; uma pontuação automática não encerra M02.
