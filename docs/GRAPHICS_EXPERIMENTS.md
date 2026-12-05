# Optional graphics experiments

WebGPU, WebXR, and the Gaussian-splat gallery are not on the home page, and the home page does not import them.

They live at `/experiments`. Set `NEXT_PUBLIC_GRAPHICS_EXPERIMENTS=1` at build time to mount the islands. Any other value, including unset, leaves that page as static text. The heavy modules are lazy islands, so they download only after the flag is on and the section is on screen.

Each experiment keeps its own static fallback:

| Experiment | Fallback |
| --- | --- |
| WebGPU renderer | Static message when `navigator.gpu` or the adapter is missing. Shader setup waits for idle time and the component prints device limits. |
| Gaussian splat gallery | Nothing downloads until the visitor opts in. Devices reporting under 4 GB of memory are told the gallery is unavailable. |
| WebXR | The button is consent-gated. Keyboard and pointer navigation on the rest of the page do not enter a session. |

These modules are not imported by the project explorer or by article pages.
