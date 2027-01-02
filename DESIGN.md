# Design

Visual system for Aetheris.
Every value here is the source of truth for `src/app/globals.css`; change it here first, then in the tokens.

## Theme

Single dark theme, locked at the root (`<html class="dark">`, `color-scheme: dark`).
Scene: an analyst at 2am in a dim SOC, three monitors, one of them Aetheris, reading for state changes for hours.
Light mode is not offered; a light surface in that room is glare.

Color strategy: **Restrained**.
Tinted graphite neutrals carry 95% of the surface.
One accent (amber) appears only on primary actions, current selection, and "system is acting" states.
Red, green, and amber-as-warning are semantic and never decorative.

## Color

All tokens in OKLCH.
Neutrals carry a 0.006 chroma toward hue 250 (cool, not blue).

| Token | Value | Use |
| --- | --- | --- |
| `--bg` | `oklch(0.16 0.006 250)` | Page background |
| `--surface` | `oklch(0.20 0.006 250)` | Panels, cards, sidebar |
| `--surface-2` | `oklch(0.24 0.006 250)` | Hover rows, raised controls, inputs |
| `--surface-3` | `oklch(0.28 0.006 250)` | Active/pressed, selected rows |
| `--border` | `oklch(1 0 0 / 0.08)` | Hairlines, panel edges |
| `--border-strong` | `oklch(1 0 0 / 0.14)` | Focused inputs, control outlines |
| `--ink` | `oklch(0.93 0.004 250)` | Primary text (13.9:1 on bg) |
| `--ink-muted` | `oklch(0.70 0.008 250)` | Secondary text (6.5:1 on bg, 5.2:1 on surface-2) |
| `--ink-subtle` | `oklch(0.60 0.008 250)` | Tertiary text, placeholders (4.6:1 on bg) |
| `--accent` | `oklch(0.80 0.15 75)` | Primary action, selection, "acting" state |
| `--accent-hover` | `oklch(0.84 0.15 75)` | Primary action hover |
| `--accent-ink` | `oklch(0.20 0.03 75)` | Text on accent |
| `--accent-soft` | `oklch(0.80 0.15 75 / 0.12)` | Accent tint backgrounds |
| `--danger` | `oklch(0.66 0.20 25)` | Critical/high threat, destructive actions |
| `--danger-soft` | `oklch(0.66 0.20 25 / 0.12)` | Danger tint backgrounds |
| `--success` | `oklch(0.76 0.15 150)` | Healthy, resolved, online |
| `--success-soft` | `oklch(0.76 0.15 150 / 0.12)` | Success tint backgrounds |
| `--ring` | `oklch(0.80 0.15 75 / 0.6)` | Focus-visible ring |

Semantic vocabulary for threat/state UI:

- Severity: CRITICAL = danger filled, HIGH = danger text, MEDIUM = accent text, LOW = ink-muted. Always paired with the label.
- Node status: healthy = success, warning = accent, compromised = danger, isolated = ink-muted with dashed border, redirected = accent (the lure is working).
- Lifecycle/progress (twins, operations): running = accent, success = success, failed = danger, pending = ink-subtle.

Chart palette (ordered): `--accent`, `--ink-muted`, `--danger`, `--success`, `--ink-subtle`.
Area fills use the line color at 0.12 alpha.

Shadows are not used for elevation on dark surfaces; a `--border` hairline plus a surface step does the job.
The only shadow is on floating layers (popover, dialog): `0 8px 24px oklch(0 0 0 / 0.5)`.

## Typography

| Role | Family | Notes |
| --- | --- | --- |
| UI and body | Geist (`--font-sans`) | Everything in the dashboard, marketing body, buttons, labels |
| Data | Geist Mono (`--font-mono`) | IPs, IDs, timestamps, metrics, code, logs. `tabular-nums` always |
| Marketing display | Bricolage Grotesque (`--font-display`) | Landing/architecture/sandbox/pricing h1 and h2 only. Never in the dashboard |

Product scale (fixed rem, ratio ~1.2):

- `text-xs` 12px / 16px: table meta, timestamps
- `text-sm` 13px / 20px: default UI text, table cells, labels
- `text-base` 15px / 24px: body prose, form inputs
- `text-lg` 18px / 26px: panel titles
- `text-xl` 22px / 28px: page titles
- `text-2xl` 28px / 34px: stat values (mono)

Marketing scale:

- h1: `clamp(2.5rem, 5.5vw, 4.5rem)`, weight 600, letter-spacing -0.02em, line-height 1.02, `text-wrap: balance`
- h2: `clamp(1.75rem, 3.2vw, 2.5rem)`, weight 600, letter-spacing -0.015em, line-height 1.1
- body: 17px / 1.6, max 62ch, color `--ink-muted` for supporting copy

