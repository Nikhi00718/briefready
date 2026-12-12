// A receipt you can hear or see (docs/MEDIA.md): a quote from a voice note plays that moment; a quote
// from a screenshot shows the image with the words outlined.
import { useState } from 'react';
import { clock, receiptOf, type Brief, type SourceReceipt, type Span } from '../../engine';
import { loadMedia } from '../../storage/media';
import { Modal, useToast } from '../util';

export function MediaReceipt({ brief, span }: { brief: Brief; span: Span }) {
  const toast = useToast();
  const [shot, setShot] = useState<{ url: string; scale: number } | null>(null);
  const found = receiptOf(brief, span);
  if (found.kind === 'text') return null;
  const r: Exclude<SourceReceipt, { kind: 'text' }> = found;

  async function open() {
    const blob = await loadMedia(brief.id, r.source.id);
    if (!blob) {
      toast(`${r.source.name} is not stored in this browser.`);
      return;
    }
    const url = URL.createObjectURL(blob);
    if (r.kind === 'audio') {
      const audio = new Audio(url);
      // Play a little before and after the words, then stop.
      audio.currentTime = Math.max(0, r.t0 - 0.4);
      await audio.play().catch(() => toast('The voice note could not be played here.'));
      const stopAt = r.t1 + 0.6;
      const timer = window.setInterval(() => {
        if (audio.currentTime >= stopAt || audio.ended) {
          audio.pause();
          window.clearInterval(timer);
          URL.revokeObjectURL(url);
        }
      }, 100);
    } else {
      const img = new Image();
      img.onload = () => {
        setShot({ url, scale: img.naturalWidth / (r.source.width ?? img.naturalWidth) });
        // Tall screenshots scroll: bring the outlined words into view.
        setTimeout(() => document.querySelector('.shot-box')?.scrollIntoView({ block: 'center' }), 60);
      };
      img.src = url;
    }
  }

  return (
    <>
      <button type="button" className="btn sm ghost media-receipt" onClick={open}>
        {r.kind === 'audio' ? `▶ ${clock(r.t0)} in ${r.source.name.toLowerCase()}` : `See it on ${r.source.name.toLowerCase()}`}
      </button>
      {shot && r.kind === 'image' && (
        <Modal
          title={r.source.name}
          onClose={() => {
            URL.revokeObjectURL(shot.url);
            setShot(null);
          }}
        >
          <div className="shot-receipt">
            {/* Boxes are placed relative to the whole image, not the scrolling frame. */}
            <div className="shot-inner">
              <img src={shot.url} alt={`${r.source.name}, personal details covered`} />
              {r.boxes.map((b, i) => (
                <span
                  key={i}
                  className="shot-box"
                  style={{ left: `${(b.x / (r.source.width ?? 1)) * 100}%`, top: `${(b.y / (r.source.height ?? 1)) * 100}%`, width: `${(b.w / (r.source.width ?? 1)) * 100}%`, height: `${(b.h / (r.source.height ?? 1)) * 100}%` }}
                />
              ))}
            </div>
          </div>
          <p className="tiny muted mt">The words behind this requirement are outlined. Personal details were covered before the image was kept.</p>
        </Modal>
      )}
    </>
  );
}
