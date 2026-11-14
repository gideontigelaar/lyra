import { CaretLeftIcon, CaretRightIcon } from '@phosphor-icons/react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { formatNumber, unitText } from '../../lib/format';
import { failure } from '../../lib/load';
import { LOW_BATTERY, metricStyle } from '../../lib/metrics';
import { type PeriodId, PERIODS, isPeriod, periods } from '../../lib/periods';
import { type Series, averageSeries, fetchSeries, rangeOf } from '../../lib/readings';
import type { SensorMetric } from '../../lib/types';
import { iconButton, sectionTitle } from '../../lib/ui';
import RangeChart from '../chart/RangeChart';
import Message from '../ui/Message';
import Segmented from '../ui/Segmented';

interface Props {
  // More than one sensor charts their average.
  sensors: number[];
  metric: Pick<SensorMetric, 'name' | 'unit'>;
}

const storedPeriod = (): PeriodId => {
  try {
    const period = localStorage.getItem('period');
    return isPeriod(period) ? period : 'D';
  } catch {
    return 'D';
  }
};

export default function MetricChart({ sensors, metric }: Props) {
  const style = metricStyle(metric.name);
  const [period, setPeriod] = useState(storedPeriod);
  const [start, setStart] = useState(() => periods[storedPeriod()].start(new Date()));
  const [loaded, setLoaded] = useState<(Series & { key: string }) | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const config = periods[period];
  const end = config.shift(start, 1);
  const now = new Date();
  // Readings only show on the period they were loaded for, so the new axes never draw the last period's readings.
  const key = `${sensors.join('-')}:${metric.name}:${period}:${start.getTime()}`;
  const data = loaded?.key === key ? loaded : null;
  const points = data?.points ?? null;

  useEffect(() => {
    let current = true;
    setSelected(null);

    Promise.all(sensors.map((sensor) => fetchSeries(sensor, metric.name, start.getTime(), end.getTime(), config.bucket)))
      .then(averageSeries)
      .then(
        (series) => {
          if (current) {
            setLoaded({ key, ...series });
            setError(null);
          }
        },
        (e) => current && setError(failure(e)),
      );

    return () => {
      current = false;
    };
  }, [key]);

  const changePeriod = (next: PeriodId) => {
    setPeriod(next);
    setStart(periods[next].start(new Date()));

    try {
      localStorage.setItem('period', next);
    } catch {}
  };

  const box = useRef<HTMLDivElement>(null);
  const sizer = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState(1);

  const slots = config.slots(start, end);
  const point = selected !== null ? points?.[selected] : undefined;
  const range = point ? { min: point.min, max: point.max } : rangeOf(points ?? []);
  const unit = unitText(metric.unit);
  // A range whose ends round to the same number is that number.
  const spans = ({ min, max }: { min: number; max: number }) => formatNumber(min, style.decimals) !== formatNumber(max, style.decimals);
  const valueOf = ({ min, max }: { min: number; max: number }) =>
    spans({ min, max }) ? `${formatNumber(min, style.decimals)}–${formatNumber(max, style.decimals)}` : formatNumber(min, style.decimals);
  const value = range && valueOf(range);
  const title = point ? config.slotTitle(point.time, slots[slots.findIndex((slot) => slot === point.time) + 1] ?? end.getTime()) : config.title(start, end, now);
  const average = point && spans(point) ? `${formatNumber(point.avg, style.decimals)}${unit}` : null;
  // Nothing above the chart changes height while moving through it. The value stays on one line, made smaller when the
  // longest one in view wouldn't fit, and on a phone the average has a line of its own, kept free while there's none.
  const longest = [range, ...(points ?? [])].reduce((text, item) => (item && valueOf(item).length > text.length ? valueOf(item) : text), '');
  const averages = points?.some(spans) ?? false;

  // How much smaller the value is shown, so the longest one in view fits next to its unit.
  useLayoutEffect(() => {
    const measure = () => {
      const [number, unit] = sizer.current ? [...sizer.current.children].map((child) => child.getBoundingClientRect().width) : [0, 0];
      const room = (box.current?.clientWidth ?? 0) - unit;
      setFit(number && room < number ? Math.max(0.6, room / number) : 1);
    };
    const observer = new ResizeObserver(measure);
    measure();

    if (box.current) {
      observer.observe(box.current);
    }

    return () => observer.disconnect();
  }, [longest, unit]);

  return (
    <>
      <Message error={error} />
      <Segmented label="Period" options={PERIODS} value={period} onChange={changePeriod} />
      <div className="mt-5 flex items-end justify-between gap-3" aria-live="polite">
        <div ref={box} className="min-w-0 flex-1">
          <div className={sectionTitle}>{point && !spans(point) ? 'Reading' : 'Range'}</div>
          <div className="relative tabular-nums">
            {value ? (
              <>
                <div ref={sizer} className="invisible absolute whitespace-nowrap" aria-hidden="true">
                  <span className="text-large-title leading-tight font-semibold tracking-tight">{longest}</span>
                  <span className="text-body font-semibold text-muted">{unit}</span>
                </div>
                <div className="whitespace-nowrap">
                  <span className="text-large-title leading-tight font-semibold tracking-tight" style={fit < 1 ? { fontSize: `calc(var(--text-large-title) * ${fit})` } : undefined}>
                    {value}
                  </span>
                  <span className="text-body font-semibold text-muted">{unit}</span>
                </div>
              </>
            ) : (
              <span className="text-large-title leading-tight font-semibold tracking-tight text-muted">{points ? 'No Data' : '…'}</span>
            )}
          </div>
          <div className={`text-subheadline text-muted ${averages ? 'max-sm:min-h-[2lh]' : ''}`}>
            {title}
            {average && (
              <>
                <span className="max-sm:hidden"> · average {average}</span>
                <span className="block sm:hidden">Average {average}</span>
              </>
            )}
          </div>
        </div>
        <div className="flex shrink-0 gap-1 pb-0.5">
          <button type="button" className={iconButton} onClick={() => setStart(config.shift(start, -1))} aria-label={`Previous ${config.label.toLowerCase()}`}>
            <CaretLeftIcon weight="bold" className="size-5" aria-hidden="true" />
          </button>
          <button type="button" className={iconButton} onClick={() => setStart(config.shift(start, 1))} disabled={end.getTime() > now.getTime()} aria-label={`Next ${config.label.toLowerCase()}`}>
            <CaretRightIcon weight="bold" className="size-5" aria-hidden="true" />
          </button>
        </div>
      </div>
      <div className="mt-4">
        <RangeChart
          id={key}
          points={points ?? []}
          before={data?.before}
          after={data?.after}
          start={start.getTime()}
          end={end.getTime()}
          slots={slots}
          ticks={config.ticks(start, end)}
          color={style.color}
          low={metric.name === 'battery' ? { below: LOW_BATTERY, color: 'var(--status-warning)' } : undefined}
          decimals={style.decimals}
          label={`${style.label} chart, ${config.title(start, end, now)}. Use the arrow keys to read values.`}
          selected={selected}
          onSelect={setSelected}
        />
      </div>
    </>
  );
}