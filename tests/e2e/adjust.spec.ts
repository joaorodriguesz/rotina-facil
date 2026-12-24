// T-041: E-03 (parte do ajuste) a 360 px, com a rede cortada: mover, mudar a duração, remover, adicionar e desfazer
// (RF-10, RF-17, RN-05..06, RN-25, RN-28). Hoje é terça, 22/12/2026, 10:00. Dados fictícios.
import { test, expect, type Page } from '@playwright/test';
import { expectAccessible } from './axe';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const nav = (page: Page, name: string) => page.getByRole('navigation').getByRole('link', { name, exact: true });
const dialog = (page: Page) => page.getByRole('dialog');
const gym = (page: Page) => page.getByRole('button', { name: /^academia, .*sessão/ });
const status = (page: Page, text: string) => page.getByRole('status').filter({ hasText: text });
const shot = async (page: Page, file: string) => {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  await expectAccessible(page);
  await page.screenshot({ path: `test-results/shots/${file}.png` });
};

interface StoredWeek {
  adjustments: number;
  sessions: { id: number; activityId: number; day: number; start: number; minutes: number; locked: boolean }[];
}

/** Lê a semana gravada; com `bump`, muda a contagem como se outra aba tivesse gravado. */
const week = (page: Page, bump = false) =>
  page.evaluate(
    (change) =>
      new Promise<StoredWeek>((resolve, reject) => {
        const open = indexedDB.open('rf-rotinafacil');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const store = db.transaction('weeks', 'readwrite').objectStore('weeks');
          const all = store.getAll();
          all.onsuccess = () => {
            const record = (all.result as StoredWeek[])[0]!;
            if (change) store.put({ ...record, adjustments: record.adjustments + 1 });
          };
          store.transaction.oncomplete = () => {
            db.close();
            resolve((all.result as StoredWeek[])[0]!);
          };
        };
      }),
    bump,
  );

let requests: string[];
let problems: string[];

test.beforeEach(async ({ page, context }) => {
  requests = [];
  problems = [];
  await page.clock.setFixedTime('2026-12-22T10:00:00');
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (e) => console.error(`CSP ${e.violatedDirective}`));
  });
  page.on('console', (m) => m.type() === 'error' && !m.location().url.endsWith('/favicon.ico') && problems.push(m.text()));
  page.on('pageerror', (e) => problems.push(e.message));
  await page.goto('/#/semana');
  await page.waitForLoadState('networkidle');
  await context.setOffline(true);
  page.on('request', (r) => requests.push(r.url()));

  await page.evaluate(() => void (location.hash = '#/texto'));
  await page
    .getByRole('textbox', { name: 'Sua rotina com as suas palavras' })
    .fill('trabalho de segunda a sexta, 9h às 18h; academia 1h, 1 vez por semana, só à noite');
  await button(page, 'Entender').click();
  await button(page, 'Confirmar 2 itens').click();
  await nav(page, 'Semana').click();
  await button(page, 'Montar semana').click();
  await expect(gym(page)).toHaveCount(1);
});

test.afterEach(() => {
  expect(requests, 'nenhuma requisição depois de carregar').toEqual([]);
  expect(problems).toEqual([]);
});

/** Abre os detalhes do bloco e escolhe a ação da primeira sessão. */
async function act(page: Page, block: RegExp, action: 'Mover' | 'Duração' | 'Remover' | 'Adicionar outra') {
  await page.getByRole('button', { name: block }).click();
  await dialog(page).getByRole('button', { name: new RegExp(`^${action}: `) }).first().click();
}

async function moveTo(page: Page, day: string, time: string) {
  await dialog(page).getByRole('button', { name: day, exact: true }).click();
  await dialog(page).getByRole('combobox', { name: 'Início' }).selectOption({ label: time });
}

