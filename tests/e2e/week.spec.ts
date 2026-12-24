// T-037: tela 07 (visão da semana) a 360 px, com a rede cortada depois de carregar (RF-13, RN-33, RN-08, RN-65, RN-66).
// Hoje é terça, 22/12/2026. Os fixos entram pela própria interface; sessões e semanas gravadas, direto no IndexedDB
// (montar a semana é da T-039). Dados fictícios.
import { test, expect, type Page } from '@playwright/test';
import { expectAccessible } from './axe';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const link = (page: Page, name: string) => page.getByRole('link', { name, exact: true });
const nav = (page: Page, name: string) => page.getByRole('navigation').getByRole('link', { name, exact: true });
const range = (page: Page) => page.getByRole('heading', { level: 2 }).first();
const columns = (page: Page) => page.locator('.week-column');
const block = (page: Page, name: string) => button(page, name);
const noHorizontalScroll = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);

/** Medidas pedidas por RF-13: sem rolagem, coluna >= 44 px, texto >= 12 px, alvos sem se cobrir. */
async function checkGrid(page: Page, file: string) {
  expect(await noHorizontalScroll(page)).toBe(true);
  await expect(columns(page)).toHaveCount(7);
  for (const column of await columns(page).all()) expect((await column.boundingBox())!.width).toBeGreaterThanOrEqual(44);
  const sizes = await page.locator('.week-main *').evaluateAll((all) =>
    all
      .filter((el) => [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim() !== ''))
      .map((el) => parseFloat(getComputedStyle(el).fontSize)),
  );
  expect(Math.min(...sizes)).toBeGreaterThanOrEqual(12);
  // Todas as caixas são medidas de uma vez: medindo uma a uma, uma rolagem entre as chamadas
  // criava sobreposição que não existe na tela.
  const slots = await columns(page).evaluateAll((all) =>
    all.map((column) =>
      [...column.querySelectorAll('.slot')].map((slot) => {
        const { y, width, height } = slot.getBoundingClientRect();
        return { y, width, height };
      }),
    ),
  );
  for (const column of slots) {
    let bottom = -Infinity;
    for (const box of column) {
      expect(box.width).toBeGreaterThanOrEqual(44);
      expect(box.height).toBeGreaterThanOrEqual(24);
      expect(box.y).toBeGreaterThanOrEqual(bottom - 0.5);
      bottom = box.y + box.height;
    }
  }
  await expectAccessible(page);
  await page.screenshot({ path: `test-results/shots/${file}.png`, fullPage: true });
}

/** A 320 px a coluna fica abaixo de 44 px (RF-13 pede 44 só a 360): conferem-se rolagem e axe. */
async function checkGrid320(page: Page, width: number, file: string) {
  if (width === 360) return checkGrid(page, file);
  expect(await noHorizontalScroll(page)).toBe(true);
  await expectAccessible(page);
  await page.screenshot({ path: `test-results/shots/${file}.png`, fullPage: true });
}

async function addFixed(page: Page) {
  await page.evaluate(() => void (location.hash = '#/texto'));
  await page
    .getByRole('textbox', { name: 'Sua rotina com as suas palavras' })
    .fill('trabalho de segunda a sexta, 9h às 18h; faculdade terça e quinta das 19h às 22h30; plantão domingo das 22h às 6h');
  await button(page, 'Entender').click();
  await button(page, 'Confirmar 3 itens').click();
  await expect(page.getByRole('navigation')).toBeVisible();
  await nav(page, 'Semana').click();
}

interface Seed {
  readonly activities: readonly Record<string, unknown>[];
  readonly weeks: readonly Record<string, unknown>[];
}

const seed = (page: Page, data: Seed) =>
  page.evaluate(
    (input) =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open('rf-rotinafacil');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const tx = db.transaction(['types', 'activities', 'weeks', 'kv'], 'readwrite');
          // o banco recusa IDs à frente do contador (COUNTER_BEHIND)
          const meta = tx.objectStore('kv').get('meta');
          meta.onsuccess = () => {
            const counters = (meta.result as { counters: Record<string, number> }).counters;
            tx.objectStore('kv').put({ counters: { ...counters, activity: 100, session: 100, fixed: 100 } }, 'meta');
          };
          const types = tx.objectStore('types').getAll();
          types.onsuccess = () => {
            const training = (types.result as { id: number; name: string }[]).find((x) => x.name === 'Treino')!.id;
            for (const a of input.activities) tx.objectStore('activities').put({ ...a, typeId: training });
            for (const w of input.weeks) {
              const copy = (w.fixedCopy as Record<string, unknown>[]).map((f) => ({ ...f, typeId: training }));
              tx.objectStore('weeks').put({ ...w, fixedCopy: copy });
            }
          };
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onabort = () => reject(tx.error);
        };
      }),
    data,
  );

