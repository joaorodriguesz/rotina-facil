// T-061 (D-32, SEC-05, SEC-28, SEC-29, RN-84; E-06): "Apagar todos os meus dados" (tela 24). Dados fictícios.
import { test, expect, type Page } from '@playwright/test';
import { expectAccessible } from './axe';

const MAIN = 'rf-rotinafacil';
const COPY = 'rf-rotinafacil-backup';
const FIXTURE = 'tests/fixtures/export-v1.json';

const title = (page: Page) => page.getByRole('heading', { level: 1 });
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const text = (page: Page, value: string | RegExp) => page.getByText(value);
const field = (page: Page) => page.getByRole('textbox', { name: 'Para confirmar, digite APAGAR' });
const databases = (page: Page) => page.evaluate(async () => (await indexedDB.databases()).map((d) => d.name!).sort());

/** Quantos registros há em todos os stores, menos o `kv` (o app aberto de novo recria o banco vazio). */
const stored = (page: Page) =>
  page.evaluate(
    (name) =>
      new Promise<number>((resolve, reject) => {
        const open = indexedDB.open(name);
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const stores = [...db.objectStoreNames].filter((s) => s !== 'kv' && s !== 'types');
          const tx = db.transaction(stores);
          const counts = stores.map((s) => tx.objectStore(s).count());
          tx.oncomplete = () => {
            db.close();
            resolve(counts.reduce((sum, c) => sum + c.result, 0));
          };
        };
      }),
    MAIN,
  );

/** `file` é um caminho (fixture) ou o conteúdo já baixado. */
async function importFile(page: Page, file: { readonly path: string } | { readonly text: string }) {
  await page.goto('/#/exportar');
  const input = page.locator('input[type=file]');
  if ('path' in file) await input.setInputFiles(file.path);
  else {
    await input.evaluate((el: HTMLInputElement, content) => {
      const data = new DataTransfer();
      data.items.add(new File([content], 'exportado.json'));
      el.files = data.files;
      el.dispatchEvent(new Event('change', { bubbles: true }));
    }, file.text);
  }
  // por teclado: não depende da guarda de toque duplo
  await button(page, 'Substituir tudo').press('Enter');
  await expect(page.getByText('Dados substituídos.')).toBeVisible();
}

async function exportText(page: Page): Promise<string> {
  await page.goto('/#/exportar');
  const [file] = await Promise.all([page.waitForEvent('download'), button(page, 'Baixar arquivo').press('Enter')]);
  const chunks: Uint8Array[] = [];
  for await (const chunk of await file.createReadStream()) chunks.push(chunk as Uint8Array);
  const decoder = new TextDecoder();
  return chunks.map((c) => decoder.decode(c, { stream: true })).join('') + decoder.decode();
}

/** Sem o que muda a cada exportação. */
const content = (file: string) => file.replace(/"(exportedAt|appVersion)":\s*"[^"]*"/g, '');

async function confirmErase(page: Page) {
  await field(page).fill('apagar');
  await button(page, 'Apagar tudo').press('Enter');
}

async function expectErased(page: Page) {
  // o aceite também foi apagado (T-102): os termos voltam antes de tudo
  await button(page, 'Aceito os termos').press('Enter');
  await expect(page.getByRole('dialog')).toBeVisible(); // o tutorial de primeira abertura voltou (T-096)
  await page.getByRole('dialog').getByRole('button', { name: 'Pular' }).press('Enter');
  await expect(page.getByText('Tudo foi apagado deste aparelho.')).toBeVisible();
  expect(await databases(page)).not.toContain(COPY);
  expect(await stored(page)).toBe(0);
  expect(await page.evaluate(() => localStorage.getItem('rf-erase-pending'))).toBeNull();
}

