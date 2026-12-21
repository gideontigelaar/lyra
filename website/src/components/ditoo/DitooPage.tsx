import { type MouseEvent, useEffect } from 'react';
import { disconnectDitoo, refreshDitoo } from '../../lib/ditoo';
import { ditooSupported, useDitoo } from '../../lib/ditooState';
import { type Params, navigate } from '../../lib/router';
import { placeholder, textButton } from '../../lib/ui';
import PageHeader from '../ui/PageHeader';
import Warning from '../ui/Warning';
import ConnectCard from './ConnectCard';
import DrawTab from './DrawTab';
import ScreenTab from './ScreenTab';
import SettingsTab from './SettingsTab';
import TextTab from './TextTab';

const SECTIONS = [
  { id: 'screen', label: 'Screen', href: '/ditoo/', View: ScreenTab },
  { id: 'draw', label: 'Draw', href: '/ditoo/draw/', View: DrawTab },
  { id: 'text', label: 'Text', href: '/ditoo/text/', View: TextTab },
  { id: 'settings', label: 'Settings', href: '/ditoo/settings/', View: SettingsTab },
];

// Switching sections replaces the address, so Back leaves the tab instead of going through them.
const open = (event: MouseEvent<HTMLAnchorElement>, href: string) => {
  event.preventDefault();
  navigate(href, { trail: [] }, true);
};

export default function DitooPage({ params }: { params: Params }) {
  const { status, name } = useDitoo();
  const section = SECTIONS.find((item) => item.id === (params.section ?? 'screen')) ?? SECTIONS[0];
  const linked = status === 'connected' || status === 'reconnecting';

  // Things changed on the Ditoo Pro itself show when you come back to the page.
  useEffect(() => {
    const onVisible = () => document.visibilityState === 'visible' && refreshDitoo();
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, []);

  if (!ditooSupported()) {
    return (
      <>
        <PageHeader title="Ditoo" />
        <p className={placeholder}>Connecting to the Ditoo Pro needs a Chromium browser on a computer or Android.</p>
      </>
    );
  }

  const subtitle = status === 'connected' ? `Connected · ${name}` : status === 'reconnecting' ? <Warning>Reconnecting to {name}…</Warning> : 'Not connected';

  return (
    <>
      <PageHeader
        title="Ditoo"
        subtitle={subtitle}
        actions={
          linked && (
            <button type="button" className={textButton} onClick={disconnectDitoo}>
              Disconnect
            </button>
          )
        }
      />
      {linked ? (
        <>
          <nav aria-label="Ditoo" className="mb-6 flex rounded-full bg-fill p-0.5">
            {SECTIONS.map((item) => (
              <a
                key={item.id}
                href={item.href}
                aria-current={item === section ? 'page' : undefined}
                onClick={(event) => open(event, item.href)}
                className="flex-1 rounded-full px-3 py-1.5 text-center text-footnote font-semibold transition duration-200 ease-out aria-[current=page]:bg-surface aria-[current=page]:shadow-sm dark:aria-[current=page]:bg-navy-700"
              >
                {item.label}
              </a>
            ))}
          </nav>
          <div inert={status === 'reconnecting'} className={`transition-opacity ${status === 'reconnecting' ? 'opacity-50' : ''}`}>
            <section.View />
          </div>
        </>
      ) : (
        <ConnectCard />
      )}
    </>
  );
}