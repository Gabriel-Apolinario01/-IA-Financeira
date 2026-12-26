export const TOUR_STORAGE_KEY = 'ia-financeira:onboarding-tour:v1';
export type TourView = 'overview' | 'transactions' | 'accounts' | 'savings' | 'goals' | 'learn' | 'assistant' | 'settings';
export type TourKind = 'main' | 'context' | 'document';
export type TourStep = {
  title: string;
  description: string;
  target?: string;
  view?: TourView;
};

function accountsStep(account: boolean, bankProfile?: string): TourStep {
  const descriptions = new Map(Object.entries({
    synthetic: 'Em Conectar conta, confirme a simulação com uma instituição fictícia. Para revisar um arquivo, escolha Importar extrato.',
    sandbox: 'Em Conectar conta, o Sandbox da Pluggy usa dados fictícios. Autorize na janela de teste ou use Importar extrato.',
    personal: 'Uma conexão real exige sua autorização de leitura. Em Conectar conta, confira as opções disponíveis para você. Também é possível usar Importar extrato.',
  }));
  const description = !account
    ? 'A demonstração usa exemplos fictícios neste navegador. Entre em uma conta para consultar as conexões disponíveis.'
    : descriptions.get(bankProfile ?? '') ??
      'Confira a disponibilidade em Conectar conta ou use Importar extrato. Revise os lançamentos antes de confirmar.';
  return { title: 'Contas bancárias', target: 'page-accounts', view: 'accounts', description };
}

const securityStep: TourStep = {
  title: 'Segurança da conta', target: 'account-security', view: 'settings',
  description: 'Em Acesso e segurança, abra a segurança da conta, quando disponível, para gerenciar sessões e autenticação em dois fatores.',
};

function settingsSteps(account: boolean): TourStep[] {
  return [
    { title: 'Configurações do seu espaço', target: 'page-settings', view: 'settings', description: 'Revise seu perfil e escolha a aparência do FinPilot. A preferência de tema vale para este navegador.' },
    { title: 'Privacidade e dados', target: 'account-privacy', view: 'settings', description: account ? 'Na Central de privacidade, consulte e ajuste suas autorizações e acesse as opções para exportar ou excluir seus dados.' : 'Na demonstração, exporte uma cópia dos dados fictícios ou gerencie os exemplos nas configurações.' },
  ];
}

export function mainTour(account: boolean, bankProfile?: string): TourStep[] {
  return [
    { title: 'Um passo de cada vez', description: 'Conheça o FinPilot. Use Voltar, Próximo ou Esc para sair a qualquer momento. Seus registros serão preservados.' + (account ? ' Você está no espaço da sua conta.' : ' Você está na demonstração, com dados fictícios.') },
    { title: 'Entenda o resultado do mês', target: 'month-summary', view: 'overview', description: 'Aqui você compara receitas reconhecidas e consumo do mês. O resultado é calculado a partir dos seus registros: não é seu saldo bancário nem dinheiro automaticamente disponível para gastar.' },
    { title: 'Organize seus lançamentos', target: 'nav-transactions', view: 'overview', description: 'Em Lançamentos ficam suas entradas, saídas, orçamento e dívidas. Vamos conhecer essa área.' },
    { title: 'Adicione um lançamento', target: 'add-transaction', view: 'transactions', description: 'Use este botão para registrar manualmente uma receita ou despesa, informando descrição, valor, data, categoria e situação. O tour não abre nem preenche o formulário.' },
    { title: 'Extrato, foto ou PDF', target: 'document-entry', view: 'transactions', description: 'Se preferir, abra Importar para revisar arquivos. São aceitos CSV, TSV, OFX, fotos e PDFs. A leitura prepara uma revisão; nada entra nos registros sem sua confirmação.' + (account ? ' Confira sempre os campos extraídos.' : ' Na demonstração, fotos e PDFs exigem entrar em uma conta.') },
    { title: 'Encontre e confira seus registros', target: 'transaction-records', view: 'transactions', description: 'Busque por descrição e filtre por categoria ou situação. A lista abaixo mostra os lançamentos do mês escolhido. Valores previstos não entram no resultado realizado.' },
    accountsStep(account, bankProfile),
    { title: 'Explore possibilidades de economia', target: 'nav-savings', view: 'savings', description: 'Em Economizar, compare cenários de redução de gastos. São estimativas hipotéticas: escolher um cenário não reduz despesas nem comprova dinheiro economizado.' },
    { title: 'Dê um nome ao seu objetivo', target: 'nav-goals', view: 'goals', description: 'Em Metas, crie objetivos e acompanhe valores que você informa como guardados. Registrar uma movimentação não transfere dinheiro nem verifica seu saldo no banco.' },
    { title: 'Conheça os recursos educativos', target: 'learn-guides', view: 'learn', description: 'Em Aprender, explore guias, comparações e simuladores. O conteúdo ajuda a compreender seus registros e a planejar com autonomia.' },
    { title: 'Aprender e conversar', target: 'nav-assistant', view: 'assistant', description: 'Em Aprender você encontra os guias e os simuladores. Para conversar, abra Assistente pelo menu.' },
    { title: 'Seu chat financeiro', target: account ? 'chat-question' : 'financial-chat', view: 'assistant', description: account ? 'Escreva sua dúvida aqui. Você escolhe se a resposta local pode usar os totais do orçamento. O tour não marca autorizações nem envia perguntas. Evite informações pessoais.' : 'Entre em uma conta para conversar. Os guias e o simulador continuam disponíveis na demonstração.' },
    ...(account ? [securityStep] : []),
    ...settingsSteps(account),
    { title: 'Pronto para explorar', description: 'Siga no seu ritmo. Você pode rever este tour ou abrir a ajuda da tela pelo botão “Precisa de uma mão?”.' },
  ];
}

