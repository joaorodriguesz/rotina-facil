// T-082: E-11 com o desfazer, a 360 px (RF-16, RF-17, RN-28, RN-60..65, RN-64, SEC-31): cada remoção volta, o ajuste é
// descontado, o aviso dura 10 s, o resto fica no histórico de "Mais" e nada dele é gravado. Dados fictícios.
import { test, expect, type Page } from '@playwright/test';
import { expectAccessible } from './axe';

// terça da semana que vai virar passada, e a terça "de hoje"
const BEFORE = '2026-12-15T08:00:00';
const TODAY = '2026-12-22T10:00:00';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const link = (page: Page, name: string) => page.getByRole('link', { name, exact: true });
const heading = (page: Page) => page.getByRole('heading', { level: 1 });
const dialog = (page: Page) => page.getByRole('dialog');
const question = (page: Page) => page.getByRole('alertdialog');
const work = (page: Page, day: string) => page.getByRole('button', { name: new RegExp(`^Trabalho, ${day} \\d+, .*fixo`) });
const gym = (page: Page) => page.getByRole('button', { name: /^Academia, .*sessão/ });
const status = (page: Page, text: string) => page.getByRole('status').filter({ hasText: text });
const goTo = (page: Page, route: string) => page.evaluate((r) => void (location.hash = `#/${r}`), route);
const check = async (page: Page, file: string) => {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  await expectAccessible(page);
  await page.screenshot({ path: `test-results/shots/${file}.png` });
};

interface Stored {
  fixed: { id: number; title: string; end: number }[];
  activities: { id: number; title: string; archived?: boolean }[];
  weeks: { weekStart: string; adjustments: number; suppressed: { fixedId: number; day: number }[]; sessions: { day: number; needsReadjust: boolean }[] }[];
}

const stored = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<Stored>((resolve, reject) => {
        const open = indexedDB.open('rf-rotinafacil');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const tx = open.result.transaction(['fixed', 'activities', 'weeks']);
          const [fixed, activities, weeks] = ['fixed', 'activities', 'weeks'].map((s) => tx.objectStore(s).getAll());
          tx.oncomplete = () => {
            open.result.close();
            resolve({ fixed: fixed!.result, activities: activities!.result, weeks: weeks!.result });
          };
        };
      }),
  );
const weekOf = async (page: Page, weekStart: string) => (await stored(page)).weeks.find((w) => w.weekStart === weekStart);

/** Abre os detalhes do bloco e escolhe a ação. */
async function act(page: Page, block: ReturnType<typeof gym>, action: 'Editar' | 'Remover', title = '') {
  await block.first().click();
  // a folha abre sob o dedo: passa a guarda de toque duplo (tap-guard.ts)
  await page.waitForTimeout(600);
  await dialog(page).getByRole('button', { name: new RegExp(`^${action}: ${title}`) }).first().click();
}

async function createItems(page: Page) {
  await goTo(page, 'novo');
  await page.getByRole('textbox', { name: 'Nome' }).fill('Trabalho');
  for (const day of ['Seg', 'Ter', 'Qua', 'Qui', 'Sex']) await page.getByRole('group', { name: 'Dias' }).getByText(day, { exact: true }).click();
  await page.getByLabel('Início').fill('09:00');
  await page.getByLabel('Fim').fill('18:00');
  await button(page, 'Salvar').click();
  await expect(heading(page)).toHaveText('Meus itens');
  await link(page, 'Novo item').click();
  await page.getByText('Atividade a encaixar', { exact: true }).click();
  await page.getByRole('textbox', { name: 'Nome' }).fill('Academia');
  await page.getByLabel('Duração de cada vez').selectOption('60');
  await page.getByLabel('Vezes por semana').selectOption('3');
  await page.getByLabel('Período').selectOption('noite');
  await button(page, 'Salvar').click();
  await expect(heading(page)).toHaveText('Meus itens');
}

async function buildWeek(page: Page) {
  await goTo(page, 'semana');
  // passa a guarda de toque duplo (tap-guard.ts): o botão fica no mesmo ponto do toque anterior
  await page.waitForTimeout(600);
  await button(page, 'Montar semana').click();
  await expect(gym(page)).toHaveCount(3);
}

let problems: string[];

test.beforeEach(async ({ page }) => {
  problems = [];
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (e) => console.error(`CSP ${e.violatedDirective}`));
  });
  page.on('console', (m) => m.type() === 'error' && !m.location().url.endsWith('/favicon.ico') && problems.push(m.text()));
  page.on('pageerror', (e) => problems.push(e.message));
  await page.clock.install({ time: BEFORE });
  await page.goto('/#/itens');
  await page.waitForLoadState('networkidle');
});

test.afterEach(() => expect(problems).toEqual([]));

