// T-065 (N8; RF-06..RF-18, RF-20): com o servidor desligado DE VERDADE e o navegador sem rede, o app abre pelo
// service worker e os fluxos entregues funcionam, com o que se grava continuando depois de recarregar e de abrir
// outra janela. RF-19, RF-24 e "apagar tudo" sem rede estão em pwa-offline.spec.ts; pacote e cache, em
// pwa-package.spec.ts. Sem a entrada por texto e por voz (D-81). Os casos de erro de cada fluxo ficam nos E2E da
// própria tela. Tudo entra pela interface, por teclado. Hoje é terça, 22/12/2026, 10:00. Dados fictícios.
import { expect, type Page } from '@playwright/test';
import { addFixed, cached, openOffline, reopen, test } from './pwa';

test.use({ serviceWorkers: 'allow' });

const NOW = '2026-12-22T10:00:00';
const WEEKDAYS = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex'];

const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' });
const link = (page: Page, name: string) => page.getByRole('link', { name, exact: true });
const heading = (page: Page) => page.getByRole('heading', { level: 1 });
const dialog = (page: Page) => page.getByRole('dialog');
const question = (page: Page) => page.getByRole('alertdialog');
const status = (page: Page, text: string) => page.getByRole('status').filter({ hasText: text });
const block = (page: Page, title: string) => page.getByRole('button', { name: new RegExp(`^${title}, `) });

async function addActivity(page: Page, app: string, name: string, type: string, minutes: string, times: string, period?: string) {
  await page.goto(`${app}#/novo`);
  await page.getByRole('radio', { name: 'Atividade a encaixar' }).press('Space');
  await page.getByRole('textbox', { name: 'Nome' }).fill(name);
  await page.getByLabel('Tipo').selectOption({ label: type });
  await page.getByLabel('Duração de cada vez').selectOption(minutes);
  await page.getByLabel('Vezes por semana').selectOption(times);
  if (period) await page.getByLabel('Período').selectOption(period);
  await button(page, 'Salvar').press('Enter');
  await expect(page.getByRole('heading', { name, exact: true })).toBeVisible();
}

/** Abre os detalhes do bloco e escolhe a ação. */
async function act(page: Page, title: string, action: 'Editar' | 'Mover' | 'Remover') {
  await block(page, title).first().press('Enter');
  await dialog(page).getByRole('button', { name: new RegExp(`^${action}: `) }).first().press('Enter');
}

