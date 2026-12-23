// T-033: tela 06 a 360 px com a rede cortada pelo navegador depois de carregar (RF-05, RF-06, E-01, E-02, RN-32,
// SEC-14). Confere o IndexedDB antes (vazio) e depois de "Confirmar". Frases fictícias.
import { test, expect, type Page } from '@playwright/test';
import { expectAccessible } from './axe';

const field = (page: Page) => page.getByRole('textbox', { name: 'Sua rotina com as suas palavras' });
const submit = (page: Page) => page.getByRole('button', { name: 'Entender' });
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const group = (page: Page, name: string) => page.getByRole('group', { name });
const card = (page: Page, name: string) => page.getByRole('listitem').filter({ has: page.getByRole('heading', { name, exact: true }) });
const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/shots/${name}.png`, fullPage: true });
const noHorizontalScroll = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);

type Stored = Record<string, Record<string, unknown>[]>;

/** Conteúdo dos stores de dados da pessoa e dos tipos. Não cria o banco se ele não existir. */
function stored(page: Page): Promise<Stored> {
  return page.evaluate(async () => {
    const found = await indexedDB.databases();
    if (!found.some((d) => d.name === 'rf-rotinafacil')) return {};
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const open = indexedDB.open('rf-rotinafacil');
      open.onsuccess = () => resolve(open.result);
      open.onerror = () => reject(open.error);
    });
    const out: Record<string, Record<string, unknown>[]> = {};
    for (const name of Array.from(db.objectStoreNames).filter((n) => n !== 'kv')) {
      out[name] = await new Promise((resolve, reject) => {
        const all = db.transaction(name).objectStore(name).getAll();
        all.onsuccess = () => resolve(all.result);
        all.onerror = () => reject(all.error);
      });
    }
    db.close();
    return out;
  });
}

/** `kv/usage` gravado, ou null. */
const usage = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<unknown>((resolve, reject) => {
        const open = indexedDB.open('rf-rotinafacil');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const get = db.transaction('kv').objectStore('kv').get('usage');
          get.onsuccess = () => {
            db.close();
            resolve(get.result ?? null);
          };
        };
      }),
  );
const counted = (page: Page, total: number, understood: number) =>
  expect.poll(() => usage(page)).toEqual({ phrasesTotal: total, phrasesUnderstood: understood });

const expectEmpty = async (page: Page) => {
  for (const [name, records] of Object.entries(await stored(page))) expect(records, name).toEqual([]);
};

let requests: string[];
let problems: string[];

test.beforeEach(async ({ page, context }) => {
  requests = [];
  problems = [];
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (e) => console.error(`CSP ${e.violatedDirective}`));
  });
  page.on('console', (m) => m.type() === 'error' && !m.location().url.endsWith('/favicon.ico') && problems.push(`${m.text()} ${m.location().url}`));
  page.on('pageerror', (e) => problems.push(e.message));
  await page.goto('/#/texto');
  await page.waitForLoadState('networkidle');
  await context.setOffline(true);
  page.on('request', (r) => requests.push(r.url()));
});

test.afterEach(() => {
  expect(requests, 'nenhuma requisição depois de carregar').toEqual([]);
  expect(problems).toEqual([]);
});

test('E-01: abrir vazio, escrever a rotina, revisar e confirmar, sem rede', async ({ page }) => {
  expect(await page.evaluate(() => navigator.onLine)).toBe(false);
  await expectEmpty(page);
  await field(page).fill('trabalho de segunda a sexta, 9h às 18h; academia 1h, 3 vezes por semana, à noite; faculdade terça e quinta 19h07 às 22h');
  await submit(page).click();

  await expect(page.getByRole('heading', { level: 1, name: 'Revisar' })).toBeVisible();
  await expect(page.getByRole('navigation')).toBeHidden();
  await expect(page.getByText('Itens para revisar: 3. Trechos não entendidos: 0. Nada foi salvo ainda.')).toBeFocused();
  await expect(card(page, 'trabalho')).toContainText('Trabalho · compromisso fixo');
  await expect(card(page, 'trabalho')).toContainText('Seg a Sex, 09:00–18:00');
  await expect(card(page, 'trabalho')).toContainText('Início deduzido: 09:00. Confira.');
  await expect(card(page, 'academia')).toContainText('1 h, 3 x por semana, prefere noite, prioridade média');
  await expect(card(page, 'academia')).toContainText('Tipo deduzido: Treino. Confira.');
  await expect(card(page, 'faculdade')).toContainText('19:07 ajustado para 19:00 (grade de 15 min).');
  await expect(card(page, 'faculdade').locator('mark')).toHaveText('faculdade terça e quinta 19h07 às 22h');
  await expect(card(page, 'academia').locator('.swatch')).toHaveCSS('background-color', 'rgb(21, 128, 61)');
  await expect(card(page, 'academia').locator('.swatch .icon')).toHaveCount(1);
  expect(await noHorizontalScroll(page)).toBe(true);
  await expectAccessible(page);
  await shot(page, 't033-06-revisao');
  await expectEmpty(page);

  // editar e descartar também não gravam
  await button(page, 'Editar academia').click();
  const academia = card(page, 'academia');
  await academia.getByLabel('Vezes por semana').selectOption('2');
  await academia.getByLabel('Duração de cada vez').selectOption('45');
  await academia.getByLabel('Tipo').selectOption({ label: 'Pessoal' });
  await academia.getByRole('textbox', { name: 'Nome' }).fill('Natação');
  await expect(card(page, 'Natação')).toContainText('45 min, 2 x por semana');
  await expect(card(page, 'Natação')).not.toContainText('Tipo deduzido');
  expect(await noHorizontalScroll(page)).toBe(true);
  await expectAccessible(page);
  await shot(page, 't033-06-editar');
  await button(page, 'Descartar faculdade').click();
  await expectEmpty(page);

  await button(page, 'Confirmar 2 itens').click();
  await expect(page.getByRole('status')).toHaveText('2 itens salvos.');
  await expect(page.getByRole('navigation')).toBeVisible();
  await expectAccessible(page);
  await shot(page, 't033-salvo');

  const data = await stored(page);
  expect(data['types']!.map((t) => t['name'])).toEqual(['Trabalho', 'Estudos', 'Treino', 'Pessoal', 'Outros']);
  expect(data['fixed']).toMatchObject([{ title: 'trabalho', typeId: 1, days: [0, 1, 2, 3, 4], start: 540, end: 1080 }]);
  expect(data['activities']).toMatchObject([
    { title: 'Natação', typeId: 4, sessions: 2, sessionMinutes: 45, priority: 'media', window: { start: 1080, end: 1320 }, windowStrict: false },
  ]);
  expect(data['weeks']).toEqual([]);

  // o texto não fica para ser confirmado de novo
  await button(page, 'Adicionar mais').click();
  await expect(field(page)).toHaveValue('');
});

test('E-02: pergunta, resposta, revisão; "Não entendi" vai ao cadastro manual, sem rede', async ({ page }) => {
  const long = `preciso ver mais a minha mãe ${'e conversar bastante '.repeat(8)}`;
  await field(page).fill(`academia às 6; ${long}`);
  await submit(page).click();
  await group(page, 'Em quais dias?').getByText('Seg', { exact: true }).click();
  await group(page, 'A que horas começa?').getByText('18:00 (noite)').click();
  await group(page, 'Quanto tempo dura?').getByText('1 h', { exact: true }).click();
  await button(page, 'Continuar').click();

  await expect(card(page, 'academia')).toContainText('Seg, 18:00–19:00');
  const excerpt = await page.locator('.unparsed mark').innerText();
  expect([...excerpt].length).toBeLessThanOrEqual(81);
  expect(excerpt.endsWith('…')).toBe(true);
  await expectAccessible(page);
  await shot(page, 't033-06-nao-entendi');

  await button(page, 'Preencher manualmente').click();
  await button(page, 'Atividade a encaixar').click();
  const manual = card(page, 'Sem nome');
  await expect(manual).toContainText('Dê um nome.');
  await expect(manual).toContainText('Escolha a duração.');
  await expect(manual).toContainText('Escolha quantas vezes por semana.');
  await expect(button(page, 'Confirmar 2 itens')).toBeDisabled();
  await expectAccessible(page);
  await shot(page, 't033-06-manual');
  await manual.getByRole('textbox', { name: 'Nome' }).fill('Visitar a mãe');
  const visit = card(page, 'Visitar a mãe');
  await visit.getByLabel('Duração de cada vez').selectOption('120');
  await visit.getByLabel('Vezes por semana').selectOption('1');
  expect(await noHorizontalScroll(page)).toBe(true);
  await expectEmpty(page);

  await button(page, 'Confirmar 2 itens').click();
  await expect(page.getByRole('status')).toHaveText('2 itens salvos.');
  const data = await stored(page);
  expect(data['fixed']).toMatchObject([{ title: 'academia', typeId: 3, days: [0], start: 1080, end: 1140 }]);
  expect(data['activities']).toMatchObject([{ title: 'Visitar a mãe', typeId: 5, sessions: 1, sessionMinutes: 120 }]);
});

test('RF-06: fixo manual com erro por campo, noturno em dois blocos e repetido só com confirmação', async ({ page }) => {
  await field(page).fill('algo sem sentido nenhum');
  await submit(page).click();
  await expect(button(page, 'Confirmar 0 itens')).toBeDisabled();
  await button(page, 'Preencher manualmente').click();
  await button(page, 'Compromisso fixo').click();
  const draft = card(page, 'Sem nome');
  await draft.getByRole('textbox', { name: 'Nome' }).fill('<b>Plantão</b>');
  const item = card(page, '<b>Plantão</b>');
  await item.getByRole('group', { name: 'Dias' }).getByText('Sex', { exact: true }).click();
  await item.getByLabel('Início').fill('10:00');
  await item.getByLabel('Fim').fill('09:00');
  await expect(item).toContainText('O fim precisa ser depois do início.');
  await item.getByLabel('Início').fill('22:00');
  await item.getByLabel('Fim').fill('06:00');
  await expect(item).toContainText('termina no dia seguinte: vira dois blocos');
  await expect(page.locator('#app b')).toHaveCount(0);
  await expectAccessible(page);
  await button(page, 'Confirmar 1 item').click();
  await expect(page.getByRole('status')).toHaveText('1 item salvo.');
  expect((await stored(page))['fixed']).toMatchObject([
    { days: [4], start: 1320, end: 1440 },
    { days: [5], start: 0, end: 360 },
  ]);

  await button(page, 'Adicionar mais').click();
  await field(page).fill('plantão sexta das 22h às 6h');
  await submit(page).click();
  await button(page, 'Editar plantão').click();
  await card(page, 'plantão').getByLabel('Tipo').selectOption({ label: 'Outros' });
  await expect(card(page, 'plantão')).toContainText('Repetido');
  await expect(button(page, 'Confirmar 1 item')).toBeDisabled();
  await page.getByText('Salvar o repetido mesmo assim').click();
  await expect(button(page, 'Confirmar 1 item')).toBeEnabled();
  await button(page, 'Descartar tudo').click();
  await expect(field(page)).toHaveValue('');
  expect((await stored(page))['fixed']).toHaveLength(2);
});

test('RN-14: total diferente do pedido só confirma depois do aceite', async ({ page }) => {
  await field(page).fill('estudar 105 min por semana');
  await submit(page).click();
  const item = card(page, 'estudar');
  await expect(item).toContainText('Você pediu 1 h 45 min por semana; serão gravadas 2 sessões de 1 h = 2 h.');
  await expect(button(page, 'Confirmar 1 item')).toBeDisabled();
  await expectAccessible(page);
  expect(await noHorizontalScroll(page)).toBe(true);
  await shot(page, 't033-06-divisao');
  await item.getByText('Aceito gravar 2 h por semana').click();
  await expect(button(page, 'Confirmar 1 item')).toBeEnabled();
  await button(page, 'Confirmar 1 item').click();
  await expect(page.getByRole('status')).toHaveText('1 item salvo.');
  expect((await stored(page))['activities']).toMatchObject([{ sessions: 2, sessionMinutes: 60 }]);
});

test('sair e voltar durante uma gravação lenta não duplica', async ({ page }) => {
  await field(page).fill('academia 1h 3 vezes por semana');
  await submit(page).click();
  await expect(button(page, 'Confirmar 1 item')).toBeEnabled();
  // uma transação de escrita mantida viva segura a gravação do app até `release`
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve) => {
      const open = indexedDB.open('rf-rotinafacil');
      open.onsuccess = () => resolve(open.result);
    });
    const names = Array.from(db.objectStoreNames);
    const tx = db.transaction(names, 'readwrite');
    let held = true;
    const spin = () => {
      if (held) tx.objectStore(names[0]!).count().onsuccess = spin;
    };
    spin();
    tx.oncomplete = () => db.close();
    (window as unknown as { release: () => void }).release = () => (held = false);
  });
  await button(page, 'Confirmar 1 item').click();
  await page.evaluate(() => (location.hash = '#/semana'));
  await expect(page.getByRole('heading', { level: 1, name: 'Revisar' })).toBeHidden();
  await page.goBack();
  await expect(button(page, 'Salvando…')).toBeDisabled();
  await page.evaluate(() => (window as unknown as { release: () => void }).release());
  await expect(page.getByRole('status')).toHaveText('1 item salvo.');
  expect((await stored(page))['activities']).toHaveLength(1);
});

test('RF-23 e RN-35c: confirmar conta uma vez; editar e descartar contam como não entendida, sem rede', async ({ page }) => {
  await field(page).fill('academia 1h 3 vezes por semana');
  await submit(page).click();
  // ir e voltar da revisão não conta nada
  await expect(button(page, 'Confirmar 1 item')).toBeEnabled();
  await button(page, 'Voltar ao texto').click();
  await submit(page).click();
  await expect(button(page, 'Confirmar 1 item')).toBeEnabled();
  expect(await usage(page)).toBeNull();
  await button(page, 'Confirmar 1 item').dblclick();
  await expect(page.getByRole('status')).toHaveText('1 item salvo.');
  await counted(page, 1, 1);

  await button(page, 'Adicionar mais').click();
  await field(page).fill('ler 30 min 2 vezes por semana');
  await submit(page).click();
  await button(page, 'Editar ler').click();
  await card(page, 'ler').getByLabel('Vezes por semana').selectOption('3');
  await button(page, 'Confirmar 1 item').click();
  await counted(page, 2, 1);

  await button(page, 'Adicionar mais').click();
  await field(page).fill('algo sem sentido nenhum');
  await submit(page).click();
  // dois cliques no mesmo botão (um dblclick real cairia, no 2º toque, num exemplo da tela seguinte)
  await button(page, 'Descartar tudo').evaluate((b: HTMLButtonElement) => (b.click(), b.click()));
  await expect(field(page)).toHaveValue('');
  await counted(page, 3, 1);
});

test('contador com defeito não impede a confirmação', async ({ page }) => {
  await field(page).fill('academia 1h 3 vezes por semana');
  await submit(page).click();
  await expect(button(page, 'Confirmar 1 item')).toBeEnabled();
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        const open = indexedDB.open('rf-rotinafacil');
        open.onsuccess = () => {
          const tx = open.result.transaction('kv', 'readwrite');
          tx.objectStore('kv').put({ phrasesTotal: 'x' }, 'usage');
          tx.oncomplete = () => {
            open.result.close();
            resolve();
          };
        };
      }),
  );
  await button(page, 'Confirmar 1 item').click();
  await expect(page.getByRole('status')).toHaveText('1 item salvo.');
  expect((await stored(page))['activities']).toHaveLength(1);
  expect(await usage(page)).toEqual({ phrasesTotal: 'x' });
});

const go = async (page: Page, hash: string, title: string) => {
  await page.evaluate((h) => (location.hash = h), hash);
  await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
};

test('T-036: remover o tipo usado com a revisão aberta manda o item a "Outros", mantém as edições e confirma', async ({ page }) => {
  await field(page).fill('academia 1h 3 vezes por semana');
  await submit(page).click();
  await button(page, 'Editar academia').click();
  await card(page, 'academia').getByLabel('Vezes por semana').selectOption('2');

  await go(page, '#/tipos', 'Tipos');
  await page.getByRole('link').filter({ has: page.getByText('Treino', { exact: true }) }).click();
  // a linha abre a subrotina; "Editar tipo" fica no modo "Editar" dela (T-051)
  await page.waitForTimeout(600);
  await button(page, 'Editar').click();
  await page.waitForTimeout(600);
  await page.getByRole('link', { name: 'Editar tipo', exact: true }).click();
  await button(page, 'Remover tipo').click();
  await button(page, 'Sim, remover').click();
  await expect(page.getByRole('status')).toHaveText('Tipo removido.');

  await go(page, '#/texto', 'Revisar');
  const item = card(page, 'academia');
  await expect(item).toContainText('Outros · atividade');
  await expect(item).toContainText('Tipo deduzido: Outros. Confira.');
  await expect(item).toContainText('2 x por semana');
  await button(page, 'Confirmar 1 item').click();
  await expect(page.getByRole('status')).toHaveText('1 item salvo.');
  expect((await stored(page))['activities']).toMatchObject([{ typeId: 5, sessions: 2 }]);
});

test('T-036: tipo removido por fora com a revisão na tela: "Confirmar" avisa, ajusta e grava na segunda vez', async ({ page }) => {
  await go(page, '#/tipos', 'Tipos');
  await expect(page.getByRole('listitem')).toHaveCount(5);
  await go(page, '#/texto', 'Adicionar');
  await field(page).fill('academia 1h 3 vezes por semana');
  await submit(page).click();
  await expect(card(page, 'academia')).toContainText('Treino · atividade');
  // como outra aba faria
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        const open = indexedDB.open('rf-rotinafacil');
        open.onsuccess = () => {
          const tx = open.result.transaction('types', 'readwrite');
          tx.objectStore('types').delete(3);
          tx.oncomplete = () => {
            open.result.close();
            resolve();
          };
        };
      }),
  );
  await button(page, 'Confirmar 1 item').click();
  await expect(page.getByRole('alert')).toContainText('Um tipo foi removido.');
  await expect(card(page, 'academia')).toContainText('Tipo deduzido: Outros. Confira.');
  expect((await stored(page))['activities']).toEqual([]);
  await button(page, 'Confirmar 1 item').click();
  await expect(page.getByRole('status')).toHaveText('1 item salvo.');
  expect((await stored(page))['activities']).toMatchObject([{ typeId: 5 }]);
});