test('E-03: mover, mudar duração, adicionar e remover, com confirmações, erro por campo e desfazer', async ({ page }) => {
  const original = await week(page);

  // mover: sobre fixo é bloqueado, com o erro ligado ao campo
  await act(page, /^academia, /, 'Mover');
  await expect(dialog(page).getByRole('heading', { name: 'Mover sessão' })).toBeVisible();
  await moveTo(page, 'Qua 23', '10:00');
  const start = dialog(page).getByRole('combobox', { name: 'Início' });
  await expect(start).toHaveAttribute('aria-invalid', 'true');
  await expect(start).toHaveAccessibleDescription('Esse horário bate em um compromisso fixo. Escolha outro.');
  await expect(button(page, 'Salvar')).toHaveAttribute('aria-disabled', 'true');
  await shot(page, 't041-10-bloqueado');
  await moveTo(page, 'Dom 27', '15:00');
  await expect(start).toHaveAttribute('aria-invalid', 'false');
  await shot(page, 't041-10-mover');
  await button(page, 'Salvar').click();

  await expect(dialog(page)).toHaveCount(0);
  await expect(status(page, 'Sessão movida.')).toBeVisible();
  await expect(button(page, 'academia, Dom 27, 15:00 a 16:00, sessão, travada')).toBeVisible();
  expect(await week(page)).toMatchObject({ adjustments: 1, sessions: [{ day: 6, start: 900, locked: true }] });
  await shot(page, 't041-07-desfazer');
  await button(page, 'Desfazer').click();
  await expect(status(page, 'Desfeito.')).toBeVisible();
  await expect(button(page, 'Desfazer')).toHaveCount(0);
  await expect(button(page, 'academia, Dom 27, 15:00 a 16:00, sessão, travada')).toHaveCount(0);
  expect((await week(page)).sessions).toEqual(original.sessions);
  expect((await week(page)).adjustments).toBe(0);

  await act(page, /^academia, /, 'Mover');
  await moveTo(page, 'Dom 27', '15:00');
  await button(page, 'Salvar').click();
  await expect(status(page, 'Sessão movida.')).toBeVisible();

  // duração: sem mudança é erro no campo; +15 salva
  await act(page, /^academia, /, 'Duração');
  await button(page, 'Salvar').click();
  await expect(dialog(page).getByRole('combobox', { name: 'Duração' })).toHaveAccessibleDescription(
    'Nada mudou. Escolha um valor diferente ou cancele.',
  );
  await button(page, '+15 minutos na duração').click();
  await shot(page, 't041-10-duracao');
  await button(page, 'Salvar').click();
  await expect(status(page, 'Duração alterada.')).toBeVisible();
  await expect(button(page, 'academia, Dom 27, 15:00 a 16:15, sessão, travada')).toBeVisible();

  // adicionar sobre outra sessão: pede confirmação; "Voltar" não grava
  await button(page, 'Adicionar sessão').click();
  await moveTo(page, 'Dom 27', '15:00');
  await button(page, 'Salvar').click();
  await expect(dialog(page).getByRole('alert')).toHaveText('Sobrepõe academia às 15:00. Confirmar?');
  await expect(button(page, 'Voltar')).toBeFocused();
  await shot(page, 't041-10-confirmar');
  await button(page, 'Voltar').click();
  expect((await week(page)).sessions).toHaveLength(1);
  await button(page, 'Salvar').click();
  await button(page, 'Confirmar').click();
  await expect(status(page, 'Sessão adicionada.')).toBeVisible();
  const group = page.getByRole('button', { name: /2 itens: academia, Dom 27, 15:00/ });
  await expect(group).toBeVisible();
  expect((await week(page)).sessions).toHaveLength(2);

  // M1 da T-038: o cadeado do bloco coberto aparece no canto do alvo, por cima de tudo
  const lock = group.locator('.slot-marks [data-mark="lock"]');
  await expect(lock).toBeVisible();
  // T-099: ao meio da tela, longe do título e dos dias fixos
  await lock.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  expect(
    await lock.evaluate((el) => {
      const box = el.getBoundingClientRect();
      return el.parentElement!.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2));
    }),
  ).toBe(true);
  await shot(page, 't041-07-sobrepostas');

  // remover pede confirmação (RF-16, RN-61): "Cancelar" tem o foco e não grava
  await act(page, /2 itens: academia, Dom 27/, 'Remover');
  const question = page.getByRole('alertdialog', { name: 'Remover sessão' });
  await expect(question).toHaveAccessibleDescription(/^Remover “academia” de Dom 27, 15:00–/);
  await expect(button(page, 'Cancelar')).toBeFocused();
  await shot(page, 't041-11-remover');
  await button(page, 'Cancelar').click();
  await expect(dialog(page)).toHaveCount(0);
  expect((await week(page)).sessions).toHaveLength(2);

  // confirmar remove, e ainda dá para desfazer
  await act(page, /2 itens: academia, Dom 27/, 'Remover');
  await question.getByRole('button', { name: 'Remover', exact: true }).click();
  await expect(status(page, 'Sessão removida.')).toBeVisible();
  expect((await week(page)).sessions).toHaveLength(1);
  await button(page, 'Desfazer').click();
  await expect(status(page, 'Desfeito.')).toBeVisible();
  expect((await week(page)).sessions).toHaveLength(2);
});

