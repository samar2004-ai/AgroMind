import Dashboard from '../Dashboard';
import AlertsRecommendations from '../AlertsRecommendations';
import Reports from '../Reports/index';
import SettingsFarmSetup from '../SettingsFarmSetup/index';
import History from '../History';
import Nodes from '../Nodes';

const sections = [
  { id: 'dashboard', component: <Dashboard /> },
  { id: 'alerts', component: <AlertsRecommendations /> },
  { id: 'history', component: <History /> },
  { id: 'reports', component: <Reports /> },
  { id: 'nodes', component: <Nodes /> },
  { id: 'settings', component: <SettingsFarmSetup /> },
];

export default function HomeScroll() {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20, paddingBottom: 100 }}>
      {sections.map((section) => (
        <section key={section.id} id={section.id} style={{ scrollMarginTop: '80px' }}>
          {section.component}
        </section>
      ))}
    </div>
  );
}
