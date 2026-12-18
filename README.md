# LARIS

**LARIS** is a tethered, semi-autonomous underwater drone that surveys coral reef transects down to 10 m. It detects healthy coral, bleached coral, crown-of-thorns starfish (COTS) and marine debris on board, and sends telemetry, video and alarms up a 45 m cable to a laptop on the boat.

This README is the team's working guide: what to install, how to run what exists, how to name branches and commits, and how the dashboard code is organized. Requirements, pin maps, algorithms and test targets are in the [Software Spec, Revision 3](docs/LARIS_Software_Spec_Rev3.md), called **Rev 3** below. It follows the final manuscript.

**What exists on 19 December 2026:** the message contracts and the topside dashboard, which runs on a simulated vehicle. The vehicle services, firmware, topside API, post-dive pipeline and ML pipeline are not started.

The branch, commit, review and atomic design rules below are the team default. To change one, open a pull request that edits this file.

### Which document to follow

When two documents disagree, the higher one wins:

1. [Decisions](docs/decisions.md), the team's recorded decisions.
2. [Rev 3](docs/LARIS_Software_Spec_Rev3.md), 19 December 2026.
3. [Software Handoff](docs/LARIS_Software_Handoff.md), 16 December 2026. Use it only for details Rev 3 leaves out, such as proposed byte layouts, database column types and the repository layout. Rev 3 section 4.10 has the current list of database tables.

Rev 3 labels each value. The label tells you what to do:

| Label | Meaning | What to do |
| --- | --- | --- |
| DECIDED | Stated in the manuscript or by the team | Build it |
| CAD | Taken from the drawings, not measured | Use it, but keep it in configuration |
| OPEN | Not specified yet | Keep it in configuration. Do not guess in code |
| CONFLICT | Sources disagree | Ask for a team decision before building it |
| SUPERSEDED | Replaced by a later decision | Never build it. Rev 3 section 15 has the list |

---