test('fora do dia ativo pede confirmação; desfazer depois de outra mudança é recusado sem gravar', async ({ page }) => {
  await act(page, /^academia, /, 'Mover');
  await moveTo(page, 'Dom 27', '21:30');
  await button(page, 'Salvar').click();
  await expect(dialog(page).getByRole('alert')).toHaveText('Fica fora do seu dia (06:00 a 22:00). Confirmar?');
  await button(page, 'Confirmar').click();
  await expect(status(page, 'Sessão movida.')).toBeVisible();

  await week(page, true);
  await button(page, 'Desfazer').click();
  await expect(status(page, 'Não dá para desfazer: houve uma mudança depois. Nada foi alterado e o histórico de desfazer foi limpo.')).toBeVisible();
  expect(await week(page)).toMatchObject({ adjustments: 2, sessions: [{ day: 6, start: 1290 }] });
});

test('só teclado: mover por Enter e desfazer com o foco no aviso', async ({ page }) => {
  await gym(page).focus();
  await page.keyboard.press('Enter');
  await dialog(page).getByRole('button', { name: /^Mover: / }).focus();
  await page.keyboard.press('Enter');
  await expect(button(page, 'Cancelar')).toBeFocused();
  await dialog(page).getByRole('button', { name: 'Dom 27', exact: true }).focus();
  await page.keyboard.press('Space');
  await button(page, '+15 minutos no início').focus();
  await page.keyboard.press('Enter');
  await button(page, 'Salvar').focus();
  await page.keyboard.press('Enter');
  await expect(button(page, 'Desfazer')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(status(page, 'Desfeito.')).toBeVisible();
  // o botão sai da tela e o foco vai para o título, não para o `body`
  await expect(page.getByRole('heading', { level: 1, name: 'Semana' })).toBeFocused();

  await expect(button(page, 'academia, Dom 27, 15:00 a 16:00, sessão, travada')).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^academia, Dom 27/ })).toHaveCount(0);

  // Esc fecha o formulário sem gravar
  await gym(page).focus();
  await page.keyboard.press('Enter');
  await dialog(page).getByRole('button', { name: /^Duração: / }).focus();
  await page.keyboard.press('Enter');
  await page.keyboard.press('Escape');
  await expect(page.locator('dialog')).toHaveCount(0);
  expect((await week(page)).adjustments).toBe(0);

  // remover: Enter no padrão ("Cancelar") não apaga; Tab leva a "Remover"
  const askRemove = async () => {
    await gym(page).focus();
    await page.keyboard.press('Enter');
    await dialog(page).getByRole('button', { name: /^Remover: / }).focus();
    await page.keyboard.press('Enter');
    await expect(button(page, 'Cancelar')).toBeFocused();
  };
  await askRemove();
  await page.keyboard.press('Enter');
  await expect(page.locator('dialog')).toHaveCount(0);
  expect((await week(page)).sessions).toHaveLength(1);
  await askRemove();
  await page.keyboard.press('Escape');
  await expect(page.locator('dialog')).toHaveCount(0);
  await askRemove();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await expect(button(page, 'Desfazer')).toBeFocused();
  expect((await week(page)).sessions).toHaveLength(0);
});
