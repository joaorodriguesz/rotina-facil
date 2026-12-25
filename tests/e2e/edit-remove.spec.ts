// T-048: E-11 sem o desfazer, a 360 px (RF-16, RN-60..66): editar e remover pelos detalhes da Semana e do Dia,
// "só esta ocorrência" x "todas", semana passada intacta, "precisa reajustar" e aba só para leitura. Dados fictícios.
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
  weeks: { weekStart: string; suppressed: { fixedId: number; day: number }[]; sessions: { day: number; needsReadjust: boolean }[] }[];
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
  await page.clock.setFixedTime(BEFORE);
  await page.goto('/#/itens');
  await page.waitForLoadState('networkidle');
});

test.afterEach(() => expect(problems).toEqual([]));

test('E-11: só esta ocorrência, editar, precisa reajustar e todas; a semana passada não muda', async ({ page, context }) => {
  await context.setOffline(true);
  await createItems(page);
  await buildWeek(page);
  const past = await weekOf(page, '2026-12-14');
  expect(past!.sessions).toHaveLength(3);

  await page.clock.setFixedTime(TODAY);
  await goTo(page, 'itens');
  await buildWeek(page);

  // só esta ocorrência de um fixo: "Cancelar" em foco, nada muda ao cancelar
  await act(page, work(page, 'Qua'), 'Remover');
  await expect(question(page)).toHaveAccessibleName('Remover compromisso');
  await expect(question(page).getByRole('button', { name: 'Cancelar' })).toBeFocused();
  await expect(question(page).getByRole('radio', { name: 'Só esta ocorrência' })).toBeChecked();
  await check(page, 't048-11-fixo');
  await expect(question(page)).toContainText('Sai só neste dia. Nas próximas semanas ele volta. Dá para desfazer em Mais (últimos 20 passos).');
  // G1: antes de escolher "Todas", a folha diz em quais dias o compromisso é apagado
  await expect(question(page).getByRole('radio', { name: 'Todas' })).toHaveAccessibleDescription(
    'Apaga o compromisso em: segunda, terça, quarta, quinta e sexta. Vale da semana de hoje em diante; semanas passadas não mudam. Dá para desfazer em Mais (últimos 20 passos).',
  );
  await question(page).getByRole('button', { name: 'Cancelar' }).click();
  await expect(work(page, 'Qua')).toHaveCount(1);
  await act(page, work(page, 'Qua'), 'Remover');
  await question(page).getByRole('button', { name: 'Remover', exact: true }).click();
  await expect(status(page, 'Removido só neste dia.')).toBeFocused();
  await expect(work(page, 'Qua')).toHaveCount(0);
  await expect(work(page, 'Qui')).toHaveCount(1);
  await button(page, 'Próxima semana').click();
  await expect(work(page, 'Qua')).toHaveCount(1);
  await button(page, 'Semana anterior').click();
  await expect(work(page, 'Qua')).toHaveCount(0);

  // só esta ocorrência de uma sessão
  await act(page, gym(page), 'Remover');
  await expect(question(page)).toHaveAccessibleName('Remover sessão');
  await question(page).getByRole('button', { name: 'Remover', exact: true }).click();
  await expect(status(page, 'Sessão removida.')).toBeVisible();
  await expect(gym(page)).toHaveCount(2);

  // editar o fixo pelos detalhes volta à Semana; a sessão coberta fica marcada, sem sumir
  await act(page, work(page, 'Qui'), 'Editar');
  await expect(heading(page)).toHaveText('Editar item');
  await expect(page.getByRole('textbox', { name: 'Nome' })).toHaveValue('Trabalho');
  await expect(page.getByText('As mudanças valem para o compromisso inteiro (segunda, terça, quarta, quinta e sexta)')).toBeVisible();
  await check(page, 't048-12-editar-fixo');
  await page.getByLabel('Fim').fill('23:00');
  await button(page, 'Salvar').click();
  await expect(heading(page)).toHaveText('Semana');
  await expect(status(page, 'Salvo.')).toBeVisible();
  await expect(page.getByText(/precisa(m)? reajustar: um compromisso fixo/)).toBeVisible();
  // coberta pelo fixo, a sessão continua lá, marcada
  const sessions = (await weekOf(page, '2026-12-21'))!.sessions;
  expect(sessions).toHaveLength(2);
  expect(sessions.some((x) => x.needsReadjust)).toBe(true);
  await expect(page.getByRole('button', { name: /^(\d+ itens: )?.*Academia.*precisa reajustar/ }).first()).toBeVisible();
  await check(page, 't048-07-reajustar');

  // todas: a atividade sai desta semana em diante e fica arquivada por causa da passada
  await act(page, page.getByRole('button', { name: /Academia.*precisa reajustar/ }), 'Remover', 'Academia');
  await question(page).getByText('Todas', { exact: true }).click();
  await expect(question(page).getByRole('radio', { name: 'Todas' })).toHaveAccessibleDescription(/da semana de hoje em diante.*Dá para desfazer em Mais \(últimos 20 passos\)\./);
  await check(page, 't048-11-todas');
  await question(page).getByRole('button', { name: 'Remover', exact: true }).click();
  await expect(status(page, 'Atividade removida.')).toBeFocused();
  await expect(page.getByRole('button', { name: /Academia/ })).toHaveCount(0);
  expect((await weekOf(page, '2026-12-21'))!.sessions).toEqual([]);
  expect((await stored(page)).activities).toMatchObject([{ title: 'Academia', archived: true }]);

  // todas de um fixo, pelo Dia: sai o compromisso; a semana passada continua igual
  await goTo(page, 'dia');
  // o título começa vazio: toque dado antes de o dia carregar se perde
  await expect(page.getByRole('heading', { level: 2 })).toHaveText('Terça, 22 dezembro');
  for (const dia of ['Quarta, 23', 'Quinta, 24', 'Sexta, 25']) {
    await button(page, 'Próximo dia').click();
    await expect(page.getByRole('heading', { level: 2 })).toHaveText(`${dia} dezembro`);
  }
  await act(page, page.getByRole('button', { name: /^Trabalho/ }), 'Editar');
  await expect(heading(page)).toHaveText('Editar item');
  await link(page, 'Dia').click();
  await expect(page.getByRole('heading', { level: 2 })).toHaveText('Sexta, 25 dezembro');
  await act(page, page.getByRole('button', { name: /^Trabalho/ }), 'Remover');
  await question(page).getByText('Todas', { exact: true }).click();
  await question(page).getByRole('button', { name: 'Remover', exact: true }).click();
  await expect(status(page, 'Compromisso removido.')).toBeFocused();
  await expect(page.getByRole('button', { name: /^Trabalho/ })).toHaveCount(0);
  expect((await stored(page)).fixed).toEqual([]);
  expect(await weekOf(page, '2026-12-14')).toEqual(past);
  await check(page, 't048-08-removido');
});