const stamps = { createdAt: 1_765_000_000, updatedAt: 1_765_000_000 };
const activity = (id: number, title: string) => ({
  id, title, sessions: 3, sessionMinutes: 60, priority: 'media', window: null, windowStrict: false, ...stamps,
});
const session = (id: number, activityId: number, day: number, start: number, minutes: number) => ({
  id, activityId, day, start, minutes, locked: false, manual: false, needsReadjust: false, reason: 'sem_janela',
});
const week = (weekStart: string, weekStartDay: number, sessions: unknown[], fixedCopy: unknown[] = []) => ({
  weekStart, weekStartDay, seed: 0, accepted: null, adjustments: 0, adjustmentsAtAcceptance: null,
  fixedCopy, suppressed: [], sessions, ...stamps,
});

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
});

test.afterEach(() => {
  expect(requests, 'nenhuma requisição depois de carregar').toEqual([]);
  expect(problems).toEqual([]);
});

test('semana vazia: estado honesto, hoje destacado, atalho para Adicionar e sem "Montar semana"', async ({ page }) => {
  await expect(range(page)).toHaveText('21–27 dezembro');
  await expect(page.getByText('Sua semana está livre')).toBeVisible();
  await expect(page.locator('[aria-current="date"]')).toHaveAccessibleName('Ter 22, hoje');
  await expect(page.locator('.slot')).toHaveCount(0);
  await expect(page.getByRole('button', { name: /montar/i })).toHaveCount(0);
  await checkGrid(page, 't037-07-vazia');
  await link(page, 'Adicionar compromissos').click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Adicionar');
  await expect(page.getByRole('radio', { name: 'Compromisso fixo' })).toBeChecked();
});

test('fixos, par noturno e detalhes ao toque', async ({ page }) => {
  await addFixed(page);
  await expect(block(page, 'trabalho, Seg 21, 09:00 a 18:00, fixo')).toBeVisible();
  await expect(block(page, 'faculdade, Ter 22, 19:00 a 22:30, fixo')).toBeVisible();
  await expect(page.locator('.slot')).toHaveCount(9);
  await expect(columns(page).nth(6).getByRole('button', { name: 'plantão, Dom 27, 22:00 a 24:00, fixo' })).toBeVisible();
  await expect(columns(page).nth(0).getByRole('button', { name: 'plantão, Seg 21, 00:00 a 06:00, fixo' })).toBeVisible();
  const solid = columns(page).nth(1).locator('.blk').first();
  await expect(solid).toHaveCSS('border-style', 'solid');
  await expect(solid.locator('.icon')).toHaveCount(1);
  await expect(solid).toContainText('trabalho');
  await checkGrid(page, 't037-07-fixos');

  await block(page, 'plantão, Dom 27, 22:00 a 24:00, fixo').click();
  const dialog = page.getByRole('dialog', { name: 'Detalhes' });
  await expect(dialog).toContainText('Dom 27, 22:00 a 24:00');
  await expect(dialog).toContainText('Compromisso fixo');
  await expect(dialog).toContainText('Vira a noite: continua até 06:00 do dia seguinte.');
  await expectAccessible(page);
  await page.screenshot({ path: 'test-results/shots/t037-07-detalhes.png' });
  await dialog.getByRole('button', { name: 'Fechar' }).click();
  await expect(page.locator('dialog')).toHaveCount(0);
  await block(page, 'plantão, Seg 21, 00:00 a 06:00, fixo').click();
  await expect(dialog).toContainText('Vira a noite: começou às 22:00 do dia anterior.');
});

test('teclado: setas, bloco por Enter, foco na ação segura, Esc devolve o foco', async ({ page }) => {
  await addFixed(page);
  await button(page, 'Semana anterior').focus();
  await page.keyboard.press('Tab');
  await expect(button(page, 'Próxima semana')).toBeFocused();
  // filtro: "Todos" e o tipo presente (RF-12)
  await page.keyboard.press('Tab');
  await expect(button(page, 'Todos')).toBeFocused();
  const chips = await page.getByRole('group', { name: 'Filtrar por tipo' }).getByRole('button').count();
  for (let n = 0; n < chips; n += 1) await page.keyboard.press('Tab');
  const first = block(page, 'plantão, Seg 21, 00:00 a 06:00, fixo');
  await expect(first).toBeFocused();
  await expect(first).toHaveCSS('outline-style', 'solid');
  await page.keyboard.press('Enter');
  await expect(button(page, 'Fechar')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.locator('dialog')).toHaveCount(0); // desmontado, não só fechado
  await expect(first).toBeFocused();
  // o mesmo bloco abre de novo
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');

  await button(page, 'Próxima semana').focus();
  await page.keyboard.press('Enter');
  await expect(range(page)).toHaveText('28 dezembro 2026 – 3 janeiro 2027');
  await expect(button(page, 'Próxima semana')).toBeFocused();
  await expect(page.locator('[aria-current="date"]')).toHaveCount(0);
});

