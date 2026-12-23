// Recuperação de um app que não inicia (T-067; SEC-13, SEC-28, SEC-35, ARCHITECTURE seção 10). Saída fixa:
// dist/recover.js, script clássico e SEM `import`, carregado antes do app: nada do código do app pode quebrá-lo.
// Se o app não marcar `window.__rfBooted` em 8 s, mostra as saídas. Nada é apagado sem o toque e a confirmação da
// pessoa; "Reparar" mexe só no service worker e nos caches do app, nunca no IndexedDB. Nada é enviado nem registrado.
// Este script fica na janela do app: tudo vive dentro da função para não criar nomes globais.

// Textos (de ui/i18n) e nomes (de storage-keys) vêm pelo `define` do vite.config.ts.
declare const __RF_RECOVER__: {
  readonly text: Readonly<Record<string, string>>;
  readonly version: string;
  readonly db: string;
  readonly backupDb: string;
  readonly backupStore: string;
  readonly backupKey: string;
  readonly cachePrefix: string;
  readonly storagePrefix: string;
  readonly erasePendingKey: string;
  readonly writerLock: string;
  readonly channel: string;
  readonly openLock: string;
};

interface Window {
  __rfBooted?: boolean;
}

(() => {
  const config = __RF_RECOVER__;
  const WAIT = 8000;
  const DB_WAIT = 5000;
  // o `sw.js` fica ao lado deste arquivo
  const base = new URL('./', location.href);

  const text = (key: string, values: Record<string, string> = {}): string =>
    (config.text[key] ?? key).replace(/\{(\w+)\}/g, (all, name: string) => values[name] ?? all);

  function el<K extends keyof HTMLElementTagNameMap>(tag: K, words = '', className = ''): HTMLElementTagNameMap[K] {
    const node = document.createElement(tag);
    node.textContent = words;
    node.className = className;
    return node;
  }

  function button(label: string, onTap: () => void, className = 'btn'): HTMLButtonElement {
    const node = el('button', label, className);
    node.type = 'button';
    node.addEventListener('click', onTap);
    return node;
  }

  const say = (area: HTMLElement, message: string, tone = 'status-line'): void => {
    const line = el('p', message, tone);
    line.setAttribute('role', tone === 'error' ? 'alert' : 'status');
    area.replaceChildren(line);
  };

  // ---- Arquivos do app (service worker e caches). O IndexedDB não é tocado. ----

  /** Há outra janela do app aberta? Com ela, o navegador reaproveita o registro antigo, com o cache já vazio. */
  async function otherWindows(): Promise<boolean> {
    const held = (await navigator.locks?.query())?.held ?? [];
    return held.filter((lock) => lock.name === config.openLock).length > 1;
  }

  const registration = async () => {
    const found = await navigator.serviceWorker?.getRegistration(base);
    // a origem é compartilhada: só o registro deste app
    return found?.scope === base.href ? found : undefined;
  };

  /** Devolve a chave do aviso quando não dá para reparar agora; nesse caso nada foi mexido. */
  async function repair(): Promise<'repair.otherWindow' | 'repair.offline' | null> {
    if (await otherWindows()) return 'repair.otherWindow';
    // sem servidor, apagar os arquivos deixaria a pessoa sem app
    const reachable = await fetch(new URL('sw.js', base), { cache: 'no-store' }).then((r) => r.ok, () => false);
    if (!reachable) return 'repair.offline';
    await (await registration())?.unregister();
    if ('caches' in window) {
      const prefix = `${config.cachePrefix}${base.pathname}|`;
      for (const name of await caches.keys()) if (name.startsWith(prefix)) await caches.delete(name);
    }
    // o recarregamento não pode pegar a página quebrada do cache do navegador
    await fetch(location.href.split('#')[0]!, { cache: 'reload' }).catch(() => undefined);
    return null;
  }

  const settled = (worker: ServiceWorker, states: readonly ServiceWorkerState[]) =>
    new Promise<ServiceWorkerState>((resolve) => {
      const check = () => {
        if (states.includes(worker.state)) resolve(worker.state);
      };
      worker.addEventListener('statechange', check);
      check();
    });

  /** Sem pedir confirmação para trocar: o app não iniciou, não há edição a perder. `false` = não há versão nova. */
  async function update(): Promise<boolean> {
    const current = await registration();
    if (current === undefined) {
      location.reload(); // sem service worker, recarregar já busca na rede
      return true;
    }
    await current.update();
    const next = current.installing ?? current.waiting;
    if (next === null) return false;
    if ((await settled(next, ['installed', 'activated', 'redundant'])) === 'redundant') throw new Error('instalação falhou');
    next.postMessage({ type: 'SKIP_WAITING' });
    await settled(next, ['activated', 'redundant']);
    location.reload();
    return true;
  }

  // ---- Dados: só leitura para o arquivo; apagar só com a palavra digitada. ----

  /** `null` = o banco não existe (e não passa a existir). */
  const openExisting = (name: string) =>
    new Promise<IDBDatabase | null>((resolve, reject) => {
      const request = indexedDB.open(name);
      let absent = false;
      const timer = setTimeout(() => reject(new Error('tempo esgotado')), DB_WAIT);
      request.onupgradeneeded = () => {
        absent = true;
        request.transaction?.abort();
      };
      request.onsuccess = () => {
        clearTimeout(timer);
        request.result.onversionchange = () => request.result.close();
        resolve(request.result);
      };
      request.onerror = (event) => {
        event.preventDefault();
        clearTimeout(timer);
        if (absent) resolve(null);
        else reject(request.error);
      };
    });

  const finished = (tx: IDBTransaction) =>
    new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error);
    });

  /** Conteúdo cru de todos os stores, no mesmo formato da tela de recuperação do app (persistence/raw-dump). */
  async function readDatabase(db: IDBDatabase) {
    const names = [...db.objectStoreNames];
    if (names.length === 0) return {};
    const tx = db.transaction(names, 'readonly');
    const done = finished(tx);
    const reads = names.map((name) => ({ name, keys: tx.objectStore(name).getAllKeys(), values: tx.objectStore(name).getAll() }));
    await done;
    return Object.fromEntries(
      reads.map(({ name, keys, values }) => [name, keys.result.map((key, i) => ({ key, value: values.result[i] as unknown }))]),
    );
  }

  async function readCopy(): Promise<unknown> {
    const db = await openExisting(config.backupDb);
    if (db === null) return null;
    try {
      if (!db.objectStoreNames.contains(config.backupStore)) return null;
      const tx = db.transaction(config.backupStore, 'readonly');
      const done = finished(tx);
      const request = tx.objectStore(config.backupStore).get(config.backupKey);
      await done;
      return (request.result as unknown) ?? null;
    } finally {
      db.close();
    }
  }

  async function download(): Promise<string> {
    const main = await openExisting(config.db);
    let database = null;
    try {
      if (main !== null) database = { version: main.version, data: await readDatabase(main) };
    } finally {
      main?.close();
    }
    // cópia ilegível não impede salvar o resto
    const backup = await readCopy().catch(() => ({ unreadable: true }));

    const two = (n: number) => String(n).padStart(2, '0');
    const now = new Date();
    const offset = -now.getTimezoneOffset();
    const wall = new Date(now.getTime() + offset * 60_000).toISOString().slice(0, 19);
    const zone = `${offset < 0 ? '-' : '+'}${two(Math.floor(Math.abs(offset) / 60))}:${two(Math.abs(offset) % 60)}`;
    const name = `rotinafacil-raw-${wall.slice(0, 10)}.json`;
    const content = { format: 'rotinafacil-raw', appVersion: config.version, exportedAt: wall + zone, database, backup };

    const blob = new Blob([JSON.stringify(content, null, 2)], { type: 'application/json' });
    const link = document.createElement('a');
    link.download = name;
    link.href = URL.createObjectURL(blob);
    const url = link.href;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    return name;
  }

  /** `false` = outra janela segura o banco (ou o navegador não concluiu): não se afirma que apagou. */
  const remove = (name: string) =>
    new Promise<boolean>((resolve) => {
      const request = indexedDB.deleteDatabase(name);
      const timer = setTimeout(() => resolve(false), DB_WAIT);
      request.onsuccess = () => {
        clearTimeout(timer);
        resolve(true);
      };
      request.onerror = (event) => {
        event.preventDefault();
        clearTimeout(timer);
        resolve(false);
      };
    });

  /** Apagou e conferiu que não existe mais. */
  const gone = async (name: string): Promise<boolean> => {
    if (!(await remove(name))) return false;
    const left = await openExisting(name);
    left?.close();
    return left === null;
  };

  /** RN-75: só a janela escritora apaga. Se outra segura o papel, `run` não roda. */
  const asWriter = (run: () => Promise<boolean>): Promise<boolean> =>
    navigator.locks
      ? navigator.locks.request(config.writerLock, { ifAvailable: true }, (lock) => (lock ? run() : false))
      : run();

  const tell = (type: 'close-connection' | 'data-erased'): void => {
    if (typeof BroadcastChannel !== 'function') return;
    const channel = new BroadcastChannel(config.channel);
    channel.postMessage({ type });
    channel.close();
  };

  /** SEC-28: marca a pendência, apaga a cópia antes do principal e só então limpa as chaves `rf-*`. */
  const erase = () =>
    asWriter(async () => {
      try {
        localStorage.setItem(config.erasePendingKey, '1');
      } catch {
        // armazenamento bloqueado: apaga mesmo assim, sem retomada automática
      }
      tell('close-connection');
      if (!(await gone(config.backupDb)) || !(await gone(config.db))) return false;
      for (const area of [() => sessionStorage, () => localStorage]) {
        try {
          const storage = area();
          const keys = Array.from({ length: storage.length }, (_, i) => storage.key(i)!);
          // a marca de pendência sai por último
          keys.sort((a) => (a === config.erasePendingKey ? 1 : -1));
          for (const key of keys) if (key.startsWith(config.storagePrefix)) storage.removeItem(key);
        } catch {
          // sem acesso: não há o que limpar
        }
      }
      tell('data-erased');
      return true;
    });

  // ---- Tela ----

  /** Botão que troca a área por uma confirmação com "Cancelar". */
  function confirmable(area: HTMLElement, label: string, className: string, ask: (cancel: () => void) => Node[]): void {
    const reset = () => {
      area.replaceChildren(button(label, () => area.replaceChildren(...ask(reset)), className));
    };
    reset();
  }

  const section = (): HTMLDivElement => el('div', '', 'stack');

  function show(): void {
    const panel = el('div', '', 'app');
    panel.id = 'recover-panel';
    const header = el('header', '', 'top');
    header.append(el('h1', text('recovery.title')));
    const main = el('main');
    const content = section();

    const intact = el('p', text('recovery.intact'));
    intact.append(' ', text('recovery.slow'));

    const updateStatus = section();
    const updateButton = button(
      text('recovery.update'),
      () => {
        updateButton.disabled = true;
        say(updateStatus, text('recovery.updating'));
        update().then(
          (found) => {
            updateButton.disabled = false;
            if (!found) say(updateStatus, text('recovery.noUpdate'));
          },
          () => {
            updateButton.disabled = false;
            say(updateStatus, text('recovery.updateFailed'), 'error');
          },
        );
      },
      'btn primary',
    );

    const repairArea = section();
    const repairStatus = section();
    confirmable(repairArea, text('repair.button'), 'btn', (cancel) => [
      el('p', text('repair.confirm')),
      button(
        text('repair.yes'),
        () => {
          cancel();
          say(repairStatus, text('repair.running'));
          repair().then(
            (problem) => {
              if (problem) return say(repairStatus, text(problem), 'error');
              say(repairStatus, text('repair.done'), 'success');
              location.reload();
            },
            () => say(repairStatus, text('repair.failed'), 'error'),
          );
        },
        'btn primary',
      ),
      button(text('repair.cancel'), cancel),
    ]);

    const fileStatus = section();
    const downloadButton = button(text('recovery.download'), () => {
      download().then(
        (name) => say(fileStatus, text('recovery.downloaded', { name }), 'success'),
        () => say(fileStatus, text('recovery.downloadFailed'), 'error'),
      );
    });

    const copyArea = section();
    void readCopy()
      .then((copy) => {
        if (copy === null) return;
        const status = section();
        const actions = section();
        confirmable(actions, text('backup.discard'), 'btn', (cancel) => [
          el('p', text('backup.confirmTextDownload'), 'error'),
          button(text('backup.cancel'), cancel),
          button(
            text('backup.confirm'),
            () => {
              cancel();
              asWriter(() => gone(config.backupDb)).then(
                (done) => {
                  if (!done) return say(status, text('backup.failed'), 'error');
                  actions.replaceChildren();
                  say(status, text('backup.discarded'), 'success');
                },
                () => say(status, text('backup.failed'), 'error'),
              );
            },
            'btn danger',
          ),
        ]);
        copyArea.append(el('h2', text('backup.title')), el('p', text('backup.warning')), actions, status);
      })
      .catch(() => undefined);

    const eraseArea = section();
    const eraseStatus = section();
    confirmable(eraseArea, text('erase.title'), 'btn danger', (cancel) => {
      const label = el('label', text('erase.confirmLabel'), 'field');
      const input = el('input', '', 'erase-word');
      input.type = 'text';
      input.autocomplete = 'off';
      input.spellcheck = false;
      input.setAttribute('autocapitalize', 'characters');
      label.append(input);
      const confirm = button(
        text('erase.confirm'),
        () => {
          confirm.disabled = true;
          say(eraseStatus, text('erase.erasing'));
          erase().then(
            (done) => {
              if (!done) {
                confirm.disabled = false;
                return say(eraseStatus, text('recovery.eraseBlocked'), 'error');
              }
              say(eraseStatus, text('erase.done'), 'success');
              eraseArea.replaceChildren(button(text('recovery.reload'), () => location.reload()));
              copyArea.replaceChildren();
              fileStatus.replaceChildren();
            },
            () => {
              confirm.disabled = false;
              say(eraseStatus, text('recovery.eraseBlocked'), 'error');
            },
          );
        },
        'btn danger',
      );
      confirm.disabled = true;
      input.addEventListener('input', () => (confirm.disabled = input.value.trim().toUpperCase() !== text('erase.word')));
      return [
        el('p', text('erase.what')),
        el('p', text('erase.limits')),
        el('p', text('erase.lastResort')),
        label,
        confirm,
        button(text('erase.cancel'), cancel),
      ];
    });

    content.append(
      intact,
      updateButton,
      updateStatus,
      el('p', text('repair.text')),
      repairArea,
      repairStatus,
      el('h2', text('recovery.dataTitle')),
      el('p', text('recovery.dataWarning')),
      el('p', text('recovery.dataNoImport')),
      downloadButton,
      fileStatus,
      copyArea,
      eraseArea,
      eraseStatus,
    );
    main.append(content);
    panel.append(header, main);
    document.body.append(panel);
  }

  // SEC-05: dentro de moldura, nada é montado.
  if (window.top !== window.self) return;
  // uma posse por janela, solta pelo navegador quando ela fecha ou recarrega
  void navigator.locks?.request(config.openLock, { mode: 'shared' }, () => new Promise<never>(() => undefined));
  setTimeout(() => {
    if (!window.__rfBooted) show();
  }, WAIT);
})();
