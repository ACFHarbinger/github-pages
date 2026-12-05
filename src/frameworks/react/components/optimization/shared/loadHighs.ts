import type { Highs, InitOptions } from 'highs';
import { withBasePath } from '@/src/utils/basePath';

/**
 * Runtime loader for the HiGHS WebAssembly solver (npm `highs`, MIT).
 *
 * Why not `import('highs')`? Its ESM build contains `import("node:module")`,
 * which Next 14's client webpack rejects (UnhandledSchemeError), and the CJS
 * build `require`s `node:fs`. Rather than change the shared Next config, the
 * prebuilt browser script and `.wasm` are vendored, byte-for-byte, under
 * `public/wasm/highs/` (with the upstream LICENSE) and loaded on demand with a
 * same-origin `<script>` tag. Nothing is fetched until a caller asks for the
 * solver, so no page pays for the ~4 MB binary (~1.35 MB gzipped) up front.
 *
 * `test/unit/simulations/optimization/cplexHighs.test.ts` checks that the
 * vendored files still match `node_modules/highs`; after upgrading the package,
 * re-copy `build/highs.js`, `build/highs.wasm` and `LICENSE`.
 */

export const HIGHS_VERSION = '1.16.0';
/** Site-relative directory (no basePath) holding `highs.js`, `highs.wasm` and `LICENSE`. */
export const HIGHS_ASSET_DIR = '/wasm/highs';
export const HIGHS_LICENSE_URL = `${HIGHS_ASSET_DIR}/LICENSE`;
/** Upstream sources, for license / attribution notes in the UI. */
export const HIGHS_PROJECT_URL = 'https://highs.dev/';
export const HIGHS_JS_URL = 'https://github.com/lovasoa/highs-js';

export type { Highs };
type HighsFactory = (options?: InitOptions) => Promise<Highs>;

const SCRIPT_ATTR = 'data-highs-loader';
let pending: Promise<Highs> | null = null;

function injectScript(src: string, timeoutMs: number): Promise<HighsFactory> {
  return new Promise<HighsFactory>((resolve, reject) => {
    const read = () => {
      const factory = (window as unknown as { Module?: unknown }).Module;
      if (typeof factory === 'function') resolve(factory as HighsFactory);
      else reject(new Error('The solver script loaded but did not expose a loader.'));
    };
    const existing = document.querySelector<HTMLScriptElement>(`script[${SCRIPT_ATTR}]`);
    if (existing?.dataset.loaded === 'true') {
      read();
      return;
    }
    const script = existing ?? document.createElement('script');
    const timer = window.setTimeout(() => {
      cleanup();
      reject(new Error('Timed out loading the solver script.'));
    }, timeoutMs);
    const onLoad = () => {
      cleanup();
      script.dataset.loaded = 'true';
      read();
    };
    const onError = () => {
      cleanup();
      script.remove();
      reject(new Error('Could not download the solver script.'));
    };
    function cleanup() {
      window.clearTimeout(timer);
      script.removeEventListener('load', onLoad);
      script.removeEventListener('error', onError);
    }
    script.addEventListener('load', onLoad);
    script.addEventListener('error', onError);
    if (!existing) {
      script.async = true;
      script.src = src;
      script.setAttribute(SCRIPT_ATTR, HIGHS_VERSION);
      document.head.appendChild(script);
    }
  });
}

/**
 * Load (once per page) and initialise HiGHS in the browser. Call it only after
 * user intent (e.g. a "Load solver" button), never during render. Rejects with
 * a readable `Error` on download failure, timeout, or WASM instantiation
 * failure; a later call retries. Browser-only: throws outside a DOM.
 *
 * ```ts
 * const highs = await loadHighs();
 * const result = highs.solve(toCplexLp(model)); // CPLEX LP format string
 * ```
 */
export function loadHighs(options: { timeoutMs?: number } = {}): Promise<Highs> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.reject(new Error('The WASM solver only runs in the browser.'));
  }
  if (!pending) {
    const dir = withBasePath(HIGHS_ASSET_DIR);
    pending = injectScript(`${dir}/highs.js`, options.timeoutMs ?? 30_000)
      .then((factory) => factory({ locateFile: (file: string) => `${dir}/${file}` }))
      .catch((error: unknown) => {
        pending = null;
        throw error instanceof Error ? error : new Error(String(error));
      });
  }
  return pending;
}

/** Test hook: forget the cached instance so the next call reloads. */
export function resetHighsLoaderForTests(): void {
  pending = null;
}
