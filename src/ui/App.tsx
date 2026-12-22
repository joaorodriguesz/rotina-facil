import { useEffect } from 'preact/hooks';
import { BottomNav } from './components/BottomNav';
import { t, type MessageKey } from './i18n/pt-BR';
import { useRoute, type Route } from './routes';
import { AddScreen } from './screens/AddScreen';
import { DayScreen, MoreScreen, TasksScreen, WeekScreen } from './screens/skeletons';

const SCREENS: Record<Route, { title: MessageKey; view: () => preact.JSX.Element }> = {
  semana: { title: 'week.title', view: WeekScreen },
  dia: { title: 'day.title', view: DayScreen },
  adicionar: { title: 'add.title', view: AddScreen },
  tarefas: { title: 'tasks.title', view: TasksScreen },
  mais: { title: 'more.title', view: MoreScreen },
};

export function App() {
  const route = useRoute();
  const { title, view: View } = SCREENS[route];
  useEffect(() => {
    document.title = `${t(title)} · ${t('app.name')}`;
  }, [title]);
  return (
    <div class="app">
      <View />
      <BottomNav route={route} />
    </div>
  );
}