test('E-11: remover e editar, desfazer pelo aviso e pelo histórico; o ajuste é descontado e a semana passada não muda', async ({ page }) => {
  await createItems(page);
  await buildWeek(page);
  const past = await weekOf(page, '2026-12-14');
  await page.clock.setSystemTime(TODAY);
  await goTo(page, 'itens');
  await buildWeek(page);
  const built = (await weekOf(page, '2026-12-21'))!;
  const undo = button(page, 'Desfazer');

  // só esta ocorrência de um fixo
  await act(page, work(page, 'Qua'), 'Remover');
  await question(page).getByRole('button', { name: 'Remover', exact: true }).click();
  await expect(work(page, 'Qua')).toHaveCount(0);
  // o aviso não cobre a barra nem o botão da semana, e não tira o foco da confirmação
  await expect(status(page, 'Removido só neste dia.')).toBeFocused();
  const notice = (await undo.boundingBox())!;
  expect(notice.y + notice.height).toBeLessThanOrEqual((await page.getByRole('navigation').boundingBox())!.y);
  await check(page, 't082-aviso');
  await undo.click();
  await expect(status(page, 'Desfeito.')).toBeVisible();
  await expect(work(page, 'Qua')).toHaveCount(1);

  // uma sessão: conta como ajuste, e desfazer desconta
  await act(page, gym(page), 'Remover');
  await question(page).getByRole('button', { name: 'Remover', exact: true }).click();
  await expect(gym(page)).toHaveCount(2);
  expect((await weekOf(page, '2026-12-21'))!.adjustments).toBe(built.adjustments + 1);
  await undo.click();
  await expect(gym(page)).toHaveCount(3);
  expect((await weekOf(page, '2026-12-21'))!.adjustments).toBe(built.adjustments);

  // todas as ocorrências de uma atividade: depois de 10 s o aviso sai e o passo fica no histórico
  await act(page, gym(page), 'Remover');
  await question(page).getByText('Todas', { exact: true }).click();
  await question(page).getByRole('button', { name: 'Remover', exact: true }).click();
  await expect(gym(page)).toHaveCount(0);
  await expect(undo).toBeVisible();
  await page.clock.fastForward(11_000);
  await expect(undo).toHaveCount(0);
  await goTo(page, 'mais');
  await expect(page.getByText(/passos para desfazer\. Último: Remoção do item salva\./)).toBeVisible();
  await check(page, 't082-mais');
  await button(page, 'Desfazer a última ação').click();
  await expect(page.getByText('Desfeito.')).toBeVisible();
  await goTo(page, 'semana');
  await expect(gym(page)).toHaveCount(3);
  expect((await stored(page)).activities).toHaveLength(1);
  expect((await weekOf(page, '2026-12-14'))).toEqual(past);

  // nada do histórico é gravado: ao reabrir, não há o que desfazer
  await page.reload();
  await goTo(page, 'mais');
  await expect(page.getByText(/Nada para desfazer nesta visita/)).toBeVisible();
  expect((await stored(page)).weeks.find((w) => w.weekStart === '2026-12-14')).toEqual(past);
});

test('tipos: desfazer atualiza a lista na hora e tira o "Tipo salvo"',async ({ page }) => {
  await goTo(page, 'tipos');
  await page.waitForTimeout(600);
  await link(page, 'Novo tipo').click();
  await page.getByRole('textbox', { name: 'Nome' }).fill('Idiomas');
  await button(page, 'Salvar').click();
  const row = page.getByRole('listitem').filter({ hasText: 'Idiomas' });
  await expect(row).toHaveCount(1);
  await page.waitForTimeout(600);
  await button(page, 'Desfazer').click();
  await expect(page.getByText('Desfeito.')).toBeVisible();
  await expect(row).toHaveCount(0);
  await expect(page.getByText('Tipo salvo.')).toHaveCount(0);
});

test('Início: desfazer a tarefa concluída em Tarefas atualiza a tela', async ({ page }) => {
  await goTo(page, 'tarefas');
  await page.getByRole('textbox', { name: 'Nova tarefa' }).fill('Ligar');
  await button(page, 'Adicionar tarefa').click();
  // a caixa só muda depois de gravar
  await page.getByRole('checkbox', { name: /Ligar/ }).click();
  await expect(page.getByRole('checkbox', { name: /Ligar/ })).toBeChecked();
  await goTo(page, 'inicio');
  const done = page.locator('.home-task.done');
  await expect(done).toHaveCount(1);
  await page.waitForTimeout(600);
  await button(page, 'Desfazer').click();
  await expect(done).toHaveCount(0);
  await expect(page.locator('.home-task')).toHaveCount(1);
});

test('editar um item e desfazer devolve o nome e a lista se atualiza', async ({ page }) => {
  await createItems(page);
  await page.waitForTimeout(600);
  await button(page, 'Editar Trabalho').click();
  await page.getByRole('textbox', { name: 'Nome' }).fill('Escritório');
  await button(page, 'Salvar').click();
  await expect(page.getByRole('heading', { name: 'Escritório' })).toBeVisible();
  await page.waitForTimeout(600);
  await button(page, 'Desfazer').click();
  await expect(page.getByRole('heading', { name: 'Trabalho' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Escritório' })).toHaveCount(0);
  expect((await stored(page)).fixed.map((f) => f.title)).toEqual(['Trabalho']);
});

for (const [name, viewport, font] of [
  ['tela deitada', { width: 640, height: 360 }, '100%'],
  ['texto grande', { width: 360, height: 640 }, '200%'],
] as const) {
  test(`o aviso geral não cobre o fim do conteúdo: ${name}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await createItems(page);
    await page.evaluate((size) => void (document.documentElement.style.fontSize = size), font);
    await expect(button(page, 'Desfazer')).toBeVisible();
    // a fonte maior ainda muda o leiaute depois da primeira rolagem: rola de novo até assentar
    await expect(async () => {
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      const bottom = await page.locator('main').evaluate((el) => el.getBoundingClientRect().bottom);
      const notice = (await page.locator('.app-notice').boundingBox())!;
      expect(bottom).toBeLessThanOrEqual(notice.y + 1);
    }).toPass({ timeout: 5000 });
  });
}
