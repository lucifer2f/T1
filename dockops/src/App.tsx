import { useEffect, useState } from 'react';
import Home from './components/Home';
import SiteView from './components/site/SiteView';
import SchedulePage from './components/schedule/SchedulePage';
import { useStore } from './store/store';
import type { WorkflowKey } from './types';

// #/                                 home
// #/site/<id>[/<wf>][?from=<hash>]   site map (optionally opening one workflow's flight stage)
// #/schedule[/<monday>]              weekly schedule
type Route = { siteId: string | null; wf: WorkflowKey | null; from: string | null; schedule: boolean; week: string | null };
function readRoute(): Route {
  const h = window.location.hash;
  const m = h.match(/^#\/site\/([\w-]+)(?:\/(ac|dc|site))?(?:\?from=([^&]+))?/);
  const sc = h.match(/^#\/schedule(?:\/(\d{4}-\d{2}-\d{2}))?/);
  return {
    siteId: m ? m[1] : null,
    wf: m && m[2] ? (m[2] as WorkflowKey) : null,
    from: m && m[3] ? decodeURIComponent(m[3]) : null,
    schedule: !!sc,
    week: sc && sc[1] ? sc[1] : null,
  };
}

export default function App() {
  const { data } = useStore();
  const [route, setRoute] = useState(readRoute);
  // Screen rect of the clicked card's dock tag — the dock flies from here.
  const [flyFrom, setFlyFrom] = useState<DOMRect | null>(null);

  useEffect(() => {
    const on = () => setRoute(readRoute());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);

  const openSite = (id: string, rect: DOMRect | null) => {
    setFlyFrom(rect);
    window.location.hash = `#/site/${id}`;
  };

  const site = route.siteId ? data.sites.find((s) => s.id === route.siteId) : null;

  if (site) {
    return (
      <SiteView
        key={site.id}
        site={site}
        flyFrom={flyFrom}
        focusWf={route.wf}
        week={route.from?.match(/^schedule\/(\d{4}-\d{2}-\d{2})$/)?.[1]}
        backLabel={route.from?.startsWith('schedule') ? 'Schedule' : 'Docks'}
        onBack={() => {
          setFlyFrom(null);
          window.location.hash = route.from ? `#/${route.from}` : '#/';
        }}
      />
    );
  }
  if (route.schedule) return <SchedulePage week={route.week} />;
  return <Home onOpen={openSite} />;
}
