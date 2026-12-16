# LARIS dashboard theme

This document describes how the topside dashboard looks and why. The view is from inside the water looking up: navy water, light falling from the surface, and cyan for anything you can press. The theme is dark only, for the boat (Handoff 10.1 asks for high contrast).

The theme has three layers, each with one job:

| Layer | Job | Colors |
|---|---|---|
| Ocean | Background and surfaces | Navy and blue |
| Interface | Buttons, links, focus, the active screen | Cyan |
| Meaning | Data (detections, heatmap) and status (alarms) | Reserved hues, never used for decoration |

Most of the theme is in `src/app/globals.css`. Data colors are in `src/lib/palette.ts`. Motion is in `src/lib/motion.ts` and `src/components/shell/`.

### What changed in this revision

| Before | Now | Why |
|---|---|---|
| Panels were see-through, blurred and shaded | Panels are solid with a top light line | Blur and transparency lowered contrast over moving backgrounds and cost frame rate on the field laptop |
| Two cyan glows at the top of the page | Removed; the caustics carry the light | The glows were decoration with no source |
| Caustics were blurred blobs on a fixed loop | Sharp caustic network whose brightness follows the vehicle's depth | Real caustics are bright lines, and they fade with depth |
| Bubbles rose at random from anywhere | Bubbles rise in short trains from fixed seeps, behave by size, and pop at the header | Real bubble behavior; the header becomes the water surface |
| Wave line scrolled forever | Surface line that moves only while telemetry is arriving | The motion now tells the operator the link is alive |
| Alarm ring pulsed forever | Flashes until acknowledged, then holds steady | Marine alarm convention; stops shouting once someone responds |
| 11 px uppercase tile labels | 13 px sentence case | Easier to read in glare |
| Geist Mono for small labels | Geist Sans with tabular figures | Mono is kept only where text is code or a clock |
| Amber for "simulated" and "contract gaps" | Header line and neutral outline | Amber already means Warning |


## 1. Ocean colors (surfaces)

| Token | Hex | Where it is used |
|---|---|---|
| `--abyss` | `#010b16` | Bottom of the page gradient, html background |
| `--deep` | `#03182b` | Page background, sticky header (solid) |
| `--panel` | `#0b2540` | Panel surface. The data colors were checked against this color |
| `--panel-raised` | `#10304f` | Hovered rows, selected table rows |
| `--popover` | `#0d2a47` | Menus, tooltips, map tooltips |
| `--secondary` | `#123a5c` | Secondary buttons |
| `--muted` | `#0f2f4d` | Muted fills |
| `--accent` | `#134166` | Hover fills |
| `--sidebar` | `#061d33` | Reserved for a side rail (not used yet) |
| Map background | `#062440` | Leaflet map when no tiles are loaded |

**Page background.** The water column, fixed while the page scrolls. Seven close stops run from teal blue just under the surface (`--water-0` `#0b3d60`) down through `#083252`, `#062843`, `#041e35`, `#031628` and `#020f1d` to `--abyss` at the bottom, because water loses red and green with depth. A wide, soft brightening sits just under the surface where the light shafts start, with a fainter one toward the upper left. The close stops keep the fall-off smooth and free of banding. The caustics (Section 10) sit in the top part of it.

**Panels.** Every card uses `.panel`:

- Corner radius `--radius-xl` (17 px).
- Solid `--panel` fill. No transparency, no blur, no drop shadow.
- A 1 px border in pale cyan (`#7dd3fc`) at 18% opacity.
- A 1 px light line along the top inside edge (`#7dd3fc` at 12%), the only hint of light from above.

Because panels are solid, background motion only shows in the gutters between panels and around the header. Nothing moves behind a reading.


## 2. Text colors

| Token | Hex | Use |
|---|---|---|
| `--foreground` | `#e6f6ff` | Main text, values, headings |
| `--muted-foreground` | `#9cc0d6` | Labels, units, captions, help text |
| Brand wordmark | `cyan-100` | "LARIS" in the header |

Text uses these two colors only, never a data or status color. The one exception: the status word ("Warning", "Alarm") next to its icon takes the status color.


## 3. Interface color (cyan)

| Token | Hex | Use |
|---|---|---|
| `--primary` | `#22d3ee` | Main buttons (Begin preflight, Start dive), the active mode button, switches, sliders |
| `--primary-foreground` | `#032033` | Text on cyan buttons |
| `--ring` | `#22d3ee` | Keyboard focus ring (at 50%) |
| `--border` | `#7dd3fc` at 18% | Panel and control borders |
| `--input` | `#7dd3fc` at 24% | Input borders |
| `--caustic` | `#7dd3fc` | Caustic light in the background |