Weights: 400 body, 500 labels and buttons, 600 headings. Nothing heavier.
No uppercase tracked labels except table column headers (12px, weight 500, `--ink-subtle`, letter-spacing 0.02em).

## Shape

- Controls (buttons, inputs, selects, badges): 6px
- Panels, cards, popovers, dialogs: 10px
- Avatars and icon tiles: 6px (rounded square, never circle)
- No pills anywhere.

## Spacing and Layout

4px base grid.

- Dashboard shell: sidebar 240px (collapsible to 56px icon rail), top bar 52px, content padding 24px, panel gap 16px.
  The "Simulation" group comes last and is folded until the user opens it or is on one of its pages.
- Panel padding: 16px; dense tables and feeds: 12px rows.
- Marketing: container `max-w-[1200px]`, section padding `clamp(4rem, 8vw, 7rem)`, side gutter 24px.
- Body prose max 65ch.

Z-index scale: `--z-dropdown: 10; --z-sticky: 20; --z-overlay: 30; --z-modal: 40; --z-toast: 50; --z-tooltip: 60`.

## Components

Built on shadcn/ui (base-nova style, `@base-ui/react`) with tokens overridden; never shipped in default state.

- `Button`: variants `primary` (accent fill, accent-ink text), `secondary` (surface-2 fill, border), `ghost`, `danger` (danger fill only for confirmed destructive actions, otherwise danger outline). Sizes `sm` 28px, `md` 32px, `lg` 40px (marketing only). Icon-only buttons require `aria-label`.
- `Panel`: `surface` fill, `border` hairline, 10px radius. Optional `PanelHeader` (title 13px/500 + right slot) and `PanelBody`. No corner brackets, no glow, no scanline.
- `StatBlock`: label (13px muted) above value (mono 28px) with optional delta and inline sparkline. Not a card; sits in a `Panel` grid divided by hairlines.
- `SeverityBadge` / `StatusBadge`: 6px radius, tint background, 12px/500 label. Dot only when it encodes live state (one per component max).
- `EmptyState`: icon tile, one-line title, one-line hint, optional primary action.
- `Skeleton`: shape-matched blocks, 4px radius, `surface-2` shimmer disabled under reduced motion.
- Forms: label above input, helper below, error below in `--danger`, `autocomplete` and `name` on every input.
- Tables: sticky header, 12px uppercase column headers, mono numerics right-aligned, hover row `surface-2`, selected row `surface-3`.
  Below `md`, hide secondary columns and fold the one that matters under the first cell instead of scrolling sideways.
- Feeds/logs: mono 12px, timestamp column fixed width, newest at the bottom with auto-scroll that pauses when the user scrolls up.
- Command palette (`⌘K`): navigation across all dashboard routes plus actions (run vector, force handoff).

Icons: Phosphor (`@phosphor-icons/react`), weight `regular` at 16px in UI, `duotone` at 20px in empty states. One family; no hand-drawn SVG icons.

## Motion

Product: 150ms hover, 200ms state change, 250ms panel/drawer. Easing `cubic-bezier(0.16, 1, 0.3, 1)`. Animate `transform`, `opacity`, `background-color`, `border-color` only; never `transition: all`. No page-load choreography in the dashboard; content renders immediately, live rows fade in over 200ms and travel at most 4px.

Product micro-interactions, each tied to a state change:

- Numbers (`CountUp`): integers roll to their new value over 400ms. The first value renders immediately.
- Sidebar selection: one marker slides to the current route in 250ms.
- Map session marker: a dot per active threat travels from the edge to its target, then into the twin once redirected. Danger before the redirect, amber after.
- Map node: one outline ring expands once when a node changes state.
- Reasoning rail: the connector fills green as each phase completes.
- Buttons compress to 97% while pressed. A trailing icon on a large button moves 2px on hover.

The dashboard home is a 3D model of the customer's network: three places (internet edge, office, cloud) with their decoys on them, baked by `scripts/network-scene.py`.
Solid means reporting, a dashed outline means offline or not started, amber lights mean someone connected, red lights mean someone logged in.
Every state is also a text badge in the list beside it, and every action in the model also exists in HTML, so the model is hidden from assistive tech and left out without WebGL.
The heading is one sentence with the most urgent state.
The camera moves in (600ms) only when the user picks a decoy, and a frame is drawn only when something changes.

Session replay shows recorded events one by one, with gaps held between 0.2 and 1.5 seconds.