export function documentTour(account: boolean, exists: (target: string) => boolean): TourStep[] {
  const steps: TourStep[] = [{ title: 'Como importar e revisar um documento?', target: 'document-upload', description: 'Selecione um arquivo em “Extrato, foto ou PDF”. A leitura não adiciona lançamentos automaticamente.' + (!account ? ' Entre em uma conta para usar fotos e PDFs.' : '') }];
  const conditional: TourStep[] = [
    { target: 'document-extract', title: 'Peça a leitura do arquivo', description: '“Extrair dados” lê o documento selecionado. Confira se o texto e os números estão legíveis. Este tour não inicia a extração nem autoriza envio para IA.' },
    { target: 'document-fields', title: 'Confira cada campo', description: 'Revise descrição, data do lançamento, valor, categoria, natureza e situação. Vencimento não comprova pagamento. Corrija campos ausentes ou ambíguos usando o documento como referência.' },
    { target: 'document-select', title: 'Escolha os lançamentos revisados', description: 'Depois de conferir os campos, selecione os lançamentos que deseja adicionar. Campos incompletos precisam ser corrigidos antes. O tour não seleciona nenhuma linha.' },
    { target: 'document-confirm', title: 'Confirme quando estiver pronto', description: '“Confirmar e adicionar” salva apenas os lançamentos revisados e selecionados. Confira duplicidades e o mês da data informada. O tour não aciona este botão.' },
  ];
  steps.push(...conditional.filter(step => exists(step.target!)));
  if (steps.length === 1) steps.push({ title: 'Continue quando tiver um arquivo', description: 'Após selecionar uma foto ou PDF e extrair os dados, reabra esta ajuda para conhecer os campos de revisão. Você não precisa enviar um documento para encerrar o tour.' });
  return steps;
}

export function contextTour(view: TourView, account: boolean, exists: (target: string) => boolean, bankProfile?: string): TourStep[] {
  if (view === 'transactions') return exists('document-upload') ? documentTour(account, exists)
    : [{ target: exists('transaction-filters') ? 'transaction-filters' : 'history-tabs', title: 'Organize seus lançamentos', description: 'No histórico, busque um registro ou abra os filtros. Para revisar documentos, use Importar.' }];
  if (view === 'accounts' && account && exists('bank-connect')) {
    const intro = { ...accountsStep(account, bankProfile), target: 'bank-connect', view: undefined };
    return exists('bank-import') ? [intro, { target: 'bank-import', title: 'Importar extrato',
      description: 'Escolha CSV, TSV, OFX, foto ou PDF. Confira colunas, valores e duplicidades antes de confirmar. Depois, revise os vínculos em Lançamentos.' }] : [intro];
  }
  if (view === 'learn') return [{ target: 'learn-guides', title: 'Aprender', description: 'Escolha um guia, faça uma simulação ou compare cenários.' }];
  if (view === 'settings') {
    return [...settingsSteps(account), ...(account ? [securityStep] : [])].map(step => ({ ...step, view: undefined }));
  }
  const targets: Partial<Record<TourView, string>> = { savings: 'savings-intro', goals: 'goals-summary' };
  return mainTour(account, bankProfile)
    .filter(step => step.view === view && (!step.target?.startsWith('nav-') || targets[view]))
    .map(step => ({ ...step, view: undefined, target: targets[view] ?? step.target }));
}