Cyan only means "you can press this" or "this is selected". It is never used for data.

**Navigation.** Nav items are 44 px tall. The active screen gets a 15% cyan fill, a thin cyan outline and light cyan text. Hovering an inactive item adds a faint white fill.

**Mode buttons** (Dive screen):

| Button | Idle | Sending | Active |
|---|---|---|---|
| Stabilize, Transect | Faint white fill, thin white outline | Thin cyan outline that traces around the button | Solid cyan, dark text |
| Surface | Faint orange fill, orange outline | Same tracing, in orange | Solid serious orange (`#f18a59`), dark text |

A mode button only turns solid when the ESP32 confirms the mode in its STATE message. Until then it shows "Sending", so the operator never sees a mode that the vehicle has not taken.

Surface is orange so the button that ends the transect never looks like the other two.


## 4. Status colors (reserved)

These four colors only mean vehicle or link state. Each always appears with an icon and a word.

| Status | Hex | Icon | Word shown | Examples |
|---|---|---|---|---|
| Good | `#0aac23` | Check circle | OK, Connected | Link dots, passed preflight checks |
| Warning | `#fbb315` | Triangle | Warning | Battery at 3.5 V per cell, humidity rising, connecting |
| Serious | `#f18a59` | Triangle | Serious | Standoff floor reached, Surface active, depth limit |
| Critical | `#dc3c3d` | Octagon | Alarm | Leak, tether lost, Pi heartbeat lost, battery at 3.3 V per cell |

Where they show up:

- **Failsafe banners** run across the top of every page, under the header, most severe first. Critical banners are solid red with white text; warning and serious banners use dark text on the colored bar. New alarms carry an Acknowledge button (Section 10.4).
- **Lost telemetry banner** is amber: "No data from LARIS for 3 s. Readings show the last values." Old readings fade and show their age.
- **Reading tiles** get a 2 px colored ring plus the icon and word in the top right corner.
- **Link dots** in the header (Vehicle, Control, Topside) are small round dots with a hidden text label for screen readers.
- **Alerts badge** in the nav: a red pill with the unread count.


## 5. Data colors (detections and heatmap)

Checked with a palette validator against the panel color `#0b2540`, including color vision deficiency.

### Detection classes

| Class | Hex | Box style | Label |
|---|---|---|---|
| Healthy coral | `#00a888` | Solid, teal | Healthy 76% |
| Bleached coral | `#9887ef` | Solid, lavender | Bleached 83% |
| COTS | `#e5484d` | Solid, red | COTS 94% |
| Marine debris | `#b89900` | Dashed, mustard | Debris 70% |

COTS and debris are the hardest pair for colorblind viewers, so every box carries a text label and debris boxes are dashed.

**Labels:** a dark navy tag (`rgba(3,24,43,0.85)`) with a 4 px stripe in the class color on the left and light text, placed above the box. If that spot is taken it moves below the box, then inside the top edge. The most confident detections are placed first. A legend under the video names the four classes.

### Bleaching heatmap (post-dive)

Each 5 m segment is colored by its bleached share. One sandy hue gets lighter as bleaching rises, so more bleached reads brighter on the dark map, the way bleached coral stands out pale on a reef.

| Bleached share | Hex |
|---|---|
| 0 to 20% | `#794819` |
| 20 to 40% | `#aa641f` |
| 40 to 60% | `#d5863e` |
| 60 to 80% | `#f5b076` |
| 80 to 100% | `#ffdfc0` |
| No coral seen | `#5b6b7d`, with diagonal stripes |

Gray stripes keep "no coral seen" from reading as "0% bleached".


## 6. Special states

| Element | Look | Why |
|---|---|---|
| Open contract gaps (Home) | Normal panel with a cyan outline; the count sits in the title, "Contract gaps (4)" | A to-do list for the team, not an alarm, so it uses no status color |
| Simulated data | A header line above the navigation: "Simulated data. Not from the vehicle." | Text, not color, so simulated mode never looks like a warning |
| Simulated camera | Blue-green water gradient with light fog, a vignette and drifting particles, labeled "Simulated camera" in the corner | Looks like the 45 degree reef view, so the overlay can be tested |


## 7. Type

| Role | Font | Style |
|---|---|---|
| All interface text | Geist Sans | Regular to bold |
| Numbers in tiles and tables | Geist Sans, tabular figures | Digits do not jump as values change |
| Service names, IP addresses, latency test clock | Geist Mono | Code and clocks only (clock is bold) |
| Tile labels | 13 px, sentence case, muted | |
| Tile values | 24 px, semibold | Readable at arm's length |
| Units | 14 px, muted, after the value | |

