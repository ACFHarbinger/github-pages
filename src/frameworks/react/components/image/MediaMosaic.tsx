import { ImageOff } from 'lucide-react';
import { withBasePath } from '@/src/utils/basePath';

export interface MediaMosaicItem {
  /** Path under `public/` (without the basePath). Omit until the file exists. */
  src?: string;
  alt: string;
  label: string;
}

/*
 * The three images these tiles were written for were never committed to
 * public/images (Ella-Purnell-Jinx-Arcane-League-of-Legends.webp,
 * maxresdefault.jpg, knowledge_graph.png), so they rendered as broken images.
 * Until the author adds them, each tile shows a labelled placeholder. To restore
 * one, add the file and set `src` to e.g. '/images/knowledge_graph.png'.
 */
export const MEDIA_MOSAIC_ITEMS: MediaMosaicItem[] = [
  { alt: 'Jinx from Arcane', label: 'Animation' },
  { alt: 'A cinematic still', label: 'Film' },
  { alt: 'A knowledge graph visualization', label: 'Visual thinking' },
];

export default function MediaMosaic({ items = MEDIA_MOSAIC_ITEMS }: { items?: MediaMosaicItem[] }) {
  return (
    <section aria-labelledby="media-mosaic-title">
      <h2 id="media-mosaic-title" className="mb-4 font-bold text-slate-900 dark:text-white">
        Visual references
      </h2>
      <div className="grid grid-cols-3 gap-2">
        {items.map((item) => (
          <figure
            key={item.label}
            className="group relative aspect-square overflow-hidden rounded-xl bg-slate-200 dark:bg-slate-800"
          >
            {item.src ? (
              // eslint-disable-next-line @next/next/no-img-element -- static export, no image optimizer
              <img
                src={withBasePath(item.src)}
                alt={item.alt}
                loading="lazy"
                className="h-full w-full object-cover transition duration-500 group-hover:scale-110 motion-reduce:transition-none motion-reduce:group-hover:scale-100"
              />
            ) : (
              <div
                className="flex h-full w-full items-center justify-center bg-gradient-to-br from-slate-200 to-slate-300 text-slate-500 dark:from-slate-800 dark:to-slate-900 dark:text-slate-400"
                data-testid="media-mosaic-placeholder"
              >
                <ImageOff size={28} aria-hidden="true" />
                <span className="sr-only">Image not available yet</span>
              </div>
            )}
            <figcaption className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 p-2 text-[.65rem] font-bold text-white">
              {item.label}
            </figcaption>
          </figure>
        ))}
      </div>
    </section>
  );
}