test('sessões de semana gravada (tracejadas), curtas agrupadas, e a semana gravada mantém o início dela', async ({ page }) => {
  await addFixed(page);
  await seed(page, {
    activities: [activity(1, 'alongar'), activity(2, 'inglês')],
    weeks: [
      week('2026-12-21', 0, [session(1, 2, 5, 540, 60), session(2, 1, 5, 720, 15), session(3, 2, 5, 735, 15)]),
      // passada, gravada começando no domingo, com a cópia dos fixos da época (RN-65, D-66)
      week('2026-12-06', 6, [session(4, 1, 0, 480, 30)], [
        { id: 90, title: 'curso antigo', days: [2], start: 600, end: 720, pairId: null },
      ]),
    ],
  });
  await nav(page, 'Dia').click();
  await nav(page, 'Semana').click();

  const hour = block(page, 'inglês, Sáb 26, 09:00 a 10:00, sessão');
  await expect(hour.locator('.blk')).toHaveCSS('border-style', 'dashed');
  const group = page.getByRole('button', { name: /^2 itens: alongar, Sáb 26, 12:00 a 12:15, sessão; inglês/ });
  await expect(group).toBeVisible();
  await expect(group.locator('.blk .icon')).toHaveCount(2);
  await expect(page.locator('.legend')).toContainText('Sessão');
  await checkGrid(page, 't037-07-sessoes');
  await group.click();
  await expect(page.getByRole('dialog').getByRole('listitem')).toHaveCount(2);
  await button(page, 'Fechar').click();

  await button(page, 'Semana anterior').click();
  await expect(range(page)).toHaveText('14–20 dezembro');
  // não gravada: começa na segunda (configuração atual); a gravada no domingo vem no passo seguinte (D-66)
  await button(page, 'Semana anterior').click();
  await expect(range(page)).toHaveText('7–13 dezembro');
  await button(page, 'Semana anterior').click();
  await expect(range(page)).toHaveText('6–12 dezembro');
  await expect(page.locator('[role="heading"][aria-level="3"]').first()).toHaveAccessibleName('Dom 6');
  await expect(columns(page).nth(3).getByRole('button', { name: 'curso antigo, Qua 9, 10:00 a 12:00, fixo' })).toBeVisible();
  await expect(columns(page).nth(1).getByRole('button', { name: 'alongar, Seg 7, 08:00 a 08:30, sessão' })).toBeVisible();
  await expect(page.locator('.slot')).toHaveCount(2);
  await checkGrid(page, 't037-07-passada');

  await button(page, 'Próxima semana').click();
  await expect(range(page)).toHaveText('7–13 dezembro');
  await button(page, 'Próxima semana').click();
  await expect(range(page)).toHaveText('14–20 dezembro');
  await button(page, 'Próxima semana').click();
  await expect(range(page)).toHaveText('21–27 dezembro');
});

test('grupo com nomes visíveis e fixo menor sobreposto: nome acessível contém o texto e nada some', async ({ page }) => {
  await page.evaluate(() => void (location.hash = '#/texto'));
  await page
    .getByRole('textbox', { name: 'Sua rotina com as suas palavras' })
    .fill('escondido domingo das 13h às 14h; cobre domingo das 13h às 18h');
  await button(page, 'Entender').click();
  await button(page, 'Confirmar 2 itens').click();
  await expect(page.getByRole('navigation')).toBeVisible();
  await nav(page, 'Semana').click();
  // T-082: o aviso acompanha só uma troca de tela; a grade é conferida sem ele na barra de baixo
  await nav(page, 'Dia').click();
  await nav(page, 'Semana').click();
  await expect(button(page, 'Desfazer')).toHaveCount(0);

  const group = page.getByRole('button', { name: /^escondido cobre\. 2 itens: escondido, Dom 27/ });
  await expect(group.locator('.blk-title')).toHaveText(['escondido', 'cobre']);
  // no centro do bloco menor aparece ele; à esquerda continua aparecendo o de baixo
  const small = group.locator('.blk').first();
  const covered = await small.evaluate((el) => {
    const box = el.getBoundingClientRect();
    const at = (x: number) => document.elementFromPoint(x, box.top + box.height / 2)?.closest('.blk');
    const under = el.parentElement!.querySelectorAll('.blk')[1];
    return { center: at(box.left + box.width / 2) === el, edge: at(box.left - 3) === under };
  });
  expect(covered).toEqual({ center: true, edge: true });
  await checkGrid(page, 't037-07-conflito');
  await group.click();
  await expect(page.getByRole('dialog').getByRole('listitem')).toHaveCount(2);
  await expectAccessible(page);
});