The fonts ship with the built site, so the dashboard looks the same with no internet on the boat.


## 8. Shape

| Token | Size (px) |
|---|---:|
| `--radius` (base) | 12 |
| `radius-sm` | 7 |
| `radius-md` | 10 |
| `radius-lg` | 12 |
| `radius-xl` (panels) | 17 |

Buttons are rounded but not pill shaped. Mode buttons are 64 px tall and nav items are 44 px.


## 9. Logo

A small round badge: the LARIS vehicle in side view, drawn from the CAD (Manuscript Figure 2.4): the cylindrical hull, the clear dome at the bow, a forward thruster pod and the aft thruster, in light blue on a navy circle with a thin cyan outline. No bubbles or wave line in the mark; the page already has both. It appears in the header (36 px) and on Home.


## 10. Motion

Motion either reports something about the vehicle or answers the operator. Each background effect is tied to live data, so it stops or changes when the data does.

### 10.1 Tokens

| Token | Value | Use |
|---|---|---|
| `--dur-quick` | 120 ms | Hover, press |
| `--dur-base` | 200 ms | Mode change, release of a hold |
| `--dur-slow` | 300 ms | Stale fade, box fade-out |
| `--ease-settle` | `cubic-bezier(0.2, 0.8, 0.2, 1)` | Things arriving and settling, like an object coming to rest in water |
| `--ease-drain` | `cubic-bezier(0.4, 0, 1, 1)` | Things leaving or draining away |

Only `transform` and `opacity` are animated (plus `background-position` for caustics), so everything stays on the GPU.

### 10.2 Background: the water

**Caustics.** The light network that the surface throws onto anything under it.

- Drawn from one seamless caustic tile (`public/caustics.webp`, 512 px, made once by `scripts/make-caustics.ts`): thin bright lines, not blurred blobs.
- Two copies of the tile drift in different directions at different speeds (about 40 s and 55 s per tile width) and are blended with `plus-lighter`. Where they cross, lines brighten and break apart the way real caustics shimmer.
- A vertical mask keeps them strongest at the top of the page and gone by the lower third. Light comes from the surface.
- **Brightness follows the vehicle's depth.** Opacity = 0.09 x e to the power of (minus depth divided by 5 m), so about 0.09 at the surface, 0.033 at 5 m, 0.012 at 10 m. Drift slows with depth too (factor 1 + depth divided by 10 m). As LARIS descends the dashboard gets dimmer and stiller; on Surface it brightens again. Before a dive and with no telemetry, the surface value is used.
- Changes in brightness ease over 2 s so depth noise never flickers the background.

**Bubbles.** At most 10 on screen.

- They start from three fixed seeps along the bottom of the page, not from random points, and come out in short trains of 2 to 4 bubbles a few hundred milliseconds apart, with a pause of 4 to 9 s between trains.
- Behavior depends on size, as it does in water. Small bubbles (3 to 5 px) rise slowly, about 25 s to cross the screen, almost straight. Large bubbles (7 to 10 px) rise faster, about 16 s, and swing side to side in a wider zigzag.
- Each bubble grows about 15% on the way up, since water pressure drops as it rises.
- A bubble is a thin ring with a small highlight at its upper left, not a filled circle.
- When a bubble reaches the header's surface line it pops: a ring that widens and fades in 150 ms.
- Bubbles only show in gutters (panels are solid), so they never pass behind a value.

**The reef.** A living reef fills the page behind the panels (`src/components/shell/ReefScene.tsx`, shapes in `src/lib/reefArt.ts`). Back to front:

- Light shafts slanting down from the surface, slowly breathing in strength.
- Far rocks and coral heads, faintest.
- Far fish schools (7 to 14 small fish), and every minute or so a sea turtle gliding past.
- Jellyfish drifting upward, rising a little on each pulse of the bell.
- The reef: staghorn and table corals, brain corals with meandering grooves, sea fans, tube sponges and a few sea stars.
- Sea grass swaying at the bottom of the page, and 1 to 4 close fish at a time.

One art style for all of it, the same as the panels: a flat navy silhouette lit along its upper edges by a thin cyan line, as if light falls from the surface. Nearer layers are a little lighter and catch more light. Jellyfish are thin line art with the bubble's highlight; fish and the turtle get the same small light dot for an eye. The scene uses only ocean blues and cyan: never a data or status hue, so nothing in it can be mistaken for an alarm or a detection. The light dims with the vehicle's depth, like the caustics. The reef layout is fixed; which fish swim by changes each visit.

**Surface line.** The bottom of the header is the water surface.

