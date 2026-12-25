import { ArrowUUpLeftIcon, ArrowUUpRightIcon, BroomIcon, CopyIcon, FlipHorizontalIcon, GhostIcon, PencilSimpleIcon, PlayIcon, ScreencastIcon, StopIcon, TrashIcon } from '@phosphor-icons/react';
import { type UploadProgress, renderText } from 'ditoo-pro-controller';
import { type ChangeEvent, useEffect, useRef, useState } from 'react';
import { rgbOf } from '../../lib/colors';
import { clearSlot, ditooClient, ditooFailure, latest, leaveScreen, refreshDitoo } from '../../lib/ditoo';
import { updateDitoo } from '../../lib/ditooState';
import { type Frame, MAX_FRAMES, blankFrame, createDrawing, deleteDrawing, fromRgb, loadDrawings, toRgb, updateDrawing } from '../../lib/drawings';
import { failure, useLoad } from '../../lib/load';
import { fill } from '../../lib/paint';
import { encodeSlot, readPicture } from '../../lib/pictures';
import { showError, showNotice } from '../../lib/toast';
import { group, iconButton, inlineSelect, rowButton, sectionTitle, wideSecondaryButton } from '../../lib/ui';
import ConfirmDialog from '../ui/ConfirmDialog';
import { Row } from '../ui/List';
import Message from '../ui/Message';
import TextDialog from '../ui/TextDialog';
import Canvas from './Canvas';
import ColorPicker from './ColorPicker';
import DrawingGrid from './DrawingGrid';
import ExportDialog from './ExportDialog';
import FrameStrip from './FrameStrip';
import NewMenu from './NewMenu';
import PixelTextDialog from './PixelTextDialog';
import SendButton from './SendButton';
import SlotDialog from './SlotDialog';
import ToolPicker, { TOOLS, type Tool } from './ToolPicker';

const PALETTE = [0xffffff, 0xc2c3c7, 0x5f574f, 0xff4d6d, 0xff77a8, 0xffa300, 0xffec27, 0x00e436, 0x29adff, 0x1d5bd6, 0x83769c];

interface Draft {
  id: number | null;
  name: string;
  frames: Frame[];
  frameMs: number;
  changed: boolean;
}

interface History {
  past: Frame[][];
  future: Frame[][];
}

// What's on its way to the Ditoo Pro, from 0 to 1. The slot is null for showing it straight away.
interface Upload {
  slot: number | null;
  sent: number;
}

const FRAME_TIMES = [50, 100, 150, 200, 250, 300, 400, 500, 750, 1000];

// Time for each pixel that text scrolls.
const TEXT_PIXEL_MS = 100;

const FULL = `A drawing has up to ${MAX_FRAMES} frames`;

const newDraft = (): Draft => ({ id: null, name: 'Untitled', frames: [blankFrame()], frameMs: 200, changed: false });

// What's open stays open while you switch sections or tabs, until the page reloads.
let kept: { draft: Draft; history: History; current: number; tool: Tool; color: number; mirror: boolean; ghost: boolean; live: boolean } | null = null;

// Reloading drops it, so with unsaved changes the browser asks first.
window.addEventListener('beforeunload', (event) => kept?.draft.changed && event.preventDefault());

const sendLive = latest<Frame>((client, frame) => {
  leaveScreen();
  return client.sendStill(toRgb(frame));
});

