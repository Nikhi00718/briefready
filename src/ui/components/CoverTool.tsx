// Cover faces, names or anything private on a screenshot before the brief is made (docs/MEDIA.md).
// Drag over an area, or use the button for the chat's top bar. Saving blacks the areas out on the stored
// image for good and removes the words under them, so they never reach the brief.
import { useEffect, useRef, useState } from 'react';
import { withoutCovered } from '../../engine';
import { coverImage, type Box } from '../media';
import { Modal, useToast } from '../util';
import type { MediaItem } from './MediaInputs';

export function CoverTool({ item, onDone, onClose }: { item: MediaItem; onDone: (m: MediaItem) => void; onClose: () => void }) {
  const toast = useToast();
  const W = item.source.width ?? 1;
  const H = item.source.height ?? 1;
  const [url, setUrl] = useState('');
  const [boxes, setBoxes] = useState<Box[]>([]);
  const [drag, setDrag] = useState<Box | null>(null);
  const [busy, setBusy] = useState(false);
  const from = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    const u = URL.createObjectURL(item.blob);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [item.blob]);

  const at = (e: React.PointerEvent) => {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: Math.min(W, Math.max(0, ((e.clientX - r.left) / r.width) * W)), y: Math.min(H, Math.max(0, ((e.clientY - r.top) / r.height) * H)) };
  };
  const rect = (a: { x: number; y: number }, b: { x: number; y: number }): Box => ({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) });

  async function save() {
    setBusy(true);
    try {
      const blob = await coverImage(item.blob, boxes, W);
      onDone({ source: { ...withoutCovered(item.source, boxes), redacted: (item.source.redacted ?? 0) + boxes.length }, blob });
      toast('Covered. The words under it are out of the brief too.');
      onClose();
    } catch {
      toast('The image could not be changed.');
      setBusy(false);
    }
  }

  return (
    <Modal title={`Cover parts of ${item.source.name.toLowerCase()}`} onClose={onClose}>
      <p className="small">Drag over a face, a name or anything private. Once you save, it cannot be uncovered.</p>
      <div className="cover-frame">
        <div
          className="shot-inner cover-area"
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            from.current = at(e);
          }}
          onPointerMove={(e) => from.current && setDrag(rect(from.current, at(e)))}
          onPointerUp={(e) => {
            const b = from.current && rect(from.current, at(e));
            from.current = null;
            setDrag(null);
            if (b && b.w > W * 0.01 && b.h > H * 0.005) setBoxes((x) => [...x, b]);
          }}
          onPointerCancel={() => {
            from.current = null;
            setDrag(null);
          }}
        >
          {url && <img src={url} alt={item.source.name} draggable={false} />}
          {[...boxes, ...(drag ? [drag] : [])].map((b, i) => (
            <span key={i} className="cover-box" style={{ left: `${(b.x / W) * 100}%`, top: `${(b.y / H) * 100}%`, width: `${(b.w / W) * 100}%`, height: `${(b.h / H) * 100}%` }} />
          ))}
        </div>
      </div>
      <div className="row mt" style={{ gap: '0.5rem', flexWrap: 'wrap' }}>
        <button type="button" className="btn sm" onClick={() => setBoxes((x) => [...x, { x: 0, y: 0, w: W, h: H * 0.1 }])}>
          Cover the top bar (name and photo)
        </button>
        <button type="button" className="btn sm ghost" disabled={!boxes.length} onClick={() => setBoxes((x) => x.slice(0, -1))}>
          Undo
        </button>
        <span className="grow" />
        <button type="button" className="btn primary" disabled={!boxes.length || busy} onClick={save}>
          Save covered image
        </button>
      </div>
    </Modal>
  );
}