Dashboard code imports GSAP from `src/lib/gsap-core.ts`, marketing code from `src/lib/gsap.ts`, so the scroll and text plugins stay out of the dashboard bundle.

Marketing (landing page): motion is the product story, driven by GSAP and one three.js scene.
The scene is one server room behind "How it works", and the scroll moves one camera through it.
Everything that lights up in it stands for one thing in the product, and appears only in the stage where that thing acts:

- Decoy rack (amber status lights): the sensor. It stands in the row with four real servers, whose lights stay grey.
- Red line in the floor channel: the intruder, from the gateway to the decoy. The decoy's lights blink red for each refused password.
- False front (timber props behind the decoy): the deception. It stays hidden until the camera goes round the end of the row.
- Amber box behind it: the one container that is really running.
- Amber line to the desk: the record. It reaches the monitor, which writes out an example session line by line.
- Labels (mono 12px): name the object under them.

On desktop the room fills the whole frame.
The copy sits on a soft pool of shade (`story-shade`), never on a solid band, and its small text is `ink-muted`, not `ink-subtle`.

Geometry and light are baked in Blender by `assets/blender/server-room.py`.
Code moves only the camera, the lamp levels, the two lines and the monitor, all as pure functions of scroll in `story/path.ts`.

- Hero: a wall of locked doors, full bleed behind the copy, with one that is the decoy.
  A red line runs along the floor, each reader it passes flashes red, and at the decoy the reader turns amber and the door swings open (4.2s, once).
  The hero is then pinned for 130vh while scroll takes the camera through that door to the servers behind it.
  Before that the view leans at most 35cm toward the pointer.
  Headline lines rise out of line masks (1.1s, 90ms stagger, `expo.out`), body and actions follow.
  Geometry, daylight and the light at three door angles are baked by `assets/blender/doorway.py`; the browser blends between the angles.
  Everything it shows at a given moment comes from `door/door-path.ts`.
- Practice: "Break in yourself" flies the camera through the same door (1.8s, `power2.inOut`) and replaces the headline with a shell, then with the report of what was typed.
  The input works and its answers are scripted, and it is always badged "Practice", which is why it is not a "fake terminal".
  The report runs the same technique rules and uses the same components as the session page in the dashboard.
  The pin is off while practising. Under reduced motion and without WebGL the still stays behind it.
- The server room loads one screen before it is reached.
- How it works: pinned for 400vh; scroll scrubs the camera through lure, connect, deceive and report, resting on each while its copy is read. Progress hairlines under the steps fill in amber and are buttons that scroll to their stage.
- Site header: one amber underline rests on the current page and follows the pointer or keyboard focus.
- Capabilities and CTA: the illustration is scrubbed by the scroll: the recorder feeds out its tape, the model is put together and then attacked. Copy fades up once, and the captured session replays line by line.
- Scroll is inertial (ScrollSmoother, 1.1s) on the marketing site only.
- Scene rules: matte graphite, with amber, danger and ink read from the tokens. No bloom, scanlines, neon or glass. A frame is drawn only when the scroll moves; nothing loops.

Marketing (other pages): one hero reveal (headline, body, actions; 600ms, 60ms stagger) and at most three `whileInView` fade-ups, `once: true`.
These live in `PageReveal`; pages opt in with `data-reveal-*` attributes.

Illustrations move through `Sequence`, which plays a sheet of 30 Blender frames with GSAP:

- Each animation shows the one action its text describes (a drawer opens for storage, locks close for ransomware) and ends on the finished state.
- Scrubbed by the scroll, forward and back. Pricing plays once on enter instead, because its cards are on screen before any scrolling.
- How it works: an amber rail fills down the page beside the four parts, along the path an event takes.
- Pricing: one lit decoy for each sensor in the plan, on a floor with room for fifty.
- The still of the finished state is shown for reduced motion, and if the frames do not load.

`prefers-reduced-motion: reduce` collapses every animation to instant or crossfade.
On the landing page it also disables the smoother and both pins, shows the hero as a rendered still with the door open, and shows the steps as a static list with one rendered frame each.
The same list appears if WebGL is unavailable.

## Imagery

The product is the imagery.
The sandbox page embeds the real `NetworkTopology` and live threat feed, driven by the same simulation engine as the dashboard.
Marketing illustrations are Blender models we build ourselves, in `assets/blender`: matte graphite, amber where a decoy acts, red for the intruder, soft light from the upper left.
Each shows the thing its text describes (a recorder for recorded commands, a cabinet for storage), so a section without such an object gets none.
No stock photography, no AI-generated images, no div-built mockups.