test('15 min agrupado antes de um bloco maior leva ícone', async ({ page }) => {
  await addFixed(page);
  await seed(page, {
    activities: [activity(1, 'alongar'), activity(2, 'inglês')],
    weeks: [week('2026-12-21', 0, [session(1, 1, 5, 720, 15), session(2, 2, 5, 735, 60)])],
  });
  await nav(page, 'Dia').click();
  await nav(page, 'Semana').click();

  const group = page.getByRole('button', { name: /^inglês\. 2 itens: alongar/ });
  await expect(group.locator('.blk .icon')).toHaveCount(2);
  await checkGrid(page, 't037-07-curto-antes');
});

// T-038: marcas além da cor (RF-13, RN-33, D-34), horas livres e filtro por tipo (RF-12, RN-43).
for (const width of [360, 320]) {
  test(`marcas, horas livres e filtro por tipo a ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 640 });
    await addFixed(page);
    await seed(page, {
      activities: [activity(1, 'alongar'), activity(2, 'inglês')],
      weeks: [
        week('2026-12-21', 0, [
          { ...session(1, 2, 5, 540, 60), locked: true },
          { ...session(2, 1, 5, 720, 60), reason: 'fora_da_janela' },
          // conflito com o trabalho, na segunda
          { ...session(3, 1, 0, 600, 60), needsReadjust: true },
          // cinco curtas no mesmo horário: sem lugar para as marcas dentro dos blocos
          ...[0, 1, 2, 3, 4].map((n) => ({ ...session(10 + n, 2, 6, 840, 15), locked: true })),
        ]),
      ],
    });
    await nav(page, 'Dia').click();
    await nav(page, 'Semana').click();

    const locked = block(page, 'inglês, Sáb 26, 09:00 a 10:00, sessão, travada');
    await expect(locked.locator('[data-mark="lock"]')).toHaveCount(1);
    await expect(locked.locator('.blk')).toHaveCSS('border-style', 'solid');
    const outside = block(page, 'alongar, Sáb 26, 12:00 a 13:00, sessão, fora da preferência');
    await expect(outside.locator('[data-mark="clock"]')).toHaveCount(1);
    const clash = page.getByRole('button', { name: /alongar, Seg 21, 10:00 a 11:00, sessão, conflito, precisa reajustar/ });
    await expect(clash.locator('[data-mark="triangle-exclamation"]').first()).toBeVisible();
    await expect(columns(page).nth(6).locator('.slot-marks [data-mark="lock"]')).toBeVisible();
    for (const entry of ['Fixo', 'Sessão', 'Travada', 'Conflito', 'Fora da preferência']) {
      await expect(page.locator('.legend li', { hasText: entry })).toBeVisible();
    }
    // dia ativo 06–22: sábado tem 2 h ocupadas nas sessões; domingo tem o plantão (22–06) fora do dia ativo
    const free = page.locator('.week-free');
    await expect(free).toHaveCount(7);
    await expect(free.nth(5)).toContainText('14h');
    await expect(free.nth(5)).toContainText('Sáb 26: 14h livres');
    const freeBefore = await free.allTextContents();
    const slots = await page.locator('.slot').count();
    await checkGrid320(page, width, `t038-07-marcas-${width}`);

    await clash.click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toContainText('Conflito: há outro item no mesmo horário.');
    await expect(dialog).toContainText('Precisa reajustar');
    await expectAccessible(page);
    await button(page, 'Fechar').click();

    const filters = page.getByRole('group', { name: 'Filtrar por tipo' });
    await expect(filters.getByRole('button', { name: 'Todos' })).toHaveAttribute('aria-pressed', 'true');
    await filters.getByRole('button', { name: 'Treino' }).click();
    await expect(filters.getByRole('button', { name: 'Treino' })).toHaveAttribute('aria-pressed', 'true');
    await expect(filters.getByRole('button', { name: 'Treino' }).locator('.icon')).toHaveCount(2);
    await expect(page.getByText('Mostrando só Treino. As horas livres contam todos os tipos.')).toBeVisible();
    await expect(page.getByRole('button', { name: /trabalho, Seg 21/ })).toHaveCount(0);
    await expect(locked).toBeVisible();
    // o conflito com o fixo escondido continua marcado, e as horas livres não mudam (RN-43)
    await expect(clash).toBeVisible();
    expect(await free.allTextContents()).toEqual(freeBefore);
    await checkGrid320(page, width, `t038-07-filtro-${width}`);

    // semana sem nada do tipo: o filtro continua à mão para desligar
    await button(page, 'Próxima semana').click();
    await expect(page.getByText('Nada de Treino nesta semana.', { exact: false })).toBeVisible();
    await button(page, 'Semana anterior').click();
    await filters.getByRole('button', { name: 'Todos' }).click();
    await expect(page.locator('.slot')).toHaveCount(slots);
  });
}
