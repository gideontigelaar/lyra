import { CheckIcon } from '@phosphor-icons/react';
import { type SubmitEvent, useId, useState } from 'react';
import { failure } from '../../lib/load';
import { group, input, placeholder, pressable, row, secondaryButton } from '../../lib/ui';
import { type WeatherLocation, searchLocations } from '../../lib/weather';
import Dialog from '../ui/Dialog';
import Message from '../ui/Message';

interface Props {
  open: boolean;
  value: WeatherLocation | null;
  onPick: (location: WeatherLocation) => void;
  onClose: () => void;
}

function Search({ value, onPick, onClose }: Omit<Props, 'open'>) {
  const id = useId();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<WeatherLocation[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const search = async (event: SubmitEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);

    try {
      setResults(await searchLocations(query.trim()));
    } catch (e) {
      setError(failure(e));
    }

    setBusy(false);
  };

  const same = (place: WeatherLocation) => place.latitude === value?.latitude && place.longitude === value?.longitude;

  return (
    <>
      <form onSubmit={search} className="flex gap-2">
        <label htmlFor={id} className="sr-only">
          Town or city
        </label>
        <input id={id} type="search" className={input} value={query} placeholder="Town or city" required autoFocus onChange={(event) => setQuery(event.target.value)} />
        <button type="submit" className={secondaryButton} disabled={busy || !query.trim()}>
          Search
        </button>
      </form>
      <Message error={error} />
      {results && !results.length && <p className={`${placeholder} mt-4`}>No places found.</p>}
      {results && results.length > 0 && (
        <div className={`${group} mt-4 divide-y divide-line`}>
          {results.map((place) => (
            <button key={`${place.latitude},${place.longitude}`} type="button" className={`${row} ${pressable}`} onClick={() => onPick(place)}>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-body">{place.name}</span>
                <span className="block truncate text-footnote text-muted">{place.region}</span>
              </span>
              {same(place) && <CheckIcon weight="bold" className="size-5 shrink-0 text-accent" aria-hidden="true" />}
            </button>
          ))}
        </div>
      )}
      <div className="mt-6 flex justify-end">
        <button type="button" className={secondaryButton} onClick={onClose}>
          Cancel
        </button>
      </div>
    </>
  );
}

export default function LocationDialog({ open, onClose, ...props }: Props) {
  return (
    <Dialog open={open} title="Weather Location" variant="prompt" onClose={onClose}>
      <Search {...props} onClose={onClose} />
    </Dialog>
  );
}