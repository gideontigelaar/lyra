import { BluetoothIcon, SpeakerHifiIcon } from '@phosphor-icons/react';
import { connectDitoo } from '../../lib/ditoo';
import { useDitoo } from '../../lib/ditooState';
import { card, group, row, widePrimaryButton } from '../../lib/ui';

const STEPS = ['Turn the Ditoo Pro on and keep it nearby', 'Press Connect and pick DitooPro-Light'];

export default function ConnectCard() {
  const { status } = useDitoo();
  const connecting = status === 'connecting';

  return (
    <section className={`${card} px-4 py-10 sm:py-14`}>
      <div className="mx-auto max-w-md">
        <span className="mx-auto flex size-16 items-center justify-center rounded-2xl bg-accent/10 text-accent">
          <SpeakerHifiIcon weight="fill" className="size-9" aria-hidden="true" />
        </span>
        <h2 className="mt-4 mb-6 text-center text-title-2 font-bold tracking-tight">Connect your Ditoo Pro</h2>
        <ol className={`${group} divide-y divide-line bg-bg/50`}>
          {STEPS.map((step, i) => (
            <li key={step} className={`${row} text-body`}>
              <span className="flex size-6.5 shrink-0 items-center justify-center rounded-full bg-accent/10 text-footnote font-bold text-accent">{i + 1}</span>
              {step}
            </li>
          ))}
        </ol>
        <button type="button" className={`${widePrimaryButton} mt-4`} disabled={connecting} onClick={connectDitoo}>
          <BluetoothIcon weight="bold" className="size-5" aria-hidden="true" />
          {connecting ? 'Connecting…' : 'Connect'}
        </button>
        <p className="mt-3 text-center text-footnote text-muted">Works in Chromium browsers on a computer or Android.</p>
      </div>
    </section>
  );
}