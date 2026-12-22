// Catálogo de textos da interface (NFR-13, ARCHITECTURE seção 12). Idioma único: pt-BR.
// Nenhum texto fixo em componente. Sem emojis.
export const ptBR = {
  'app.name': 'RotinaFácil',
  'nav.label': 'Navegação principal',
  'nav.week': 'Semana',
  'nav.day': 'Dia',
  'nav.add': 'Adicionar',
  'nav.tasks': 'Tarefas',
  'nav.more': 'Mais',
  'week.title': 'Semana',
  'week.empty': 'A visão da semana ainda não está disponível.',
  'week.emptyHint': 'Quando estiver pronta, seus compromissos e sessões vão aparecer aqui.',
  'day.title': 'Dia',
  'day.empty': 'A visão do dia ainda não está disponível.',
  'day.emptyHint': 'Quando estiver pronta, a linha do tempo do dia vai aparecer aqui.',
  'add.title': 'Adicionar',
  'add.empty': 'Ainda não é possível adicionar itens nesta versão.',
  'add.emptyHint': 'É aqui que você vai escrever sua rotina com as suas palavras.',
  'tasks.title': 'Tarefas',
  'tasks.empty': 'As tarefas ainda não estão disponíveis.',
  'tasks.emptyHint': 'É aqui que as tarefas do dia vão aparecer.',
  'more.title': 'Mais',
  'more.empty': 'Ainda não há opções nesta tela.',
  'more.emptyHint': 'Tipos de rotina, configurações, exportar e importar vão aparecer aqui.',
  'more.iconCredit': 'Ícones: Font Awesome Free, CC BY 4.0',
} as const;

export type MessageKey = keyof typeof ptBR;

export function t(key: MessageKey): string {
  return ptBR[key];
}
