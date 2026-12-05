import type { ComponentType } from 'react';
import type { DemoId } from './catalog';

export type { DemoId } from './catalog';

/** Lane that owns a demo's implementation, registry and meta files. */
export type DemoLane = 'three' | 'ml' | 'or' | 'viz';

/**
 * Props every demo component receives. Embeds in Markdown pass string
 * attributes from `::demo{id="x" preset="y" foo="bar"}` through `params`.
 */
export interface DemoProps {
  /** `embed` = inside an article (compact, ~420px tall max); `full` = the `/lab/<id>` page. */
  mode: 'embed' | 'full';
  /** Optional named preset understood by the demo (e.g. `rosenbrock`). */
  preset?: string;
  /** Any other directive attributes, verbatim. */
  params?: Readonly<Record<string, string>>;
}

/** Lazy loader for a demo component; MUST be a dynamic `import()` so it code-splits. */
export type DemoLoader = () => Promise<{ default: ComponentType<DemoProps> }>;

export interface DemoReference {
  title: string;
  url: string;
}

/**
 * Plain-data metadata a lane adds for its demos (serializable; safe to import
 * from server components). Shown on `/lab/<id>`.
 */
export interface DemoMeta {
  /** 1–3 short paragraphs explaining what the demo shows and how it works. */
  about?: string[];
  /** Keyboard / pointer instructions. */
  howTo?: string[];
  /** Real, verifiable references only. */
  references?: DemoReference[];
  /** Site-relative path (no basePath) to a static poster image used as the fallback. */
  poster?: string;
}
