import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { clearHistory, dismissNotice, noticeShown } from '../app/history';
import { erasePending } from '../app/erase';
import { getStartup, setStartup as publishStartup, subscribeStartup } from '../app/startup';
import { claimWriterRole } from '../app/storage-status';
import { purgeDoneTasks } from '../app/tasks';
import { acceptTerms, termsAccepted, watchTermsAccepted } from '../app/terms';
import { needsTutorial } from '../app/tutorial';
import { BottomNav } from './components/BottomNav';
import { ExportReminder } from './components/ExportReminder';
import { ImportedNotice } from './components/ImportedNotice';
import { ReminderBanner } from './components/ReminderBanner';
import { Screen } from './components/Screen';
import { StorageNotice } from './components/StorageNotice';
import { UpdateNotice } from './components/UpdateNotice';
import { Tutorial } from './components/Tutorial';
import { t, type MessageKey } from './i18n/pt-BR';
import { useRoute, type Route } from './routes';
import { installTapGuard, useTapGuard } from './tap-guard';
import { UndoNotice } from './screens/UndoNotice';
import { useFixedTop } from './useFixedTop';
import { AboutScreen } from './screens/AboutScreen';
import { AddScreen } from './screens/AddScreen';
import { DayScreen } from './screens/DayScreen';
import { EraseProgress, EraseScreen } from './screens/EraseScreen';
import { ExchangeScreen } from './screens/ExchangeScreen';
import { HomeScreen } from './screens/HomeScreen';
import { InstallScreen } from './screens/InstallScreen';
import { InviteScreen } from './screens/InviteScreen';
import { AddItemScreen, EditItemScreen, NewItemScreen } from './screens/ItemFormScreen';
import { ItemsScreen } from './screens/ItemsScreen';
import { MyUseScreen } from './screens/MyUseScreen';
import { NotFitScreen } from './screens/NotFitScreen';
import { RecoveryScreen } from './screens/RecoveryScreen';
import { SettingsScreen } from './screens/SettingsScreen';
import { EditTypeScreen, NewTypeScreen } from './screens/TypeFormScreen';
import { TypesScreen } from './screens/TypesScreen';
import { MoreScreen } from './screens/skeletons';
import { SubroutineScreen } from './screens/SubroutineScreen';
import { TasksScreen } from './screens/TasksScreen';
import { TermsGate, TermsScreen } from './screens/TermsScreen';
import { WeekScreen } from './screens/WeekScreen';

const SCREENS: Record<Route, { title: MessageKey; view: () => preact.JSX.Element }> = {
  inicio: { title: 'home.title', view: HomeScreen },
  semana: { title: 'week.title', view: WeekScreen },
  dia: { title: 'day.title', view: DayScreen },
  adicionar: { title: 'add.title', view: AddItemScreen },
  // rota não anunciada (D-81): a entrada por texto fica guardada, sem link nem botão que leve a ela
  texto: { title: 'add.title', view: AddScreen },
  tarefas: { title: 'tasks.title', view: TasksScreen },
  mais: { title: 'more.title', view: MoreScreen },
  itens: { title: 'items.title', view: ItemsScreen },
  novo: { title: 'form.newTitle', view: NewItemScreen },
  editar: { title: 'form.editTitle', view: EditItemScreen },
  tipos: { title: 'types.title', view: TypesScreen },
  'novo-tipo': { title: 'types.newTitle', view: NewTypeScreen },
  'editar-tipo': { title: 'types.editTitle', view: EditTypeScreen },
  'nao-coube': { title: 'notFit.title', view: NotFitScreen },
  uso: { title: 'myUse.title', view: MyUseScreen },
  exportar: { title: 'exchange.title', view: ExchangeScreen },
  apagar: { title: 'erase.title', view: EraseScreen },
  instalar: { title: 'install.title', view: InstallScreen },
  convidar: { title: 'invite.title', view: InviteScreen },
  termos: { title: 'terms.title', view: TermsScreen },
  sobre: { title: 'about.menu', view: AboutScreen },
  config: { title: 'settings.title', view: SettingsScreen },
  subrotina: { title: 'subroutine.title', view: () => <SubroutineScreen /> },
};