test('sem servidor: o service worker não usa eval e a janela nova abre o app', async ({ app, server }) => {
  const page = await app.newPage();
  await page.goto(server.app);
  const source = await page.evaluate(() => fetch('./sw.js').then((r) => r.text()));
  expect(source).toContain('caches');
  expect(source).not.toMatch(/\beval\s*\(|\bFunction\s*\(|\bimportScripts\s*\(/);
  await page.close();

  const offline = await openOffline(app, server, NOW);
  await offline.page.close();
  const next = await app.newPage();
  for (const url of [server.app, `${server.app}index.html`, `${server.app}#/semana`]) {
    await next.goto(url);
    await expect(next.getByRole('navigation')).toBeVisible();
    await expect(heading(next)).toBeVisible();
  }
  expect(await cached(next)).toEqual(offline.before);
  expect(offline.problems).toEqual([]);
  expect(offline.outside).toEqual([]);
});

test('sem rede: cadastrar, montar a semana, ajustar, propor de novo, filtrar e aceitar', async ({ app, server }) => {
  const { page, before, problems, outside } = await openOffline(app, server, NOW);

  // RF-06: fixos e atividades pelo formulário
  await addFixed(page, server.app, 'Trabalho', WEEKDAYS, '09:00', '18:00');
  await addFixed(page, server.app, 'Faculdade', WEEKDAYS, '18:00', '22:00');
  await addActivity(page, server.app, 'Projeto', 'Estudos', '240', '3', 'noite');
  await addActivity(page, server.app, 'Academia', 'Treino', '60', '1');

  // RF-07, RF-13: os fixos aparecem na semana
  await page.goto(`${server.app}#/semana`);
  await expect(block(page, 'Trabalho')).toHaveCount(5);
  await expect(block(page, 'Faculdade')).toHaveCount(5);
  await expect(block(page, 'Academia')).toHaveCount(0);

  // RF-08, RF-09: montar e ver o que não coube
  await button(page, 'Montar semana').press('Enter');
  await expect(status(page, 'Semana montada.')).toBeVisible();
  await expect(block(page, 'Projeto')).toHaveCount(2);
  await expect(block(page, 'Academia')).toHaveCount(1);
  await page.getByRole('link', { name: /não coube/ }).press('Enter');
  await expect(heading(page)).toHaveText('Não coube');
  await expect(page.getByText('2 de 3 couberam.')).toBeVisible();
  await expect(page.getByText('Reduzir para 2 vezes por semana.')).toBeVisible();
  await link(page, 'Voltar').press('Enter');

  // RF-11: propor de novo muda o que há como mudar
  const first = (await block(page, 'Academia').getAttribute('aria-label'))!;
  await button(page, 'Opções da semana').press('Enter');
  await dialog(page).getByRole('button', { name: 'Propor de novo', exact: true }).press('Enter');
  await expect(block(page, 'Academia')).not.toHaveAttribute('aria-label', first);
  const proposed = (await block(page, 'Academia').getAttribute('aria-label'))!;

  // RF-10, RF-17: mover (a sessão fica travada), desfazer e mover de novo
  const moved = 'Academia, Dom 27, 13:00 a 14:00, sessão, travada';
  const move = async () => {
    await act(page, 'Academia', 'Mover');
    await dialog(page).getByRole('button', { name: 'Dom 27', exact: true }).press('Enter');
    await dialog(page).getByRole('combobox', { name: 'Início' }).selectOption({ label: '13:00' });
    await button(page, 'Salvar').press('Enter');
    await expect(button(page, moved)).toBeVisible();
  };
  await move();
  await button(page, 'Desfazer').press('Enter');
  await expect(status(page, 'Desfeito.')).toBeVisible();
  await expect(block(page, 'Academia')).toHaveAttribute('aria-label', proposed);
  await move();

  // RF-11: com o resto sem alternativa, avisa; aceitar marca a semana
  await button(page, 'Opções da semana').press('Enter');
  await dialog(page).getByRole('button', { name: 'Propor de novo', exact: true }).press('Enter');
  await expect(status(page, 'Esta é a única disposição possível.')).toBeVisible();
  await button(page, 'Aceitar semana').press('Enter');
  await expect(page.getByText(/^Semana aceita\. Ajustes na aceitação: \d+\./)).toBeVisible();

  // RF-12: filtro por tipo
  const filter = (name: string) => page.getByRole('group', { name: 'Filtrar por tipo' }).getByRole('button', { name, exact: true });
  await filter('Treino').press('Enter');
  await expect(block(page, 'Academia')).toHaveCount(1);
  await expect(block(page, 'Projeto')).toHaveCount(0);
  await filter('Todos').press('Enter');
  await expect(block(page, 'Projeto')).toHaveCount(2);

  // RF-18: recarregado pelo service worker, tudo continua
  await reopen(page, `${server.app}#/semana`);
  await expect(button(page, moved)).toBeVisible();
  await expect(block(page, 'Projeto')).toHaveCount(2);
  await expect(page.getByText(/^Semana aceita\./)).toBeVisible();

  expect(await cached(page)).toEqual(before);
  expect(problems).toEqual([]);
  expect(outside).toEqual([]);
});

test('sem rede: tipos, dia, editar, remover, tarefas, outra janela e "Meu uso"', async ({ app, server }) => {
  const { page, before, problems, outside } = await openOffline(app, server, NOW);

  // RF-12: criar um tipo e usá-lo
  await page.goto(`${server.app}#/tipos`);
  await link(page, 'Novo tipo').press('Enter');
  await page.getByRole('textbox', { name: 'Nome' }).fill('Idiomas');
  await button(page, 'Salvar').press('Enter');
  await expect(status(page, 'Tipo salvo.')).toBeVisible();

  // RF-14: visão do dia, "Adicionar aqui" numa lacuna
  await page.goto(`${server.app}#/dia`);
  await expect(page.getByRole('heading', { level: 2 })).toHaveText('Terça, 22 dezembro');
  await expect(page.locator('.day-now, .day-now-row')).toHaveText('agora 10:00');
  await button(page, /^Livre, 06:00 a 22:00 .*Adicionar aqui$/).press('Enter');
  await expect(page.getByLabel('Início')).toHaveValue('06:00');
  await page.getByRole('textbox', { name: 'Nome' }).fill('Inglês');
  await page.getByLabel('Tipo').selectOption({ label: 'Idiomas' });
  await button(page, 'Salvar').press('Enter');
  await expect(block(page, 'Inglês')).toHaveCount(0);
  await expect(button(page, /^Inglês 06:00 a 07:00 · fixo/)).toBeVisible();

  // RF-16: editar o fixo e remover só a ocorrência desta semana
  await page.goto(`${server.app}#/semana`);
  await act(page, 'Inglês', 'Editar');
  await page.getByLabel('Fim').fill('08:00');
  await button(page, 'Salvar').press('Enter');
  await expect(button(page, 'Inglês, Ter 22, 06:00 a 08:00, fixo')).toBeVisible();
  await act(page, 'Inglês', 'Remover');
  await question(page).getByRole('button', { name: 'Remover', exact: true }).press('Enter');
  await expect(status(page, 'Removido só neste dia.')).toBeVisible();
  await expect(block(page, 'Inglês')).toHaveCount(0);
  await button(page, 'Próxima semana').press('Enter');
  await expect(button(page, 'Inglês, Ter 29, 06:00 a 08:00, fixo')).toBeVisible();

  // RF-15: criar, reordenar, concluir, remover com desfazer (RF-17)
  await page.goto(`${server.app}#/tarefas`);
  const main = page.getByRole('main');
  const names = main.locator('.task-list').first().locator('.task-name');
  for (const title of ['Pagar boleto', 'Comprar caderno']) {
    await page.getByRole('textbox', { name: 'Nova tarefa' }).fill(title);
    await page.getByRole('textbox', { name: 'Nova tarefa' }).press('Enter');
    await expect(names.filter({ hasText: title })).toBeVisible();
  }
  await button(page, 'Subir Comprar caderno').press('Enter');
  await expect(names).toHaveText(['Comprar caderno', 'Pagar boleto']);
  await page.getByRole('checkbox', { name: 'Pagar boleto' }).press('Space');
  await expect(main.locator('.task.done')).toHaveCount(1);
  await button(page, 'Remover Comprar caderno').press('Enter');
  await expect(names).toHaveText(['Pagar boleto']);
  await button(page, 'Desfazer').press('Enter');
  await expect(names).toHaveText(['Comprar caderno', 'Pagar boleto']);

  // vira o dia: a aberta vira pendente e volta para hoje; a concluída não
  await page.clock.setFixedTime('2026-12-23T08:00:00');
  await reopen(page, `${server.app}#/tarefas`);
  await expect(main.getByRole('heading', { name: 'Pendentes (1)' })).toBeVisible();
  await button(page, 'Mover para hoje: Comprar caderno').press('Enter');
  await expect(names).toHaveText(['Comprar caderno']);

  // RF-18: outra janela só lê enquanto a primeira está aberta; fechada a primeira, vê tudo e grava
  const second = await app.newPage();
  await second.goto(`${server.app}#/tarefas`);
  await expect(second.getByText('Aberto em outra aba: esta fica só para leitura.')).toBeVisible();
  await expect(second.getByRole('main').locator('.task-name', { hasText: 'Comprar caderno' })).toBeVisible();
  await page.close();
  await reopen(second, `${server.app}#/tipos`);
  await expect(second.getByText('Aberto em outra aba')).toHaveCount(0);
  await expect(second.getByRole('link').filter({ has: second.getByText('Idiomas', { exact: true }) })).toBeVisible();

  // RF-18, RF-23 (só a parte entregue, tela 18): "Meu uso" abre sem rede
  await second.goto(`${server.app}#/uso`);
  await expect(heading(second)).toHaveText('Meu uso');
  await expect(second.getByText(/^(Proteção concedida|Proteção negada)$/)).toBeVisible();

  expect(await cached(second)).toEqual(before);
  expect(problems).toEqual([]);
  expect(outside).toEqual([]);
});
