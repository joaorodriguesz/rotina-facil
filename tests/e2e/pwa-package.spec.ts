// T-064 (SEC-12, N8): o Cache Storage tem os arquivos do pré-cache e nenhum outro, mesmo depois de usar o app, e o
// pacote funciona sob qualquer subcaminho (`base: './'`, manifesto, `scope`). Requer `npm run build` antes.
// Critérios de instalação, ícones e caches de outros sites: install.spec.ts.
import { expect } from '@playwright/test';
import { cached, openControlled, test } from './pwa';

test.use({ serviceWorkers: 'allow' });

test.beforeEach(({ app }) => app.addInitScript(() => localStorage.setItem('rf-tutorial-seen', '1')));

// o segundo subcaminho prova que nada no pacote depende do nome /rotina-facil/
for (const folder of ['/rotina-facil/', '/outra/pasta/']) {
  test.describe(folder, () => {
    test.use({ base: folder });

    test('cache igual aos arquivos do pacote, e tudo resolvido dentro do subcaminho', async ({ app, server }) => {
      const page = await app.newPage();
      const problems: string[] = [];
      app.on('console', (m) => m.type() === 'error' && !m.location().url.endsWith('/favicon.ico') && problems.push(m.text()));
      app.on('weberror', (e) => problems.push(e.error().message));
      await openControlled(page, server.app);

      const expected = (await server.files()).map((file) => new URL(file, server.app).href).sort();
      expect(expected).toContain(`${server.app}index.html`);
      const all = await cached(page);
      expect(Object.keys(all)).toEqual([expect.stringMatching(new RegExp(`^rf-${folder}\\|[0-9a-f]{12}$`))]);
      expect(Object.values(all)[0]).toEqual(expected);

      // manifesto: endereços relativos resolvidos pelo navegador para a pasta do app
      const cdp = await app.newCDPSession(page);
      const manifest = await cdp.send('Page.getAppManifest');
      expect(manifest.url).toBe(`${server.app}manifest.webmanifest`);
      expect(manifest.errors).toEqual([]);
      const data = JSON.parse(manifest.data ?? '{}') as { start_url: string; scope: string; icons: { src: string }[] };
      expect([data.start_url, data.scope].map((url) => new URL(url, manifest.url).href)).toEqual([server.app, server.app]);
      expect(data.icons.every((icon) => new URL(icon.src, manifest.url).href.startsWith(server.app))).toBe(true);
      expect((await cdp.send('Page.getInstallabilityErrors')).installabilityErrors).toEqual([]);
      expect(await page.evaluate(async () => (await navigator.serviceWorker.ready).scope)).toBe(server.app);

      // usar o app não acrescenta nada ao cache
      for (const route of ['#/novo', '#/itens', '#/exportar', '#/inicio']) {
        await page.goto(`${server.app}${route}`);
        await page.reload();
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      }
      expect(await cached(page)).toEqual(all);

      // nada foi pedido fora da pasta nem faltou (o favicon.ico da raiz é o navegador, não o pacote)
      const stray = server.requests.filter(
        (r) => r.pathname !== '/favicon.ico' && (!r.pathname.startsWith(folder) || r.status !== 200),
      );
      expect(stray).toEqual([]);

      await server.stop();
      await page.reload();
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      expect(problems).toEqual([]);
    });
  });
}
