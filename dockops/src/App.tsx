import { useEffect, useState } from 'react';
import Home from './components/Home';
import SiteView from './components/site/SiteView';
import { useStore } from './store/store';

function readRoute(): { siteId: string | null } {
  const m = window.location.hash.match(/^#\/site\/([\w-]+)/);
  return { siteId: m ? m[1] : null };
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
        onBack={() => {
          setFlyFrom(null);
          window.location.hash = '#/';
        }}
      />
    );
  }
  return <Home onOpen={openSite} />;
}