test('confirmação a 320 px: "Cancelar" em foco, exportar sugerido, o que não apaga e nada muda ao cancelar', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await importFile(page, { path: FIXTURE });
  const before = await stored(page);
  await page.goto('/#/exportar');
  await page.getByRole('link', { name: 'Apagar todos os meus dados' }).press('Enter');
  await expect(title(page)).toHaveText('Apagar todos os meus dados');
  await expect(button(page, 'Cancelar')).toBeFocused();
  await expect(page.getByRole('link', { name: 'Exportar antes' })).toHaveAttribute('href', '#/exportar');
  // SEC-29 e SEC-28 (d): frases obrigatórias na tela
  for (const phrase of [
    'não revoga permissões dadas ao navegador',
    'não apaga arquivos que você já baixou',
    'cópias na nuvem do aparelho',
    'copiado para a área de transferência',
    'o que o GitHub registrou de acesso',
    'Limpar dados do site',
  ]) {
    await expect(page.getByRole('main')).toContainText(phrase);
  }
  await expect(button(page, 'Apagar tudo')).toBeDisabled();
  await field(page).fill('apaga');
  await expect(button(page, 'Apagar tudo')).toBeDisabled();
  await field(page).fill('APAGAR');
  await expect(button(page, 'Apagar tudo')).toBeEnabled();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  await expectAccessible(page);
  await button(page, 'Cancelar').press('Enter');
  await expect(title(page)).toHaveText('Exportar e importar');
  expect(await stored(page)).toBe(before);
});

test('E-06: exportar, apagar com duas abas e importar de volta o mesmo conteúdo', async ({ page, context }) => {
  await importFile(page, { path: FIXTURE });
  const before = await exportText(page);

  const second = await context.newPage();
  await second.goto('/#/apagar');
  // a segunda aba só lê: não apaga
  await expect(text(second, /Use a janela principal do app para apagar/)).toBeVisible();
  await field(second).fill('APAGAR');
  await expect(button(second, 'Apagar tudo')).toBeDisabled();

  await page.goto('/#/apagar');
  await confirmErase(page);
  await expect(second.getByRole('status')).toHaveText('Dados apagados em outra janela. Recarregue para continuar.');
  await expect(second.getByRole('navigation')).toHaveCount(0);
  await expectAccessible(second);
  await second.close();
  await expectErased(page);

  await importFile(page, { text: before });
  expect(content(await exportText(page))).toBe(content(before));
});

test('outra janela segurando o banco: falha parcial honesta, nada é mostrado, e conclui ao fechar', async ({ page, context }) => {
  await importFile(page, { path: FIXTURE });
  const other = await context.newPage();
  await other.goto('/#/mais');
  // conexão que não se fecha quando pedem, como uma janela travada
  await other.evaluate(
    (name) =>
      new Promise<void>((resolve) => {
        const open = indexedDB.open(name);
        open.onsuccess = () => {
          (window as unknown as { held: IDBDatabase }).held = open.result;
          resolve();
        };
      }),
    MAIN,
  );

  await page.goto('/#/apagar');
  await confirmErase(page);
  await expect(page.getByRole('status')).toHaveText('Fechando outras janelas…');
  await expect(title(page)).toHaveText('Não foi possível apagar tudo', { timeout: 15_000 });
  await expect(page.getByRole('alert')).toContainText('A cópia de segurança interna já não existe.');
  await expect(page.getByText('Tudo foi apagado deste aparelho.')).toHaveCount(0);
  await expectAccessible(page);

  // fechar e abrir de novo: continua sem mostrar dados
  await page.reload();
  await expect(page.getByRole('navigation')).toHaveCount(0);
  await expect(title(page)).toHaveText(/apagar/i);

  await other.close();
  const retry = button(page, 'Tentar de novo');
  // a remoção pendente pode terminar sozinha assim que a outra janela fecha
  await expect(retry.or(button(page, 'Aceito os termos'))).toBeVisible({ timeout: 15_000 });
  if (await retry.isVisible()) await retry.press('Enter');
  await expectErased(page);
});

test('dados de uma versão mais nova: dá para apagar pela tela de recuperação', async ({ page }) => {
  await page.goto('/#/tarefas');
  await page.getByRole('textbox', { name: 'Nova tarefa' }).fill('Comprar pão');
  await page.getByRole('textbox', { name: 'Nova tarefa' }).press('Enter');
  await expect(page.getByRole('main').getByText('Comprar pão', { exact: true })).toBeVisible();
  await page.evaluate(
    (name) =>
      new Promise<void>((resolve) => {
        const open = indexedDB.open(name, 7);
        open.onsuccess = () => {
          open.result.close();
          resolve();
        };
      }),
    MAIN,
  );
  await page.reload();
  await expect(title(page)).toHaveText('Não foi possível iniciar o app');
  await button(page, 'Apagar todos os meus dados').press('Enter');
  await expect(button(page, 'Cancelar')).toBeFocused();
  await expect(page.getByRole('main')).toContainText('Limpar dados do site');
  await confirmErase(page);
  await expectErased(page);
});
