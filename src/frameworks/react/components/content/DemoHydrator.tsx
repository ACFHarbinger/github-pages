'use client';

import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import DemoEmbed from '@/src/demos/DemoEmbed';
import { isDemoId } from '@/src/demos/catalog';

/** One `::demo{}` slot found in the rendered article HTML. */
interface DemoTarget {
  key: string;
  host: HTMLElement;
  id: string;
  preset?: string;
  params?: Record<string, string>;
  staticFallback: HTMLElement | null;
}

export interface DemoHydratorProps {
  /** DOM id of the element holding the rendered article HTML. */
  containerId: string;
}

/** Parses `data-demo-params` (a JSON object of strings); bad input yields `undefined`. */
export function parseDemoParams(raw: string | undefined): Record<string, string> | undefined {
  if (!raw) return undefined;
  try {
    const value: unknown = JSON.parse(raw);
    if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) if (typeof v === 'string') out[k] = v;
    return out;
  } catch {
    return undefined;
  }
}

/**
 * Progressive enhancement for demo embeds. The renderer emits
 * `div[data-demo-slot]` placeholders holding a static fallback (title,
 * summary, link to `/lab/<id>`). After hydration this component finds them,
 * hides the static fallback and portals a `DemoEmbed` into each slot;
 * `DemoEmbed` lazy-loads the interactive demo when it nears the viewport.
 * Unmounting restores the static markup.
 */
export default function DemoHydrator({ containerId }: DemoHydratorProps) {
  const [targets, setTargets] = useState<DemoTarget[]>([]);

  useEffect(() => {
    const root = document.getElementById(containerId);
    if (!root) return undefined;
    const found: DemoTarget[] = [];
    root.querySelectorAll<HTMLElement>('[data-demo-slot]').forEach((slot, index) => {
      const id = slot.dataset.demoId;
      if (!id || !isDemoId(id)) return;
      const staticFallback = slot.querySelector<HTMLElement>('.demo-embed--static');
      const host = document.createElement('div');
      host.className = 'demo-slot__live';
      slot.appendChild(host);
      if (staticFallback) staticFallback.hidden = true;
      found.push({
        key: slot.id || `${id}-${index}`,
        host,
        id,
        preset: slot.dataset.demoPreset || undefined,
        params: parseDemoParams(slot.dataset.demoParams),
        staticFallback,
      });
    });
    setTargets(found);
    return () => {
      for (const target of found) {
        target.host.remove();
        if (target.staticFallback) target.staticFallback.hidden = false;
      }
      setTargets([]);
    };
  }, [containerId]);

  return (
    <>
      {targets.map((target) =>
        createPortal(<DemoEmbed id={target.id} mode="embed" preset={target.preset} params={target.params} />, target.host, target.key),
      )}
    </>
  );
}