test('noturno: "só esta ocorrência" leva a noite inteira; aba só para leitura não grava', async ({ page, context }) => {
  await page.clock.setFixedTime(TODAY);
  await goTo(page, 'novo');
  await page.getByRole('textbox', { name: 'Nome' }).fill('Plantão');
  await page.getByRole('group', { name: 'Dias' }).getByText('Qua', { exact: true }).click();
  await page.getByLabel('Início').fill('22:00');
  await page.getByLabel('Fim').fill('06:00');
  await button(page, 'Salvar').click();
  await expect(heading(page)).toHaveText('Meus itens');

  const other = await context.newPage();
  await other.clock.setFixedTime(TODAY);
  await other.goto('/#/semana');
  await act(other, other.getByRole('button', { name: /^Plantão, Qua/ }), 'Remover');
  await question(other).getByRole('button', { name: 'Remover', exact: true }).click();
  await expect(question(other).getByRole('alert')).toContainText('só para leitura');
  expect((await stored(page)).weeks).toEqual([]);
  await other.close();

  await goTo(page, 'semana');
  // a metade da madrugada leva ao item inteiro
  await act(page, page.getByRole('button', { name: /^Plantão, Qui/ }), 'Editar');
  await expect(page.getByLabel('Início')).toHaveValue('22:00');
  await expect(page.getByLabel('Fim')).toHaveValue('06:00');
  await link(page, 'Semana').click();
  await act(page, page.getByRole('button', { name: /^Plantão, Qui/ }), 'Remover');
  await expect(question(page)).toContainText('a noite inteira');
  await question(page).getByRole('button', { name: 'Remover', exact: true }).click();
  await expect(page.getByRole('button', { name: /^Plantão/ })).toHaveCount(0);
  expect((await weekOf(page, '2026-12-21'))!.suppressed).toHaveLength(2);
});

test('atividade: os textos dizem os dias e o que não muda; "só esta vez" em aba só para leitura explica a recusa', async ({ page, context }) => {
  await page.clock.setFixedTime(TODAY);
  await createItems(page);
  await buildWeek(page);

  await act(page, gym(page), 'Editar', 'Academia');
  await expect(page.getByText('As sessões que já estão na semana continuam no mesmo dia, horário e duração.')).toBeVisible();
  await link(page, 'Semana').click();

  const other = await context.newPage();
  await other.clock.setFixedTime(TODAY);
  await other.goto('/#/semana');
  await act(other, gym(other), 'Remover', 'Academia');
  await expect(question(other).getByRole('radio', { name: 'Todas' })).toHaveAccessibleDescription(
    /Na semana mostrada há sessões em: .+ e .+\. .*Dá para desfazer em Mais \(últimos 20 passos\)\./,
  );
  await question(other).getByRole('button', { name: 'Remover', exact: true }).click();
  await expect(question(other).getByRole('alert')).toContainText('só para leitura');
  await other.close();
});

// T-088: o foco em "Cancelar" vinha um quadro depois da pergunta e roubava o foco de quem já estivesse em "Remover".
test('RF-16: "Cancelar" já tem o foco no instante em que a pergunta aparece', async ({ page }) => {
  await page.clock.setFixedTime(TODAY);
  await page.goto('./');
  await createItems(page);
  await goTo(page, 'semana');
  await expect(work(page, 'Ter')).toBeVisible();
  await page.evaluate(() => {
    new MutationObserver((_, observer) => {
      if (!document.querySelector('[role=alertdialog]')) return;
      observer.disconnect();
      document.body.dataset.focused = document.activeElement?.textContent ?? '';
    }).observe(document.body, { childList: true, subtree: true });
  });
  await act(page, work(page, 'Ter'), 'Remover');
  await expect(page.locator('body')).toHaveAttribute('data-focused', 'Cancelar');
});