export default function DrawTab() {
  const [draft, setDraft] = useState(() => kept?.draft ?? newDraft());
  const [current, setCurrent] = useState(kept?.current ?? 0);
  const [tool, setTool] = useState<Tool>(kept?.tool ?? 'pen');
  const [color, setColor] = useState(kept?.color ?? 0xff4d6d);
  const [picks, setPicks] = useState(0);
  const [mirror, setMirror] = useState(kept?.mirror ?? false);
  const [ghost, setGhost] = useState(kept?.ghost ?? true);
  const [live, setLive] = useState(kept?.live ?? false);
  const [history, setHistory] = useState<History>(kept?.history ?? { past: [], future: [] });
  const [playing, setPlaying] = useState<number | null>(null);
  const [upload, setUpload] = useState<Upload | null>(null);
  const [dialog, setDialog] = useState<'name' | 'rename' | 'text' | 'slot' | 'export' | 'delete' | null>(null);
  const [leaving, setLeaving] = useState<{ action: () => void; replace: boolean } | null>(null);
  const [importing, setImporting] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const drawings = useLoad(loadDrawings);
  const file = useRef<HTMLInputElement>(null);
  const abort = useRef<AbortController | null>(null);
  const { frames } = draft;
  const frame = frames[Math.min(current, frames.length - 1)];
  const blank = frame.every((led) => !led);
  const animated = frames.length > 1;
  const full = frames.length >= MAX_FRAMES;
  const busy = playing !== null || upload !== null;
  // The Ditoo Pro can't say what's in its Custom slots, so the drawings remember it. Whatever changes one here changes the other too.
  const slot = drawings.data?.find((drawing) => drawing.id === draft.id)?.slot ?? null;

  useEffect(() => {
    kept = { draft, history, current, tool, color, mirror, ghost, live };
  });

  // Opening Draw leaves the screen as it is, until something changes.
  const opened = useRef(false);

  useEffect(() => {
    if (opened.current && live && playing === null) {
      sendLive(frame);
    }

    opened.current = true;
  }, [frame, live]);

  // Plays on the canvas itself, each frame as long as the Ditoo Pro would show it. The strip marks which one it is.
  useEffect(() => {
    if (playing === null) {
      return;
    }

    const timer = setTimeout(() => setPlaying((shown) => (shown === null ? null : (shown + 1) % frames.length)), draft.frameMs);
    return () => clearTimeout(timer);
  }, [playing, draft.frameMs, frames.length]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const typing = event.target instanceof HTMLInputElement && event.target.type !== 'range';
      const key = event.key.toLowerCase();

      if (typing || busy || dialog || event.altKey) {
        return;
      }

      if (event.metaKey || event.ctrlKey) {
        if (key === 's') {
          event.preventDefault();
          canSave && saveNow();
        }

        // Windows also has Ctrl+Y to redo.
        if (key === 'z' || key === 'y') {
          event.preventDefault();
          event.shiftKey || key === 'y' ? redo() : undo();
        }

        return;
      }

      const picked = TOOLS.find((item) => item.key === key);

      if (picked) {
        setTool(picked.id);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const edit = (next: Frame[]) => {
    setHistory({ past: [...history.past, frames].slice(-100), future: [] });
    setDraft({ ...draft, frames: next, changed: true });
  };

  const undo = () => {
    const previous = history.past.at(-1);

    if (previous) {
      setHistory({ past: history.past.slice(0, -1), future: [frames, ...history.future] });
      setDraft({ ...draft, frames: previous, changed: true });
      setCurrent(Math.min(current, previous.length - 1));
    }
  };

  // For an alert, which can be pressed after more has changed.
  const latestUndo = useRef(undo);
  latestUndo.current = undo;

  const redo = () => {
    const [next, ...future] = history.future;

    if (next) {
      setHistory({ past: [...history.past, frames], future });
      setDraft({ ...draft, frames: next, changed: true });
      setCurrent(Math.min(current, next.length - 1));
    }
  };

  // A stroke goes on the history once, when it starts.
  const paint = (stretch: number[]) =>
    setDraft((now) => {
      const value = tool === 'eraser' ? 0 : color;
      const cells = mirror ? stretch.flatMap((cell) => [cell, cell + 15 - 2 * (cell % 16)]) : stretch;
      const target = now.frames[current];

      if (cells.every((at) => target[at] === value)) {
        return now;
      }

      const next = target.slice();
      cells.forEach((at) => (next[at] = value));
      return { ...now, frames: now.frames.map((item, i) => (i === current ? next : item)), changed: true };
    });

  // Gives whether a stroke starts here.
  const press = (cell: number) => {
    if (tool === 'picker') {
      setColor(frame[cell]);
      setPicks(picks + 1);
      setTool('pen');
      return false;
    }

    if (tool === 'fill') {
      edit(frames.map((item, i) => (i === current ? fill(item, cell, color) : item)));
      return false;
    }

    setHistory({ past: [...history.past, frames].slice(-100), future: [] });
    return true;
  };

  const insert = (next: Frame) => {
    edit([...frames.slice(0, current + 1), next, ...frames.slice(current + 1)]);
    setCurrent(current + 1);
  };

  const move = (from: number, to: number) => {
    const next = frames.slice();
    next.splice(to, 0, ...next.splice(from, 1));
    edit(next);
    setCurrent(to);
  };

  const open = (next: Draft) => {
    setPlaying(null);
    setDraft(next);
    setCurrent(0);
    setHistory({ past: [], future: [] });
  };

  // Unsaved changes are only dropped once you say so. A new drawing replaces what's there, and opening a saved one discards it.
  const leave = (action: () => void, replace = false) => (draft.changed ? setLeaving({ action, replace }) : action());
  const replaceWith = (next: Draft, then?: () => void) =>
    leave(() => {
      open(next);
      then?.();
    }, true);

  // Saves over the open drawing, or adds a new one next to it.
  const save = async ({ name = draft.name, asNew = false, quiet = false } = {}) => {
    try {
      let id = asNew ? null : draft.id;
      const added = id === null;

      if (id === null) {
        id = (await createDrawing(name, frames, draft.frameMs)).id;
      } else {
        await updateDrawing(id, { name, frames, frameMs: draft.frameMs });
      }

      // You may have drawn on, or opened another one, while it was saving.
      setDraft((now) => (now.id === draft.id ? { ...now, id, name, changed: now.frames !== frames || now.frameMs !== draft.frameMs } : now));
      drawings.reload();

      if (added && !quiet) {
        showNotice(`Added ${name} to Drawings`);
      }

      return id;
    } catch (e) {
      showError(failure(e));
      return null;
    }
  };

  const rename = async (name: string) => {
    if (draft.id !== null) {
      try {
        await updateDrawing(draft.id, { name });
        drawings.reload();
      } catch (e) {
        showError(failure(e));
        return;
      }
    }

    setDraft((now) => ({ ...now, name }));
    setDialog(null);
  };

  const remove = async () => {
    setDeleting(true);

    try {
      if (slot === null || (await clearSlot(slot))) {
        await deleteDrawing(draft.id!);
        showNotice(`Deleted ${draft.name}`);
        open(newDraft());
        drawings.reload();
        setDialog(null);
      }
    } catch (e) {
      showError(failure(e));
    }

    setDeleting(false);
  };

  const importFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const picked = event.target.files?.[0];
    event.target.value = '';

    if (!picked) {
      return;
    }

    setImporting(true);

    try {
      const picture = await readPicture(picked);
      const name = picked.name.replace(/\.[^.]+$/, '').slice(0, 50) || 'Imported';
      const kept = picture.frames.length;
      replaceWith(
        { id: null, name, frames: picture.frames, frameMs: Math.min(Math.max(picture.frameMs, 20), 5000), changed: true },
        () => picture.total > kept && showNotice(`Kept ${kept} of its ${picture.total} frames`),
      );
    } catch (e) {
      showError(`Couldn't read ${picked.name}: ${failure(e)}`);
    }

    setImporting(false);
  };

  // Short text is one frame, longer text scrolls.
  const createText = (text: string, textColor: number) => {
    const letters = renderText(text, { color: rgbOf(textColor), timeMs: TEXT_PIXEL_MS, maxFrames: MAX_FRAMES });
    const scrolls = letters.length > 1;
    const frameMs = scrolls ? letters[0].timeMs! : newDraft().frameMs;
    // The loop starts with the text in view, so its thumbnail isn't empty.
    const start = scrolls ? Math.round((16 * TEXT_PIXEL_MS) / frameMs) : 0;
    setDialog(null);
    replaceWith({ id: null, name: text, frames: [...letters.slice(start), ...letters.slice(0, start)].map((item) => fromRgb(item.pixels as Uint8Array)), frameMs, changed: true });
  };

  // Shows the drawing, or keeps it in a Custom slot. Progress goes in the button that started it, so nothing moves.
  const send = async (toSlot: number | null, show = true) => {
    const client = ditooClient();

    if (!client) {
      return;
    }

    const controller = new AbortController();
    const pictures = frames.map((item) => ({ pixels: toRgb(item), timeMs: draft.frameMs }));
    const onProgress = ({ sentBytes, totalBytes }: UploadProgress) => setUpload({ slot: toSlot, sent: sentBytes / totalBytes });
    const options = { signal: controller.signal, onProgress };
    abort.current = controller;
    setUpload({ slot: toSlot, sent: 0 });

    try {
      if (toSlot !== null) {
        // Your drawings say which one is in which slot, so it's saved first.
        const id = draft.id === null || draft.changed ? await save({ quiet: true }) : draft.id;

        if (id === null) {
          return;
        }

        const { animation, count } = encodeSlot({ frames, frameMs: draft.frameMs });
        await client.saveSlot(toSlot, animation, options);

        if (slot !== null && slot !== toSlot) {
          await client.clearSlot(slot);
        }

        if (show) {
          await client.showSlot(toSlot);
          updateDitoo({ screen: 'custom', slot: toSlot });
        }

        await updateDrawing(id, { slot: toSlot });

        if (show) {
          showNotice(`Added ${draft.name} to slot ${toSlot + 1}${count < frames.length ? ` with ${count} of its ${frames.length} frames` : ''}`);
        }

        drawings.reload();
        setDialog(null);
      } else {
        // Before it's sent, as you can pick another screen in the meantime.
        leaveScreen();
        await (animated ? client.sendFrames(pictures, options) : client.sendStill(pictures[0].pixels));
      }

      return true;
    } catch (e) {
      if (!controller.signal.aborted) {
        showError(ditooFailure(e));
      }

      refreshDitoo();

      // It may still have the version from before, or half of the new one.
      if (toSlot !== null && toSlot === slot) {
        await updateDrawing(draft.id!, { slot: null }).catch(() => {});
        drawings.reload();
      }
    } finally {
      abort.current = null;
      setUpload(null);
    }
  };

  // A new drawing gets a name first. One in a Custom slot changes there too.
  const canSave = draft.changed && !busy;
  const saveLabel = draft.id === null ? 'Save to Drawings…' : draft.changed ? 'Save Changes' : 'Saved';
  const saveNow = () => (draft.id === null ? setDialog('name') : slot === null ? save() : send(slot, false));

  // Easy to press by accident, so their alerts have Undo. A question first would get in the way.
  const clearFrame = () => {
    edit(frames.map((item, i) => (i === current ? blankFrame() : item)));
    showNotice(`Cleared frame ${current + 1}`, () => latestUndo.current());
  };

  const removeFrame = () => {
    edit(frames.filter((_, i) => i !== current));
    setCurrent(Math.max(0, current - 1));
    showNotice(`Deleted frame ${current + 1}`, () => latestUndo.current());
  };

  // One panel, in the order it has on phones. On wider screens the tools and Send go next to the canvas, and the frames under both.
  return (
    <>
      <Message error={drawings.error} />
      <section aria-label="Editor" className={`${group} md:grid md:grid-cols-[minmax(0,1fr)_17rem] md:grid-rows-[auto_1fr_auto]`}>
        <div className="p-4 md:row-span-2">
          <div className="mb-3 flex items-center gap-3">
            <div className="min-w-0 flex-1 whitespace-nowrap">
              <button type="button" title="Rename" className="flex max-w-full items-center gap-1 text-left transition-opacity hover:opacity-70" onClick={() => setDialog('rename')}>
                <span className="truncate text-body font-bold tracking-tight sm:text-title-2">{draft.name}</span>
                <span
                  title="Unsaved changes"
                  aria-hidden="true"
                  className={`mt-0.5 size-2 shrink-0 self-start rounded-full bg-warning transition-opacity sm:mt-1 ${draft.changed ? '' : 'invisible opacity-0'}`}
                />
                <PencilSimpleIcon weight="bold" className="size-4 shrink-0 text-muted" aria-hidden="true" />
              </button>
              <p className="sr-only">{draft.changed ? 'Unsaved' : draft.id !== null ? 'Saved' : 'New drawing'}</p>
            </div>
            <div className="-mr-2 flex items-center gap-0.5">
              <button
                type="button"
                title="Mirror"
                aria-label="Mirror"
                aria-pressed={mirror}
                disabled={busy}
                className={`${iconButton} aria-pressed:bg-accent/10 aria-pressed:text-accent`}
                onClick={() => setMirror(!mirror)}
              >
                <FlipHorizontalIcon weight="fill" className="size-5" aria-hidden="true" />
              </button>
              <button
                type="button"
                title="Ghost frame"
                aria-label="Ghost frame"
                aria-pressed={ghost}
                disabled={busy}
                className={`${iconButton} aria-pressed:bg-accent/10 aria-pressed:text-accent`}
                onClick={() => setGhost(!ghost)}
              >
                <GhostIcon weight="fill" className="size-5" aria-hidden="true" />
              </button>
              <button type="button" title="Undo" className={iconButton} aria-label="Undo" disabled={!history.past.length || busy} onClick={undo}>
                <ArrowUUpLeftIcon weight="bold" className="size-5" aria-hidden="true" />
              </button>
              <button type="button" title="Redo" className={iconButton} aria-label="Redo" disabled={!history.future.length || busy} onClick={redo}>
                <ArrowUUpRightIcon weight="bold" className="size-5" aria-hidden="true" />
              </button>
            </div>
          </div>
          <Canvas
            pixels={playing === null ? frame : frames[playing]}
            ghost={ghost && playing === null && current > 0 ? frames[current - 1] : null}
            label={`${draft.name}, frame ${(playing ?? current) + 1}`}
            disabled={busy}
            onPress={press}
            onStroke={paint}
          />
        </div>

        <div className="flex flex-col gap-4 px-4 pb-4 md:border-l md:border-line md:pt-4">
          <ToolPicker value={tool} disabled={busy} onChange={setTool} />
          <ColorPicker label="Colour" colors={PALETTE} value={color} picks={picks} disabled={busy || tool === 'eraser' || tool === 'picker'} onChange={setColor} />
        </div>

        <div role="group" aria-label="Frames" className="flex flex-wrap items-center border-t border-line px-4 pt-3 pb-4 md:col-span-2 md:row-start-3">
          <button
            type="button"
            title={playing === null ? 'Play' : 'Stop'}
            className={`${iconButton} -ml-2`}
            aria-label={playing === null ? 'Play' : 'Stop'}
            disabled={!animated || upload !== null}
            onClick={() => setPlaying(playing === null ? current : null)}
          >
            {playing === null ? <PlayIcon weight="fill" className="size-5" aria-hidden="true" /> : <StopIcon weight="fill" className="size-5" aria-hidden="true" />}
          </button>
          <span className="mr-1 ml-1 min-w-15 text-subheadline font-semibold tabular-nums sm:mr-2 sm:min-w-28">
            <span className="max-sm:hidden">Frame</span> {(playing ?? current) + 1} of {frames.length}
          </span>
          <select
            title="Time per frame"
            aria-label="Time per frame"
            className={`${inlineSelect} disabled:opacity-40`}
            value={draft.frameMs}
            disabled={!animated || upload !== null}
            onChange={(event) => setDraft({ ...draft, frameMs: Number(event.target.value), changed: true })}
          >
            {/* Text or an imported GIF can have another one. */}
            {[...new Set([...FRAME_TIMES, draft.frameMs])]
              .sort((a, b) => a - b)
              .map((ms) => (
                <option key={ms} value={ms}>
                  {ms} ms
                </option>
              ))}
          </select>
          <div className="-mr-2 ml-auto flex items-center gap-0.5">
            <button type="button" title={full ? FULL : 'Duplicate frame'} className={iconButton} aria-label="Duplicate frame" disabled={busy || full} onClick={() => insert(frame.slice())}>
              <CopyIcon weight="fill" className="size-5" aria-hidden="true" />
            </button>
            <button type="button" title="Clear frame" className={iconButton} aria-label="Clear frame" disabled={busy || blank} onClick={clearFrame}>
              <BroomIcon weight="fill" className="size-5" aria-hidden="true" />
            </button>
            <button type="button" title="Delete frame" className={iconButton} aria-label="Delete frame" disabled={busy || !animated} onClick={removeFrame}>
              <TrashIcon weight="fill" className="size-5" aria-hidden="true" />
            </button>
          </div>
          <div className="w-full pt-2">
            <FrameStrip frames={frames} current={playing ?? current} disabled={busy} full={full ? FULL : undefined} onPick={setCurrent} onAdd={() => insert(blankFrame())} onMove={move} />
          </div>
        </div>

        <div className="border-t border-line md:col-start-2 md:row-start-2 md:border-l">
          <div className="flex gap-2 px-4 pt-4">
            <SendButton
              label="Send to Ditoo Pro"
              frames={frames.length}
              sent={upload?.slot === null ? upload.sent : null}
              disabled={playing !== null || (upload !== null && upload.slot !== null)}
              onSend={() => send(null)}
              onCancel={() => abort.current?.abort()}
            />
            {/* Makes room for Cancel. */}
            {!(animated && upload?.slot === null) && (
              <button
                type="button"
                title="Live drawing"
                aria-label="Live drawing"
                aria-pressed={live}
                disabled={busy}
                className="flex w-12 shrink-0 items-center justify-center rounded-full bg-fill ring-accent transition duration-200 ease-out ring-inset hover:opacity-80 disabled:pointer-events-none disabled:opacity-40 aria-pressed:bg-accent/10 aria-pressed:text-accent aria-pressed:ring-2"
                onClick={() => setLive(!live)}
              >
                <ScreencastIcon weight="fill" className="size-5" aria-hidden="true" />
              </button>
            )}
          </div>
          <div className="flex px-4 pt-2 pb-4">
            <button type="button" className={wideSecondaryButton} disabled={!canSave} onClick={saveNow}>
              {upload && upload.slot !== null && dialog !== 'slot' ? `Saving ${Math.round(upload.sent * 100)}%` : saveLabel}
            </button>
          </div>
          <div className="divide-y divide-line border-t border-line">
            {draft.id !== null && <Row label="Save as New Drawing…" disabled={busy} onClick={() => setDialog('name')} />}
            <Row label="Add to Custom Screen…" disabled={busy} onClick={() => setDialog('slot')} />
            <Row label="Export…" disabled={busy} onClick={() => setDialog('export')} />
            {draft.id !== null && <Row label="Delete Drawing" danger disabled={busy} onClick={() => setDialog('delete')} />}
          </div>
        </div>
      </section>

      <div className="mt-6 mb-2 flex items-center gap-1 pl-1">
        <h2 className={`${sectionTitle} flex-1`}>Drawings</h2>
        <button type="button" title="Import an image or GIF" className={rowButton} disabled={importing || upload !== null} onClick={() => file.current?.click()}>
          {importing ? 'Importing…' : 'Import'}
        </button>
        <NewMenu disabled={upload !== null} onBlank={() => replaceWith(newDraft())} onText={() => setDialog('text')} />
      </div>
      {drawings.data && (
        <DrawingGrid
          drawings={drawings.data}
          current={draft.id}
          disabled={upload !== null}
          onPick={({ id, name, frames, frame_ms }) => leave(() => open({ id, name, frames, frameMs: frame_ms, changed: false }))}
        />
      )}
      <input ref={file} type="file" accept="image/*" className="hidden" onChange={importFile} />

      <TextDialog
        open={dialog === 'name' || dialog === 'rename'}
        title={dialog === 'rename' ? 'Rename Drawing' : draft.id === null ? 'Save Drawing' : 'Save as New Drawing'}
        label="Name"
        value={draft.name === 'Untitled' ? '' : dialog === 'name' && draft.id !== null ? `${draft.name.slice(0, 45)} copy` : draft.name}
        onClose={() => setDialog(null)}
        onSave={async (name) => {
          if (dialog === 'rename') {
            await rename(name);
          } else if ((await save({ name, asNew: true })) !== null) {
            setDialog(null);
          }
        }}
      />

      <PixelTextDialog open={dialog === 'text'} colors={PALETTE} color={color} onCreate={createText} onClose={() => setDialog(null)} />
      <SlotDialog
        open={dialog === 'slot'}
        name={draft.name}
        frames={frames.length}
        current={slot}
        sent={upload && upload.slot !== null ? upload.sent : null}
        drawings={drawings.data ?? []}
        onAdd={(toSlot) => void send(toSlot)}
        onClose={() => setDialog(null)}
      />
      <ExportDialog open={dialog === 'export'} name={draft.name} picture={{ frames, frameMs: draft.frameMs }} current={current} onClose={() => setDialog(null)} />
      <ConfirmDialog open={dialog === 'delete'} title={`Delete ${draft.name}?`} confirm="Delete" busy={deleting} onClose={() => setDialog(null)} onConfirm={remove}>
        It's removed from your drawings{slot !== null && ` and from Custom slot ${slot + 1}`}. This can't be undone.
      </ConfirmDialog>
      <ConfirmDialog
        open={leaving !== null}
        title={leaving?.replace ? `Replace ${draft.name}?` : `Discard changes to ${draft.name}?`}
        confirm={leaving?.replace ? 'Replace' : 'Discard'}
        onClose={() => setLeaving(null)}
        onConfirm={() => {
          leaving?.action();
          setLeaving(null);
        }}
      >
        {leaving?.replace ? (draft.id === null ? "It isn't saved to your drawings." : "Its changes aren't saved to your drawings.") : "They aren't saved to your drawings."}
      </ConfirmDialog>
    </>
  );
}