const openExport = () => void (window.location.hash = '#/exportar');

export function App() {
  const route = useRoute();
  const { title, view: View } = SCREENS[route];
  useLayoutEffect(installTapGuard, []);
  useTapGuard(route);
  useFixedTop();
  const [tutorial, setTutorial] = useState(false);
  // T-102: sem o aceite, nenhuma tela é montada e nada é apagado
  const [accepted, setAccepted] = useState(termsAccepted);
  useTapGuard(accepted ? 'accepted' : 'terms');
  // T-099: quem rolou os termos até o fim não herda essa rolagem ao aceitar
  useLayoutEffect(() => {
    window.scrollTo(0, 0);
  }, [accepted]);
  useEffect(() => watchTermsAccepted(() => setAccepted(true)), []);
  // RN-75: a primeira aba aberta é a escritora, mesmo parada numa tela que não lê o banco
  useEffect(() => void claimWriterRole(), []);
  useEffect(() => {
    if (accepted) void needsTutorial().then(setTutorial);
  }, [accepted]);
  // RN-53: só ao abrir o app, e só o que já foi avisado
  useEffect(() => {
    if (accepted) void purgeDoneTasks().catch(() => undefined);
  }, [accepted]);
  const [startup, setStartup] = useState(() => {
    // um "apagar tudo" que não terminou é retomado antes de qualquer tela
    if (erasePending()) publishStartup({ kind: 'erase' });
    return getStartup();
  });
  useTapGuard(startup.kind);
  useEffect(() => {
    const unsubscribe = subscribeStartup(setStartup);
    setStartup(getStartup());
    return unsubscribe;
  }, []);
  // T-082: o aviso acompanha UMA troca de tela (salvar leva à lista); o resultado de um desfazer, nenhuma
  const carried = useRef(0);
  useEffect(() => {
    const shown = noticeShown();
    if (!shown) return;
    if (shown.result !== null || carried.current === shown.step.id) dismissNotice();
    else carried.current = shown.step.id;
  }, [route]);
  // SEC-28: apagando ou sem os dados, o histórico da memória também sai
  useEffect(() => {
    if (startup.kind !== 'ok') clearHistory();
  }, [startup.kind]);
  useEffect(() => {
    document.title = `${t(accepted ? title : 'terms.title')} · ${t('app.name')}`;
  }, [title, accepted]);
  // os dados não abriram: só as saídas, sem as telas que dependem deles
  if (startup.kind === 'erase') {
    return (
      <div class="app">
        <EraseProgress />
      </div>
    );
  }
  if (startup.kind === 'elsewhere') {
    return (
      <div class="app">
        <UpdateNotice />
        <Screen title={t('erase.title')}>
          <div class="stack">
            <p role="status">{t(startup.erased ? 'erase.elsewhereDone' : 'erase.elsewhereStarted')}</p>
            <button type="button" class="btn primary" onClick={() => window.location.reload()}>
              {t('storage.reload')}
            </button>
          </div>
        </Screen>
      </div>
    );
  }
  if (startup.kind !== 'ok') {
    return (
      <div class="app">
        <UpdateNotice />
        <RecoveryScreen startup={startup} />
      </div>
    );
  }
  if (!accepted) {
    const accept = () => {
      acceptTerms();
      setAccepted(true);
    };
    return (
      <div class="app">
        <UpdateNotice />
        <TermsGate onAccept={accept} />
      </div>
    );
  }
  return (
    <div class="app">
      <StorageNotice onExport={route === 'exportar' ? undefined : openExport} />
      <ImportedNotice />
      <UpdateNotice />
      {(route === 'inicio' || route === 'semana') && <ExportReminder key={route} />}
      <ReminderBanner route={route} />
      <View />
      <div class="app-notice">
        <UndoNotice level={0} onFocusLost={() => document.querySelector<HTMLElement>('h1')?.focus({ preventScroll: true })} />
      </div>
      <BottomNav route={route} />
      {tutorial && <Tutorial onClose={() => setTutorial(false)} />}
    </div>
  );
}