## Table of Contents
- [1. Architecture & Tech Stack](#1-architecture--tech-stack)
- [2. What to Install First](#2-what-to-install-first)
- [3. First-Time Setup](#3-first-time-setup)
- [4. Running the Dashboard](#4-running-the-dashboard)
- [5. Message Contracts Workflow](#5-message-contracts-workflow)
- [6. What to Build Next](#6-what-to-build-next)
- [7. Branch Naming](#7-branch-naming)
- [8. Commit Messages](#8-commit-messages)
- [9. Pull Requests & Reviews](#9-pull-requests--reviews)
- [10. Task Tracking & Milestones](#10-task-tracking--milestones)
- [11. Dashboard Architecture: Atomic Design](#11-dashboard-architecture-atomic-design)
- [12. Naming & Code Conventions](#12-naming--code-conventions)
- [13. Safety, Configuration & Data Rules](#13-safety-configuration--data-rules)
- [14. Common Commands Reference](#14-common-commands-reference)
- [15. Troubleshooting](#15-troubleshooting)

---

## 1. Architecture & Tech Stack

```text
┌──────────────────────────────────────────────────────────┐
│ TOPSIDE LAPTOP (boat, offline)                           │
│  Next.js dashboard  ◀──▶  FastAPI topside API            │
│  Post-dive analysis       USB GPS, boat reel ESP32       │
└───────────▲──────────────────────────────▲───────────────┘
            │ /ws/telemetry (10 Hz)        │ WebRTC video
            │ /ws/control   (20 Hz)        │ dive download
            │        45 m Cat5e tether     │
┌───────────▼──────────────────────────────▼───────────────┐
│ RASPBERRY PI 5 (vehicle)                                 │
│  laris-core    API, mission logic, logging, serial link  │
│  laris-vision  cameras, YOLOv8s on Hailo-8, tracking     │
│  laris-video   H.264 encoding, MediaMTX                  │
└───────────────────────────▲──────────────────────────────┘
                            │ UART, COBS frames with CRC
┌───────────────────────────▼──────────────────────────────┐
│ ESP32 (vehicle)                                          │
│  50 Hz control loops, sensors, 10 Hz failsafe watchdog   │
└──────────────────────────────────────────────────────────┘
```

The ESP32 runs the control loops and the failsafe, so the vehicle stays safe if the Pi slows down or crashes. Everything works without internet.

| Part | Technology | Folder | Status |
| --- | --- | --- | --- |
| **Message contracts** | Pydantic v2, generated TypeScript types | [`contracts/`](contracts/) | Built |
| **Dashboard** | Next.js 16, React 19, TypeScript, Tailwind CSS 4, shadcn/ui, Zustand, Leaflet | [`topside/dashboard/`](topside/dashboard/) | Built, on simulated data |
| **Topside API** | FastAPI, offline MBTiles maps, USB GPS | `topside/api/` | Not started |
| **Vehicle services** | Headless Raspberry Pi OS 64-bit, Python 3.11+, systemd, ZeroMQ | `vehicle/` | Not started |
| **Vehicle firmware** | ESP-IDF, FreeRTOS | `firmware/vehicle-esp32/` | Not started |
| **Reel firmware** | ESP-IDF, FreeRTOS | `firmware/reel-esp32/` | Not started |
| **Post-dive analysis** | Python, SAHI, YOLOv8s, statsmodels | `postdive/` | Not started |
| **Machine learning** | Ultralytics YOLOv8s, ONNX, Hailo Dataflow Compiler (INT8) | `ml/` | Not started |
| **Developer tools** | Mock ESP32, replay, stereo calibration | `tools/` | Not started |

Create a folder the first time you add code for that part, using the names above.

### Vehicle services

| Service | Job | Main libraries |
| --- | --- | --- |
| `laris-vision` | Both cameras, enhancement, detection, tracking, stereo standoff, distance along the transect, tape following, turbidity, keyframes | Picamera2, OpenCV, HailoRT, ByteTrack, pyzmq |
| `laris-video` | Encodes the port camera and publishes it to the dashboard | libx264 or GStreamer x264enc, MediaMTX |
| `laris-core` | REST and WebSocket server, mission logic, serial link, logging, tether link watchdog | FastAPI, Uvicorn, pyserial-asyncio, Pydantic v2, sqlite3 |

The services restart by themselves and talk over ZeroMQ. If `laris-vision` stops, telemetry and control must keep working.

### Backup plans

| Main choice | Backup | Switch when |
| --- | --- | --- |
| Detection on the Hailo-8 | Detection on the laptop | Live detection is under 10 FPS, or the AI HAT+ fails |
| LU2Net image enhancement | Red compensation, gray-world and CLAHE on the CPU | LU2Net does not fit the frame budget beside YOLOv8s |
| Camera-based distance (visual odometry) | Reel encoder payout | The camera estimate is unreliable |
| Automatic reel | Hand payout with floats | The reel fails |

Keep the detector behind an interface, so moving it to the laptop is a configuration change. Rev 3 section 14 lists the remaining backups.

---

## 2. What to Install First

### Everyone

Install these in order before cloning the repository.

| Order | Tool | Version | Why |
| ---: | --- | --- | --- |
| 1 | [Git](https://git-scm.com/downloads) | Current | Version control |
| 2 | [Node.js](https://nodejs.org/) | 22.13 or later in the 22 line, or 24 LTS | Runs the dashboard, linter and tests. npm comes with it |
| 3 | [Python](https://www.python.org/downloads/) | 3.11 or later | Contracts and type generation now, vehicle and API code later |
| 4 | [VS Code](https://code.visualstudio.com/) | Current | Shared editor. Add the ESLint, Tailwind CSS IntelliSense, Python and Ruff extensions |
| 5 | Chrome or Edge | Current | The browsers the dashboard supports |

Check the versions:

```powershell
git --version
node --version
npm --version
py --version      # macOS and Linux: python3 --version
```

> [!NOTE]
> Use **npm** for the dashboard. The Handoff proposed pnpm, but the project was built with npm and the committed lockfile is `package-lock.json`. Do not commit a `pnpm-lock.yaml` or `yarn.lock`.

### Only for the part you work on

| If you work on | Also install |
| --- | --- |
| Vehicle or reel firmware | ESP-IDF, through its VS Code extension or the Windows installer. Everyone must use the same version, so record it in the firmware README when the folder is created |
| Video | MediaMTX, plus ffmpeg (for libx264) or GStreamer. Rev 3 allows either encoder |
| Offline maps | QGIS, to make the MBTiles file |
| Vehicle services on the Pi | Picamera2 and the Hailo runtime, from `apt` on headless Raspberry Pi OS 64-bit. Create the virtual environment with `--system-site-packages` so Python can see them |
| Model training | Ultralytics on a machine with a GPU, or Google Colab |
| Model export for the Hailo-8 | Hailo Dataflow Compiler. It needs x86 Linux, so use Ubuntu or WSL2 on Windows. The HailoRT version on the Pi must match the version the model was compiled for |

---

## 3. First-Time Setup

1. **Set your Git identity.** Use the email on your GitHub account so commits link to you.
   ```powershell
   git config --global user.name "Your Name"
   git config --global user.email "you@example.com"
   ```

2. **Clone the repository.**
   ```powershell
   git clone https://github.com/Lyduke56/LARIS-AUV.git
   cd LARIS-AUV
   ```

3. **Create the Python environment** in the repository root and install the contracts.

   Windows PowerShell:
   ```powershell
   py -3 -m venv .venv
   .\.venv\Scripts\Activate.ps1
   pip install -e contracts
   ```

   macOS or Linux:
   ```bash
   python3 -m venv .venv
   source .venv/bin/activate
   pip install -e contracts
   ```

4. **Install the dashboard packages.** Use `npm ci`, which installs exactly what the lockfile says.
   ```powershell
   cd topside/dashboard
   npm ci
   ```
   npm prints peer dependency warnings about ESLint. They are expected.

5. **Check that everything works.** All three commands should finish without errors.
   ```powershell
   npm run lint
   npm test
   npm run build
   ```

6. **Start the dashboard** and open http://localhost:3000. The header should say "Simulated data. Not from the vehicle."
   ```powershell
   npm run dev
   ```

Before your first change, read [Branch Naming](#7-branch-naming), [Commit Messages](#8-commit-messages) and the Rev 3 sections for your part. For dashboard work, also read [Atomic Design](#11-dashboard-architecture-atomic-design) and [THEME.md](topside/dashboard/THEME.md).

---

## 4. Running the Dashboard

### Simulated or live

[`public/config.json`](topside/dashboard/public/config.json) decides where data comes from.

| `source` | Data comes from | Use it for |
| --- | --- | --- |
| `mock` (default) | A simulated vehicle in the browser, including failsafes and post-dive reports | Everyday dashboard work. No hardware needed |
| `live` | The vehicle and topside API at the addresses in the file | Bench, pool and field work |

To switch only your own browser, use the Settings screen. Keep `mock` as the committed value so a fresh clone always runs.

### Addresses and ports

| Service | Address | Status |
| --- | --- | --- |
| Dashboard during development | http://localhost:3000 | Works now |
| Dashboard and topside API on the boat | http://localhost:8100 | API not started. Port proposed |
| Vehicle API | http://192.168.2.2:8000 | Not started. IP decided, port proposed |
| Vehicle video (MediaMTX WebRTC) | http://192.168.2.2:8889 | Not started. IP decided, port proposed |
| Laptop on the tether | 192.168.2.1 | Proposed. Rev 3 leaves it open |

The Pi's Ethernet port is forced to 100BASE-TX, because the reel's slip ring is rated for two pairs.

### Previewing the production build

The dashboard is exported as static files. To preview them as the boat laptop will serve them, run this from `topside/dashboard` with the Python environment active, then open http://localhost:8100:

```powershell
npm run build
python -m http.server 8100 -d out
```

`npm start` does not work with a static export.

---

## 5. Message Contracts Workflow

Every message between the vehicle, the topside API and the dashboard is defined once, in [`contracts/laris_contracts/models.py`](contracts/laris_contracts/models.py). The dashboard's TypeScript types are generated from it.

### Changing a message

1. Create a `contracts` branch, for example `feature/contracts-vo-quality`.
2. Edit `models.py`. If Rev 3 does not define the field, mark it `PROPOSED` in a comment.
3. Regenerate the types with the Python environment active:
   ```powershell
   cd topside/dashboard
   npm run gen:types
   ```
4. Fix whatever `npm run build` now reports, including the simulator in `src/lib/mock/`.
5. Commit `models.py`, `contracts/gen/laris.schema.json` and `src/contracts/generated.ts` together.
6. Ask for a review from someone who works on the other side of that message.

Never edit `generated.ts` or `laris.schema.json` by hand. The next generation overwrites them.

### Message reference

| Model | Direction | Carried by | Content |
| --- | --- | --- | --- |
| `TelemetryPayload` | Vehicle to dashboard | `/ws/telemetry`, 10 Hz | Depth, standoff, attitude, water quality, batteries, detections |
| `EventMessage` | Vehicle to dashboard | `/ws/telemetry` | Alarms, warnings, transect complete |
| `AckMessage` | Vehicle to dashboard | `/ws/telemetry` | Whether a command was accepted, and the new dive ID |
| `HealthStatus` | Vehicle to dashboard | `GET /api/health` | Service status, temperatures, FPS, disk space |
| `ControlCommand` | Dashboard to vehicle | `/ws/control`, 20 Hz | Setpoint nudges, modes, transects, lamps, heartbeat |
| `TopsideStatus` | Topside API to dashboard | `/ws/topside` | Reel, GPS fix, tether link |
| `DiveSummary` | Topside API to dashboard | `GET /api/dives` | List of dives |
| `PostDiveJob` | Topside API to dashboard | `GET /api/dives/{id}/job` | Download and analysis progress |
| `DiveReport` | Topside API to dashboard | `GET /api/dives/{id}/report` | Segments, COTS markers, density |
| `CombinedOutbreak` | Topside API to dashboard | `GET /api/outbreak/combined` | Outbreak status across all dives |

WebSocket messages are wrapped as `{"type": "telemetry", "data": {...}}`. The topside endpoints are proposed until the team confirms them.

### Decisions still open

These block or change work that is coming up. Rev 3 section 16 has the full list of open items.

| Decision needed | Affects | Until it is decided |
| --- | --- | --- |
| What does a STABILIZE setpoint command look like? | `ControlCommand`, `laris-core` | Keep the current `nudge` command, marked proposed |
| Which density raises the outbreak flag, 10 or 15 COTS per hectare? One option is to show both levels | Post-dive, dashboard | Keep the value in configuration |
| Which program opens the port camera? `laris-vision` captures it and `laris-video` encodes it, but only one process can open a camera | `laris-vision`, `laris-video` | The Handoff proposes that vision opens it and passes frames to the encoder |
| How long must the tether link be silent before it counts as lost? | `laris-core`, firmware | Keep it in configuration. The simulator uses the Handoff's 2 s |
| One dissolved oxygen probe or three? | Firmware | Write for one probe, with its address in configuration |
| What is the class ID order? | ML, contracts | Read the `label` field, not `class_id` |

The dashboard's Home screen lists five more contract gaps, each already running on a proposed answer: SAFE mode in telemetry, the event and health models, the topside channel, the dive start and end commands, and outbreak status during a dive.

When the team settles any of these, record it in `docs/decisions.md`. If it is one of the five, remove it from [`openGaps.ts`](topside/dashboard/src/lib/openGaps.ts) in the same pull request.

---

## 6. What to Build Next

Put a name beside an item before starting it, so two people do not build the same thing.

### Bring the existing code in line with Rev 3

The contracts and dashboard were built from the Handoff, before Rev 3. These differences remain:

| Rev 3 asks for | Today | Rev 3 | Branch | Owner |
| --- | --- | --- | --- | --- |
| Cruise speed set for each pass (0.15, 0.25 or 0.35 m/s) | No speed field in `ControlCommand` or `TelemetryPayload`, and no control on screen | 2, 6 | `feature/contracts-pass-speed` | Unassigned |
| Pause detection without stopping anything else | No command and no button | 4.1, 6 | `feature/contracts-detection-pause` | Unassigned |
| A depth limit that can be lowered for pool tests | The Dive screen and simulator always use 10 m | 5.5, 9 | `feature/contracts-depth-limit` | Unassigned |
| Transect length capped at 30 m in the schema | Only the dashboard caps it. `ControlCommand` accepts any length above 0 | 2 | `bugfix/contracts-transect-cap` | Unassigned |
| Submerged depth for the lamps kept in configuration | 0.3 m is written into the Dive screen and simulator | 9, 16 | `bugfix/dashboard-submerged-depth` | Unassigned |
| An alert when the Pi overheats | Settings shows the temperature, but there is no alert text for it | 9 | `feature/dashboard-overheat-alert` | Unassigned |
| No gamepad ([decision 1](docs/decisions.md#1-no-gamepad)) | Gamepad sticks and buttons still work on the Dive screen, and Settings has a gamepad section | 8.1, 15 | `feature/dashboard-remove-gamepad` | Unassigned |
| No single outbreak trigger until the team decides | Configuration uses 10, and 15 as an upper level | 11 | Needs a decision | Unassigned |

The first three change message contracts. Finish them before `laris-core`, so the vehicle side is written once.

### New parts for Increment 2

| Order | Work | Folder | Needs first | Rev 3 | First branch | Owner |
| ---: | --- | --- | --- | --- | --- | --- |
| 1 | `protocol.yaml` and the serial codec for the Pi and ESP32 | `contracts/` | Nothing | 5.5 | `feature/contracts-serial-codec` | Unassigned |
| 2 | Mock ESP32 that speaks the serial protocol | `tools/mock_esp32/` | 1 | 5.5 | `feature/tools-mock-esp32` | Unassigned |
| 3 | `laris-core` with `/ws/telemetry` and `/ws/control` | `vehicle/laris_core/` | 1, 2 and the contract changes above | 4.1, 6 | `feature/vehicle-core-telemetry` | Unassigned |
| 4 | ESC PWM test firmware with the 1.7 kgf cap | `firmware/vehicle-esp32/` | ESC range confirmed on the bench | 5.2, 5.6 | `feature/firmware-esc-pwm` | Unassigned |
| 5 | YOLOv8s compiled for the Hailo-8 and benchmarked on the Pi | `ml/` | A trained baseline model | 4.5 | `feature/ml-hef-export` | Unassigned |

Items 1, 4 and 5 do not depend on each other, so three people can start at the same time.

For item 1, Rev 3 leaves the byte layouts and the CRC-16 variant open. Start from the proposal in Handoff section 8.3, then add the fields Rev 3 introduces: commanded standoff and cruise speed in SETPOINT, and lamp override, tether link status and depth limit in AUX.

---

## 7. Branch Naming

`main` always holds working code. Do all work on a branch and merge it through a pull request.

```text
<type>/<area>-<short-description>
```

Use lowercase words joined by hyphens, and keep the description to about four words.

### Types

| Type | Use it for | Example | Commit type |
| --- | --- | --- | --- |
| `feature/` | New behavior | `feature/vehicle-core-telemetry` | `feat` |
| `bugfix/` | Fixing something broken | `bugfix/dashboard-stale-heading` | `fix` |
| `ui/` | Layout and visual changes only | `ui/dashboard-alert-spacing` | `feat` or `fix` |
| `refactor/` | Restructuring with no change in behavior | `refactor/dashboard-atoms` | `refactor` |
| `test/` | Adding or fixing tests only | `test/contracts-serial-crc` | `test` |
| `docs/` | Documentation only | `docs/repo-field-checklist` | `docs` |
| `chore/` | Dependencies, build setup, tooling | `chore/dashboard-update-next` | `chore` |

### Areas

Branches and commits use the same area names.

| Area | Covers |
| --- | --- |
| `contracts` | `contracts/`, including `protocol.yaml` |
| `dashboard` | `topside/dashboard/` |
| `api` | `topside/api/` |
| `vehicle` | `vehicle/` |
| `firmware` | `firmware/vehicle-esp32/` |
| `reel` | `firmware/reel-esp32/` |
| `postdive` | `postdive/` |
| `ml` | `ml/` |
| `tools` | `tools/` |
| `repo` | This README, `docs/` and root configuration |

### Working on a branch

```powershell
git switch main
git pull
git switch -c feature/vehicle-core-telemetry

# work and commit, then
git push -u origin feature/vehicle-core-telemetry
```

To bring in newer work from `main`, merge it into your branch:

```powershell
git fetch origin
git merge origin/main
```

Keep each branch to one task, ideally a few days of work. If it grows past that, merge the finished part and continue on a new branch. Delete the branch after it merges.

---

## 8. Commit Messages

Commits follow [Conventional Commits](https://www.conventionalcommits.org/), with the area as the scope:

```text
<type>(<area>): <what the commit does>
```

| Type | Meaning | Example |
| --- | --- | --- |
| `feat` | New behavior | `feat(dashboard): show reel tension against its limit` |
| `fix` | Bug fix | `fix(firmware): stop thrusters when the heartbeat is lost` |
| `refactor` | Same behavior, better structure | `refactor(dashboard): move status tags into atoms` |
| `test` | Tests only | `test(contracts): cover a corrupted serial frame` |
| `docs` | Documentation only | `docs(repo): add the pool test checklist` |
| `style` | Code formatting only, not visual design | `style(vehicle): apply ruff formatting` |
| `perf` | Faster or lighter, same behavior | `perf(ml): resize frames before enhancement` |
| `chore` | Dependencies, tooling, configuration | `chore(dashboard): update Leaflet` |

Rules:
- Write the summary as an instruction: "add", not "added" or "adds".
- Start it in lowercase, leave off the final period, and keep the whole first line under 72 characters.
- Make one logical change per commit. Do not mix a file move with a behavior change.
- If the reason is not obvious, leave a blank line and explain why in the body.
- Name the Rev 3 or manuscript section when the commit implements a requirement.
- Mark a change that breaks other parts with `!`, and say what others must do.

A commit with a body:

```text
fix(vehicle): hold the last heading when the tape is lost

The tape correction kept its final value after the tape left the
view, so the vehicle kept turning. Clear it and hold the last
heading until the tape returns (Rev 3, 4.8).
```

A breaking change:

```text
feat(contracts)!: rename standoff_m to measured_standoff_m

BREAKING CHANGE: run npm run gen:types and update every reader of
standoff_m in the dashboard and laris-core.
```

Avoid summaries such as `update`, `fix bug`, `final` or `wip`.

---

## 9. Pull Requests & Reviews

### Before you open one

There is no automated checking yet, so the author runs the checks. For the dashboard:

```powershell
cd topside/dashboard
npm run lint
npm test
npm run build
```

When you start a new Python or firmware part, add its lint and test commands to [Common Commands](#14-common-commands-reference) in the same pull request. The Handoff proposes ruff and pytest for Python, and Unity tests for ESP-IDF.

### Writing it

Give the pull request a title in the commit format, since it becomes the commit message on `main`. Use this description:

```markdown
## What changed

## Why
Rev 3 or manuscript section, or the issue it closes (Closes #12).

## How it was tested
Simulator, mock ESP32, bench, pool or field, and what you saw.

## Screenshots
For dashboard changes.

## Follow-up
Anything left out, and any OPEN, CAD or CONFLICT value this depends on.
```

### Review and merge

1. One teammate other than the author approves.
2. Two people approve changes to failsafes, thrust mixing, depth or standoff limits, or battery cutoffs.
3. The author resolves the comments, then merges with **Squash and merge** so each pull request is one commit on `main`.
4. If `main` breaks, fix it or revert the pull request before starting anything else.

The repository owner should turn on branch protection for `main` in GitHub: require a pull request, require one approval, and block force pushes.

### A task is done when

- [ ] It does what the issue asked, on the simulator or on hardware.
- [ ] The checks for that part pass.
- [ ] Values that are OPEN or CAD in Rev 3 are in configuration, not in code.
- [ ] Nothing it adds is on the superseded list (Rev 3 section 15).
- [ ] Data the tests need is logged (Rev 3 section 12).
- [ ] Documents that describe the changed behavior are updated.

---

## 10. Task Tracking & Milestones

Track work in GitHub Issues, one issue per task. Title each with the area and the result, for example `vehicle: telemetry reaches the dashboard at 10 Hz`. In the body, give the Rev 3 section, what "finished" looks like, and anything it is waiting for.

| Label group | Values |
| --- | --- |
| Area | The area names in [section 7](#7-branch-naming) |
| Kind | `feature`, `bug`, `docs`, `decision` |
| State | `blocked` when waiting on hardware, a measurement or a decision |

Use a board with four columns: **To do**, **In progress**, **In review**, **Done**. Assign yourself before starting, and keep at most two issues in progress per person.

Use the `decision` label for questions the whole team must answer, such as the [open decisions](#decisions-still-open). Record the answer in `docs/decisions.md` and then close the issue.

### Milestones

| Milestone | Due | Software scope |
| --- | --- | --- |
| Increment 1 (40 percent) | December 2026, week 3 | Image preprocessing, baseline YOLO training, dataset curation |
| Increment 2 (60 percent) | December 2026, week 4 | Detection on the Hailo-8, telemetry and dashboard backend, thruster PWM, sensor calibration |
| Increment 3 (80 percent) | February 2027, week 2 | Pool tests: depth hold, waypoints, line following, onboard detection, battery |
| Increment 4 (100 percent) | April 2027, weeks 2 to 4 | Field tests, heatmaps, usability testing, final documentation |

Tag the commit shown at each checking, so the team can always return to it:

```powershell
git switch main
git pull
git tag -a increment-2 -m "Increment 2 checking"
git push origin increment-2
```

---

## 11. Dashboard Architecture: Atomic Design

Dashboard components are built in five levels, each made from the levels below it. This keeps buttons, tiles and panels identical on every screen and gives each component one obvious home.

> [!IMPORTANT]
> Put **new** components in the folders below now. **Existing** components are still grouped by screen (`common/`, `dive/`, `map/`, `postdive/`, `shell/`) and move over in the order given at the end of this section.

### Folder structure

```text
topside/dashboard/src/
├── app/                  Pages: one folder per screen
├── components/
│   ├── ui/               Atoms installed by shadcn/ui
│   ├── atoms/            Atoms written for LARIS
│   ├── molecules/        Small groups of atoms
│   ├── organisms/        Complete sections of a screen
│   │   ├── dive/
│   │   ├── home/
│   │   ├── map/
│   │   ├── postdive/
│   │   ├── settings/
│   │   └── shell/        Header, alarms, ocean background
│   ├── templates/        Screen layouts with empty slots
│   └── providers/        Components that run logic and draw nothing
├── contracts/            Generated message types
└── lib/                  State, vehicle link, calculations, colors
```

`ui/` holds atoms too. It stays separate because the shadcn/ui command writes its files there.

### The five levels

| Level | What it is | LARIS examples | May import components from | Live data |
| --- | --- | --- | --- | --- |
| **Atom** | One control or mark that cannot be split usefully | `Button`, `StatusTag`, `StatusDot`, `HoldButton` | `ui/`, other atoms | No, props only |
| **Molecule** | A few atoms doing one job | `Reading` (label, value, unit, status), `HeatLegend` | Atoms, other molecules | No, props only |
| **Organism** | A complete section that means something to the operator | `ReelPanel`, `FailsafeBanner`, `SegmentTable` | Atoms, molecules, organisms in the same subfolder | Yes |
| **Template** | The layout of a screen, with slots instead of content | `ScreenTemplate`, `DiveTemplate` | Atoms, molecules, organisms | No, slots and props only |
| **Page** | A route that fills a template | `app/dive/page.tsx` | Any level | Yes |

"Live data" means reading the store with `useLaris`, using a hook that reads it (such as `useTelemetryAge`, `useBackdropState` or `useCalm`), or sending commands with `vehicleLink`.

Three rules follow from the table:

1. **Imports only go down.** An atom never imports a molecule, and a molecule never imports an organism.
2. **Atoms, molecules and templates only know their props.** They can then be reused on any screen and tested without a vehicle. Importing a type from the store is fine.
3. **Organisms read their own live data.** Telemetry arrives 10 times per second. When each organism selects only the values it shows, a new depth redraws the depth panel and not the whole page.

### Choosing a level

Take the first answer that is yes:

1. Does it decide where sections go on a screen, without knowing what they are? **Template.**
2. Does it read live data or send a command? **Organism.**
3. Is it a complete section with its own heading or purpose? **Organism.**
4. Does it combine several atoms? **Molecule.**
5. Otherwise it is an **atom**.

If a part is used once and is only a few lines, keep it inside its parent. Move it to its own file when a second component needs it.

### Example: the lamp control

| Level | Component | Job |
| --- | --- | --- |
| Atom | `ChoiceButton` | One option, cyan when selected |
| Molecule | `Panel` | Solid box with a title bar |
| Organism | `LampControl` | Reads the lamp level and sends `lamp_override` |
| Template | `DiveTemplate` | Places the lamp control under the video |
| Page | `app/dive/page.tsx` | Puts `LampControl` in that slot |

The atom knows nothing about lamps:

```tsx
// src/components/atoms/ChoiceButton.tsx
import { cn } from "@/lib/utils";

/** One option in a radio group. Cyan when selected (THEME.md section 3). */
export function ChoiceButton({
  selected,
  onSelect,
  className,
  children,
}: {
  selected: boolean;
  onSelect: () => void;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onSelect}
      className={cn(
        "h-12 rounded-[var(--radius-control)] border text-base font-semibold transition-colors",
        selected ? "border-signal bg-signal text-on-signal" : "border-white/20 bg-white/[0.04] text-ink hover:bg-white/[0.08]",
        className,
      )}
    >
      {children}
    </button>
  );
}
```

The organism connects it to the vehicle:

```tsx
// Inside src/components/organisms/dive/LampControl.tsx
const override = useLaris((s) => s.lampOverride);

<ChoiceButton selected={override === null} onSelect={() => send(null)}>
  Auto
</ChoiceButton>
```

### Design tokens

Tokens are the values beneath the atoms: colors, corner sizes and timing. Components use token names and never a raw hex color.

| Need | Use | Defined in |
| --- | --- | --- |
| Surface, text and control colors | Tailwind classes such as `bg-panel`, `text-ink`, `text-ink-2`, `border-rule`, `bg-signal` | [`globals.css`](topside/dashboard/src/app/globals.css) |
| Detection, heatmap and status colors | `CLASS_STYLE`, `BLEACH_RAMP`, `STATUS` | [`palette.ts`](topside/dashboard/src/lib/palette.ts) |
| The same theme colors on a canvas or map | `TOKENS` | [`theme.ts`](topside/dashboard/src/lib/theme.ts) |
| Timing and easing | `--dur-*` and `--ease-*` | `globals.css`, with a copy in [`motion.ts`](topside/dashboard/src/lib/motion.ts) |

If you change a color in `globals.css`, change its copy in `theme.ts` too.

### Design checklist

[THEME.md](topside/dashboard/THEME.md) has the full rules. Check these on every visual change:

- [ ] Cyan appears only on things the operator can press or has selected.
- [ ] Status colors appear only for vehicle or link status, always with an icon and a word.
- [ ] Anything the operator presses is at least 44 px tall.
- [ ] Missing values show as dashes, and old values show their age.
- [ ] It works with a keyboard and with reduced motion turned on.
- [ ] It loads nothing from the internet. Fonts, icons and images ship with the build.

### Moving the existing components

Move one level per pull request, starting with atoms, because higher levels import lower ones. Remove the gamepad code first, so it is not moved and then deleted. Do it when few dashboard branches are open. Use `git mv`, and commit the moves separately from code changes so the history stays readable.

**1. Atoms** (`refactor/dashboard-atoms`)

| Now | Move to | Also change |
| --- | --- | --- |
| `common/Status.tsx` | `atoms/Status.tsx` | Nothing |
| `common/HoldButton.tsx` | `atoms/HoldButton.tsx` | Nothing |
| `common/RollingValue.tsx` | `atoms/RollingValue.tsx` | Nothing |
| `shell/StatusDot.tsx` | `atoms/StatusDot.tsx` | Nothing |
| `shell/LarisMark.tsx` | `atoms/LarisMark.tsx` | Nothing |
| `choiceButton` and `numberInput` in `dive/TransectPanel.tsx` | `atoms/ChoiceButton.tsx`, `atoms/NumberInput.tsx` | Turn the class strings into components. The lamp control, Preflight and Settings import `choiceButton` from a dive panel today |

**2. Molecules** (`refactor/dashboard-molecules`)

| Now | Move to | Also change |
| --- | --- | --- |
| `Reading` in `common/Reading.tsx` | `molecules/Reading.tsx` | It reads the store to see if an alarm is new. Pass that in as a prop |
| `InstrumentPanel` in `common/Reading.tsx` | `molecules/InstrumentPanel.tsx` | Build it on the new `Panel` |
| Panel title bar, written out 17 times in 14 files | `molecules/Panel.tsx` | Create it, then replace the copies |
| `Stat` in `app/postdive/view/ReportView.tsx` | `molecules/Stat.tsx` | Nothing |
| `Section` and `Stats` in `app/settings/page.tsx` | `molecules/Panel.tsx`, `molecules/StatList.tsx` | Replace `Section` with `Panel`. Rename `Stats` |
| `dive/AttitudeIndicator.tsx` | `molecules/AttitudeIndicator.tsx` | Nothing |
| `dive/TransectProfile.tsx` | `molecules/TransectProfile.tsx` | Nothing. Dive and Post-dive both use it |
| `dive/SimCamera.tsx` | `molecules/SimCamera.tsx` | Nothing |
| `HeatLegend` in `postdive/HeatStrip.tsx` | `molecules/HeatLegend.tsx` | Nothing |
| `shell/CalmSwitch.tsx` | `molecules/CalmSwitch.tsx` | Pass in its state and change handler |

**3. Organisms** (`refactor/dashboard-organisms`)

| Now | Move to |
| --- | --- |
| `Instruments`, `ModeControls`, `NudgePad`, `LampControl`, `TransectPanel`, `ReelPanel`, `LiveProfile`, `VideoPanel`, `DetectionOverlay`, `HeadingTape` in `dive/` | `organisms/dive/` |
| Everything in `map/` | `organisms/map/` |
| `HeatStrip`, `OutbreakCard`, `SegmentTable` in `postdive/` | `organisms/postdive/` |
| `FailsafeBanner`, `SurfaceLine`, `Caustics`, `Bubbles`, `ReefScene` in `shell/` | `organisms/shell/` |
| `OpenGapsBox.tsx` | `organisms/home/` |
| The six section components inside `app/settings/page.tsx` | `organisms/settings/`, one file each |
| `shell/LinkProvider.tsx` | `providers/` |
| `dive/useCanvasSize.ts` | `src/lib/hooks.ts` |

**4. Templates** (`refactor/dashboard-templates`)

| Now | Move to | Also change |
| --- | --- | --- |
| `shell/AppShell.tsx` | `templates/AppShell.tsx` and `organisms/shell/AppHeader.tsx` | Split the header out, since it reads live data. Pass it and the background in as slots |
| The page wrapper repeated on Home, Preflight, Alerts, Post-dive and the report | `templates/ScreenTemplate.tsx` | Create it, then replace the copies |
| The two-column grid in `app/dive/page.tsx` | `templates/DiveTemplate.tsx` | Give it named slots |

After each step, run lint, tests and build, then open every screen on simulated data. Nothing should look different.

### Letting ESLint enforce it

Add this to [`eslint.config.mjs`](topside/dashboard/eslint.config.mjs) in the atoms pull request. `npm run lint` then fails when a component imports from a higher level or when an atom, molecule or template reads live data directly.

```js
const layer = (level, higher) => ({
  files: [`src/components/${level}/**/*.{ts,tsx}`],
  rules: {
    "@typescript-eslint/no-restricted-imports": ["error", {
      patterns: [
        ...higher.map((name) => ({
          group: [`**/${name}/**`],
          message: `${level} cannot import from ${name}. See README section 11.`,
        })),
        {
          group: ["**/lib/store", "**/lib/link/**"],
          allowTypeImports: true,
          message: `${level} take props. Read live data in an organism or a page.`,
        },
      ],
    }],
  },
});

// Inside defineConfig([...]), after ...nextTs:
layer("atoms", ["molecules", "organisms", "templates"]),
layer("molecules", ["organisms", "templates"]),
layer("templates", []),
```

ESLint does not catch hooks in `lib/` that read the store for you, or organisms that import from another organism subfolder. Reviewers check those.

---

## 12. Naming & Code Conventions

| Item | Convention | Example |
| --- | --- | --- |
| React component and its file | PascalCase | `ReelPanel.tsx` |
| shadcn/ui files | Lowercase, as installed | `button.tsx` |
| Hook | camelCase starting with `use` | `useTelemetryAge` |
| Other TypeScript files | camelCase | `detectionBuffer.ts` |
| TypeScript test | Beside the file it tests | `domain.test.ts` |
| Route folder | Lowercase | `app/postdive/` |
| Python files, functions, variables | snake_case | `serial_link.py` |
| Python classes and message models | PascalCase | `TelemetryPayload` |
| Message fields and database columns | snake_case ending in the unit | `depth_m`, `heading_deg`, `drive_v` |
| Message constants | Capitals | `REEF_ASSESSMENT` |
| Vehicle services | `laris-` prefix | `laris-vision` |

- **Put the unit in the name.** Use `_m`, `_mps`, `_deg`, `_pct`, `_c`, `_mg_l`, `_v`, `_a` or `_hz`. Dashboard configuration does the same in camelCase, such as `swathWidthM`.
- **Keep the sign conventions.** Pitch is positive nose down, and `heave_rate` is positive up.
- **Use `null` for a missing reading, never 0.** Zero depth is a real value.
- **Import with `@/`** in the dashboard, except for files in the same folder.
- **Keep calculations out of components.** Put them in `src/lib/` and add a test there.
- **Read the bundled Next.js guide before using one of its APIs.** This version differs from older tutorials. The guides are in `node_modules/next/dist/docs/` once packages are installed.
- **Write interface text in plain language.** Local officers, reef watchers and volunteers must be able to use the dashboard without the team.

---

## 13. Safety, Configuration & Data Rules

1. **The ESP32 owns safety.** Never move a failsafe or the 1.00 m standoff floor to the Pi or the dashboard. They may show a limit, but the ESP32 enforces it. [The failsafe table](#failsafe-behavior) is below.
2. **The vehicle starts stopped.** Firmware boots with thrusters stopped and lamps off, because power comes on as soon as the loop plug is fitted.
3. **Show only confirmed states.** The dashboard shows a mode as active after the ESP32 reports it, not when the button is pressed.
4. **Never guess an unknown value.** Values marked OPEN or CAD in Rev 3 go in configuration, with a comment naming the test that will settle them. Dashboard values go in `public/config.json`, and vehicle values in `vehicle/config/laris.toml`.
5. **Stay offline.** Nothing that runs on the boat or the vehicle may need the internet.
6. **Use the same image enhancement everywhere.** Training and the vehicle import one shared module, or the accuracy results are not valid.
7. **Keep large files out of Git.** Do not commit datasets, model weights (`.pt`, `.onnx`, `.hef`), dive databases, keyframes, videos or map tiles. Add them to `.gitignore` in the pull request that creates the folder.
8. **Keep secrets out of Git.** This includes dataset API keys, Wi-Fi passwords and Pi logins. Everything in `public/config.json` is visible to anyone who opens the dashboard.
9. **Check with Reef Without Borders before sharing their images or dive data** outside the team.

### Failsafe behavior

These rules are decided, except for the tether link timeout and the humidity threshold, which are still open. Any change to them needs two approvals.

| Condition | What the ESP32 does |
| --- | --- |
| Leak strip wet | Ends the dive |
| No Pi heartbeat for 0.5 s | Ends the dive |
| Tether link lost, reported by the Pi | Ends the dive |
| Either pack at 3.3 V per cell | Ends the dive |
| Either pack at 3.5 V per cell | Warns, and the dive continues |
| Humidity inside the hull rising | Warns, and the dive continues |
| Depth at 10 m | Blocks further descent and climbs |
| Standoff below 1.00 m | Full upward thrust until 1.10 m |
| No stereo range for 1 s | Climbs at 0.1 m/s |
| Speed below 0.05 m/s, or reversing | Holds depth and never descends |

Ending the dive always means the same thing: thrusters stop, lamps go off, the dashboard is alerted, the vehicle floats up, and the event is logged. The older rule of holding for 2 s and surfacing at 30 s is superseded.

### Never build

Rev 3 section 15 is the full list. These are the ones most likely to come back by accident:

- Gamepad control, a manual piloting mode, sideways motion or station-keeping
- SLAM or 3D mapping
- Any removal or injection of COTS, or trash collection
- Failsafes that run on the Pi
- A live COTS density alert from a single transect
- Detection classes beyond the four in scope

---

## 14. Common Commands Reference

| Task | Command | Run from |
| --- | --- | --- |
| Activate Python (Windows) | `.\.venv\Scripts\Activate.ps1` | Repository root |
| Activate Python (macOS, Linux) | `source .venv/bin/activate` | Repository root |
| Install the contracts | `pip install -e contracts` | Repository root |
| Install dashboard packages | `npm ci` | `topside/dashboard/` |
| Add a dashboard package | `npm install <package>` | `topside/dashboard/` |
| Add a shadcn/ui component | `npx shadcn add <component>` | `topside/dashboard/` |
| Start the dashboard | `npm run dev` | `topside/dashboard/` |
| Check code style | `npm run lint` | `topside/dashboard/` |
| Run unit tests | `npm test` | `topside/dashboard/` |
| Check types only | `npx next typegen`, then `npx tsc --noEmit` | `topside/dashboard/` |
| Build the static site | `npm run build` | `topside/dashboard/` |
| Preview the static site | `python -m http.server 8100 -d out` | `topside/dashboard/` |
| Regenerate message types | `npm run gen:types` | `topside/dashboard/` |

---

## 15. Troubleshooting

| Problem | Fix |
| --- | --- |
| "Python was not found" on Windows, including from `npm run gen:types` | Activate `.venv` first. If you have not created it yet, use `py -3` instead of `python` |
| PowerShell says running scripts is disabled when you activate `.venv` | Run `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` once, then try again |
| `gen:types` cannot find `json2ts` | Run `npm ci` in `topside/dashboard` first |
| `generated.ts` is listed as modified but `git diff` shows nothing | Only the line endings changed. Run `git restore topside/dashboard/src/contracts/generated.ts` from the repository root |
| `tsc` cannot find the name `LayoutProps` | Run `npx next typegen` or `npm run build` first. Next.js generates that type |
| `npm ci` says the lockfile is out of date | Someone changed `package.json` by hand. Run `npm install` and commit the updated `package-lock.json` |
| The dashboard looks for the vehicle but you want the simulator | Switch the data source back on the Settings screen. Your browser remembers the last choice |
| `npm start` fails | Use the [static preview](#previewing-the-production-build) instead |

---

## Project Documents

| Document | Read it for |
| --- | --- |
| [Decisions](docs/decisions.md) | What the team has settled since Rev 3 |
| [Software Spec, Revision 3](docs/LARIS_Software_Spec_Rev3.md) | Requirements, interfaces, pin map, algorithms, failsafes, test targets |
| [Software Handoff](docs/LARIS_Software_Handoff.md) | Proposed details that Rev 3 leaves out |
| [Dashboard README](topside/dashboard/README.md) | Dashboard endpoints and live mode |
| [Dashboard theme](topside/dashboard/THEME.md) | Colors, type, motion and the reasons behind them |

- **Team:** Wilfred Justin Peteros, Clyde Justine Rosal, Sean Richard Tadiamon
- **Adviser:** Engr. Jundith D. Alterado
- **Partner:** Reef Without Borders