- The header's navy flows down into the wave, so the header has no flat bottom edge: its edge is the moving surface. It sits below any failsafe banners, at the very bottom of the header, and panels scroll under it.
- A bright 2.5 px cyan line marks the surface, a fainter 1.5 px ripple moves just under it, and a little light enters the water below.
- Each line is two summed sine waves with different wavelengths and speeds, so it never visibly repeats. Amplitude 4 px.
- **It only moves while telemetry is arriving.** If no telemetry comes for 3 s, it eases flat over 1 s and turns dashed, at the same time as the amber "No data" banner. When data returns, it ripples back in.

### 10.3 Data motion

| Motion | Behavior |
|---|---|
| Detection boxes | A tracked box slides to its new position over 80 ms, linear, so tracks do not jitter. New boxes appear at once (no fade in; latency matters). A box whose track is lost fades out over 300 ms instead of blinking off |
| New COTS | When ByteTrack gives a COTS a new track ID, one red ring in the COTS color widens 12 px out from its box and fades in 600 ms, once. The "COTS this dive" counter rolls to the new number (old number slides up, new one slides in, 200 ms) |
| Live readings | Depth, standoff, temperature and similar values never tween. They change in place, so the screen always shows the real number |
| Stale readings | After 3 s with no update a tile fades to 45% over 300 ms and shows its age ("6 s old"). Fresh data snaps it back in 120 ms |

### 10.4 Alarms

| State | Motion |
|---|---|
| New, not acknowledged | The banner's icon block and the tile ring flash at 1 Hz. Under the 3 flashes per second limit for photosensitive viewers |
| Acknowledged, still active | Steady: no flashing, colored ring stays |
| Cleared | Banner slides up out of the stack over 200 ms; the event stays in the Alerts list |

While any critical alarm is unacknowledged, the caustics and the reef freeze and no new bubbles start. The alarm is the only thing moving on the page.

### 10.5 Controls

| Motion | Behavior |
|---|---|
| Hover, press | Background color eases in over 120 ms |
| Mode change | While sending, a thin outline traces around the button. When the ESP32 confirms, the cyan fill slides from the old mode button to the new one over 200 ms with `--ease-settle`, so the operator sees what changed |
| Hold to confirm: Surface | A lighter fill rises from the bottom of the button to the top over 1 s, like the vehicle rising. Letting go drains it back down over 200 ms with `--ease-drain`. When full, the label changes to "Surfacing" and the device vibrates once (30 ms) where supported |
| Hold to confirm: End dive | Same, with the fill sweeping left to right over 1.5 s |
| Link dot while connecting | Fades in and out every 2 s |
| Screen changes | None. Screens switch instantly |

### 10.6 Calm mode and power

- A **Calm** switch in the header turns off caustics, bubbles and the surface line's movement (the line stays, flat), and holds the reef still. Data motion and alarms are unchanged.
- Calm mode turns on by itself when the laptop is on battery below 20% (Battery Status API in Chrome and Edge) and when the browser tab is hidden.
- The caustic, reef and bubble layers render at most 30 frames per second. The reef draws at no more than 1.5x pixel density, and draws nothing while it is held still.

### 10.7 Reduced motion

When the operating system asks for reduced motion:

- Caustics show as a still image at the depth-linked brightness.
- No bubbles. The reef is shown still. The surface line is still and turns dashed when telemetry stops.
- Alarms do not flash; new alarms get a 3 px solid ring and a bold "New" tag until acknowledged.
- Detection boxes jump instead of sliding; the COTS ring and counter roll are off.
- Hold to confirm still fills, because it shows the operator's own input.

All background layers sit behind content, ignore clicks, and are hidden from screen readers.


## 11. Map

The map uses the dark theme: navy background when no tiles are loaded, navy zoom buttons, tooltips and attribution. In simulated mode no tiles load and the map says "Simulated: no map tiles". The track, segments and COTS markers use the data colors above.


## 12. Changing the theme

| To change | Edit |
|---|---|
| Ocean, text, interface and status colors | The `:root` block in `src/app/globals.css` |
| Detection, heatmap and status colors used in code | `src/lib/palette.ts` |
| Motion tokens, depth-to-light formula | `src/lib/motion.ts` |
| Caustic layers | `src/components/shell/Caustics.tsx`, tile from `scripts/make-caustics.ts` |
| Bubble seeps, trains, sizes, speeds | `src/components/shell/Bubbles.tsx` (replaces the bubble code in `OceanBackdrop.tsx`) |
| Surface line | `src/components/shell/SurfaceLine.tsx` |
| Reef layers, fish, turtle, jellyfish | `src/components/shell/ReefScene.tsx` (scene) and `src/lib/reefArt.ts` (shapes) |

If you change a data color, check it again against `#0b2540` for colorblind safety. Keep the status colors only for status.
