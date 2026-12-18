# LARIS Software Spec, Revision 3

19 Dec 2026. Aligned with the final manuscript, "LARIS: Localized Autonomous Coral Reef Assessment and COTS Outbreak Detection Using an AI-driven Submersible Drone" (Chapters 1 and 2, including the block diagram, schematic sheets 1 to 5, flowcharts 2.20 to 2.26 and the test plan 2.6).

Sources, newest first:
1. Final manuscript (19 Dec 2026): main source. Section numbers below such as (2.3.3) refer to it.
2. LARIS Reference Addendum (13 and 14 Dec 2026)
3. LARIS_Drone_LLM_Reference (12 Dec 2026, CAD Issue C)
4. Software Spec Rev 2: background only, outdated

`docs/decisions.md` overrides this file. Status labels: DECIDED (stated in the manuscript or by the team), CAD (nominal, unverified), OPEN (not specified yet), CONFLICT (sources, or two parts of the manuscript, disagree), SUPERSEDED (never implement). Proposal stage: nothing has been built or measured yet.

---

## 0. What changed from Rev 2 and the 19 Dec consolidated spec

| Item | Before | Rev 3 (manuscript) |
|---|---|---|
| Lost tether link | CONFLICT (stop thrusters vs hold 2 s, surface 30 s) | DECIDED: thrusters stop, lamps off, alert, float up. Pi reports the loss to the ESP32 (2.4.3, 2.6.2.7) |
| Tape following | Optional | DECIDED: part of TRANSECT mode. HSV filter and yaw-only PD while the tape is in view; hold last heading when it is not (1.4, 2.6.2.4) |
| Outbreak flag minimum area | OPEN | 0.1 ha (1,000 m2) combined area, then density compared with 10 to 15 COTS/ha (2.6.3.7) |
| Standoff offset | OPEN (was 94 mm) | 0.117 m from camera centres to DO probe underside (2.3.3) |
| Battery monitoring | OPEN | Two INA226 monitors (4S at 0x40, 2S at 0x41) on the shared I2C bus, alert pins to the ESP32 (2.4.1) |
| Low battery | thresholds OPEN | Warn at 3.5 V/cell, end dive at 3.3 V/cell (2.3.5) |
| DO probe link | protocol OPEN | Modbus RTU over RS485 at 9600 baud via MAX485 (2.4.4) |
| ESP32 pin map | not set | Fixed by schematic sheet 3 (section 5.6 below) |
| Heatmap segment | about 2 m | 5 m, matching the tape markers; shorter only if measured position error allows (2.6.3.2) |
| Runoff flag | not in scope | Camera turbidity measure (RMS contrast of luminance before enhancement), averaged per segment; threshold found in test 2.6.3.5 |
| Thruster limit | supplier 1.3 kgf | Purchased units: 2.1 kgf (20.6 N) max; firmware caps each at 1.7 kgf (16.7 N, about 8.7 A) (2.1) |
| Camera settings | exposure strategy open | Autofocus locked; exposure and white balance manual and identical on both cameras; software sync (2.1) |
| Lamps | cut above water | Lamps switch on only after sensors confirm the vehicle is submerged (2.3.3, Figure 2.21) |
| Ethernet | 100 Mbit implied | Link forced to 100BASE-TX (2.4.2) |
| Pi OS | Raspberry Pi OS | Headless (no desktop) Raspberry Pi OS (2.1) |
| Commanded standoff | fixed 1.10 m | Default 1.10 m, but set per pass for tests: 1.10, 1.30, 1.50 m in the pool; 1.10, 1.50, 2.00 m in the field. Floor stays 1.00 m (2.6.2.2, 2.6.3.3) |
| Endurance | 137 / 170 min | 82 min drive-pack cruising, 183 min logic pack (2.3.5) |

## 1. Scope (1.4)

In scope:
- Semi-AUV with closed-loop PID depth hold and waypoint navigation (start point plus transect length and heading), restricted to predefined survey paths and boundaries
- In TRANSECT mode, follow a diver-laid transect tape by camera when visible; hold heading when not
- Real-time detection of 4 classes: healthy coral, bleached coral, COTS, marine debris
- Correlate visual data with water temperature and DO; flag marine debris and land runoff (runoff from the camera turbidity measure)
- Heatmaps of coral status and COTS density; outbreak threshold 10 to 15 COTS/ha applied only after 0.1 ha surveyed
- HCI testing with non-technical citizen scientists (the dashboard must be usable by them, section 8.1)

Out of scope: autonomous culling (no injection or grabbing of COTS), trash collection, station-keeping, sway, 3D mapping or SLAM, pH and salinity, coral disease, lesions and algal overgrowth classes, manual piloting mode. Deployments only in Beaufort Sea State 0 to 2.

## 2. Operating envelope

| Item | Value | Status |
|---|---:|---|
| Max operating depth | 10 m | DECIDED |
| Commanded standoff, default | 1.10 m | DECIDED |
| Commanded standoff, settable range for tests | 1.10 to 2.00 m | DECIDED (2.6) |
| Hard minimum standoff | 1.00 m | DECIDED |
| Survey cruise speed, default | 0.25 m/s | DECIDED |
| Cruise speed, settable for tests | 0.15, 0.25, 0.35 m/s | DECIDED (2.6.2.2) |
| Tether | 45 m jacketed Cat5e | DECIDED |
| Transect length | up to the usable tether length; field tape 25 m | DECIDED; schema cap 30 m (CAD worked case) |

## 3. Hardware the software talks to (2.1, 2.3, 2.4)

| Subsystem | Part | Interface |
|---|---|---|
| Main computer | Raspberry Pi 5 8 GB, headless Raspberry Pi OS 64-bit | |
| NPU | AI HAT+ (Hailo-8, 26 TOPS) | PCIe, HailoRT |
| Low-level MCU | ESP32-WROOM-32 DevKit | UART to Pi |
| Cameras | 2x Camera Module 3 Wide (12 MP, 120 deg), behind bow dome, 45 deg down, 70 mm baseline | CSI: port camera CAM0, starboard CAM1 |
| Thrusters | 5x ApisQueen U2 Mini, 45 A ESCs: V1 CW, V2 CCW, H1 CW, H2 CCW, V3 CW | ESP32 PWM |
| Depth | MS5837-30BA | I2C 0x76 |
| IMU | BNO055 | I2C 0x28 |
| Internal humidity | BME280 | I2C 0x77 |
| Battery monitors | 2x INA226 (4S 0x40, 2S 0x41) | I2C, ALERT pins |
| Temperature | 3x DS18B20, report the median | 1-Wire, 4.7 kOhm pull-up |
| Dissolved oxygen | LUMINSENS LMS-DO10A, optical, powered from 4S | RS485 Modbus RTU 9600 baud via MAX485 |
| Leak | Leak strip at the low point | digital input |
| Lamps | 2 COB pods, constant-current drivers, PWM dimming | ESP32 PWM |
| Storage | 256 GB microSD | ext4, SQLite + images |
| Power | 4S3P Molicel P28A (60 A BMS): ESCs, lamps, DO. 2S2P (15 A BMS) + UBEC 5 V 5 A: Pi, AI HAT+, cameras, ESP32. MOSFET switches enabled by the switch loop plug on P11 | |
| Launch position | USB GPS on laptop (NMEA) | Topside |
| Reel | Ø120 mm drum, Ø240 mm flanges, 12 V gear motor with encoder, 3.2:1 gears, Ethernet slip ring, ESP32 controller | Topside |

CONFLICT (inside the manuscript): DO probe count. 2.1 and 2.3.4 and schematic sheet 4 show one LMS-DO10A; 2.4.4 and 2.6.1.2 say "three LMS-DO10A". Write firmware for one probe at one Modbus address, but keep the address in config until the team confirms.

## 4. Vehicle compute (Raspberry Pi 5)

### 4.1 Services

| Service | Job | Main libraries |
|---|---|---|
| laris-vision | Capture both cameras, enhance, detect (Hailo), track, stereo standoff and reef depth buffer, visual odometry, tape following, turbidity measure, keyframes | Picamera2, OpenCV, HailoRT, ByteTrack, pyzmq |
| laris-video | Encode port camera to H.264, publish to MediaMTX | libx264 or GStreamer x264enc, MediaMTX |
| laris-core | FastAPI REST and WebSocket server, mission logic, serial link to ESP32, SQLite logging, tether-link watchdog | FastAPI, Uvicorn, pyserial-asyncio, Pydantic v2, sqlite3 |

- Services talk over ZeroMQ `ipc://`. Socket names and topics: OPEN.
- systemd `Restart=always`. Test 2.6.2.6 stops the vision service on purpose: telemetry and control must continue.
- Detection must be pausable from the dashboard without stopping anything else (test 2.6.2.6 measures AI HAT+ power as logic-pack power with detection running minus with detection paused).

### 4.2 Camera pipeline

- Both cameras via Picamera2: main stream 1280x720 (video, keyframes) and a low-resolution RGB stream (inference, stereo).
- Autofocus locked. Exposure and white balance set manually and identically on both cameras. Frames paired by sensor timestamp (software sync).
- Lamp brightness follows image exposure (adaptive lighting loop on the ESP32, exposure feedback from the Pi).
- Stereo calibration in water through the dome, checkerboard at 0.5 to 2 m; repeat after any dome removal.
- Full-resolution keyframe about once per second to microSD for post-dive SAHI.

### 4.3 Image enhancement

Main: LU2Net on Hailo-8 if it fits the frame budget beside YOLOv8s (OPEN: untested).
Fallback (CPU, inference resolution): red channel compensation `R_comp = R + alpha (mean(G) - mean(R)) (1 - R) G`; gray-world white balance; LAB with CLAHE on L (clip 2.0, tile 8x8); back to RGB; resize 640x640.
Rule: training, test and live images get the same enhancement.

### 4.4 Camera turbidity measure and runoff flag (2.6.3.5)

- Turbidity measure = RMS contrast of the luminance channel of each inference frame, computed BEFORE enhancement.
- Averaged over each transect segment, logged with the lamp level.
- A segment gets the runoff flag when its contrast falls below a threshold. Threshold: OPEN, found in test 2.6.3.5. Keep it in config.

### 4.5 Detection (2.1, 2.6.1.4)

| Setting | Value |
|---|---|
| Model | YOLOv8s, INT8 HEF on Hailo-8 via HailoRT |
| Classes | healthy_coral, bleached_coral, cots, marine_debris (id order OPEN until labelling) |
| Input | 640x640, port camera (CAM0) |
| Target | at least 10 FPS live; otherwise switch to laptop detection backup |
| Training data | Three open datasets (block diagram: CSIRO for COTS, Seaclear, KAUST and Red Sea International on Kaggle) plus fine-tuning on local reef images |
| Test set | 10% test split, at least 50 labelled instances per class, same enhancement as training |
| Quantization check | Same test set run unquantized on a PC |

Pipeline: Ultralytics on a local workstation or Colab, ONNX export, INT8 HEF compile with the Hailo Dataflow Compiler on x86 Linux using real reef calibration images.

### 4.6 Tracking and counting (2.5, Figure 2.24)

- ByteTrack track IDs. Each COTS is counted once, when its track first appears.
- Every detection is tagged with estimated position, reef depth, temperature and DO, logged, and sent to the dashboard with its frame ID.

### 4.7 Stereo standoff and reef depth (2.3.3, Figure 2.23)

- About 10 Hz stereo frame pairs, OpenCV StereoSGBM on the centre-ray region.
- Camera height: `h = R sin(45 deg + theta)`, theta = BNO055 pitch, nose-down positive (Eq. 1.17).
- Standoff: `s = h - 0.117 m` (DO probe underside is the lowest point). At s = 1.10 m, h is about 1.22 m and R about 1.72 m.
- Reef depth `D = vehicle depth + h` (plus any fixed sensor offset, OPEN), pushed into a 10 s buffer.
- Depth setpoint = buffered reef depth under the probes minus the commanded standoff, applied after the look-ahead delay `t = L_a / v` (Eq. 1.18), v from visual odometry. L_a: OPEN (was 1.13 m in CAD Issue C; view centre now meets the reef about 1.2 m ahead of the cameras; recompute from current CAD).
- View on the reef: about 0.41 to 3.6 m ahead. Error budget about 24 mm (stereo 6, pitch 21, dome 10, root sum square).

### 4.8 Tape following (DECIDED, 2.1, 2.6.2.4)

- OpenCV HSV colour filter finds the diver-laid tape and its sideways offset.
- Yaw-only PD: `u_yaw = Kp e + Kd de/dt`; the Pi sends heading corrections to the ESP32 (H1 vs H2).
- Tape out of view: hold the last heading; pick the tape up again when it reappears.
- Log tape-in-view state for every frame (share of run on tape is a test metric).
- Tape colour and HSV ranges: OPEN.

### 4.9 Position estimation (no SLAM)

- Start: laptop USB GPS fix at launch.
- Along-track distance and speed: Lucas-Kanade optical flow scaled by stereo range. Heading: BNO055. Depth: MS5837.
- Cross-check: reel encoder payout.
- Position = start + distance along the tape (or along held heading where the tape was out of view). Always labelled "estimated".

### 4.10 Onboard logging

SQLite, WAL mode, one database per dive.

| Table | Contents |
|---|---|
| dives | dive id, start time, launch GPS fix, mission, settings |
| passes | pass id, transect length and heading, commanded standoff, commanded speed, start and end time |
| telemetry | 10 Hz TelemetryPayload fields |
| detections | frame id, class, confidence, box, track id, range, estimated position, reef depth, temperature, DO |
| keyframes | file path, timestamp, estimated position, reef depth |
| water_quality | timestamp, depth, temperature (median), DO |
| frame_stats | timestamp, turbidity measure, lamp level, valid stereo range flag, tape in view |
| power | timestamp, 4S and 2S voltage, current, energy (INA226) |
| events | mode changes, alerts, failsafe triggers, service restarts |

DO settles in up to 120 s, so DO is reported as an average per transect segment.

## 5. ESP32 vehicle firmware (ESP-IDF, FreeRTOS)

### 5.1 Tasks

| Task | Rate | Job |
|---|---:|---|
| Control loop | 50 Hz | depth, standoff, pitch, roll, heading PID; mix to 5 ESCs at 50 Hz PWM |
| Sensor polling | 50 Hz | MS5837, BNO055 |
| Slow sensors | 1 Hz | DS18B20, DO (Modbus), BME280, INA226 |
| Serial link | 50 Hz | send STATE; receive SETPOINT, MODE, AUX, HEARTBEAT |
| Watchdog | 10 Hz | section 9 |
| Lamp loop | 10 Hz | lamp PWM from exposure feedback |

### 5.2 Thrusters

| Drive | Rotation | Role |
|---|---|---|
| V1 forward vertical, starboard | CW | heave, roll, pitch |
| V2 forward vertical, port | CCW | heave, roll, pitch |
| H1 axial, starboard | CW | surge, yaw |
| H2 axial, port | CCW | surge, yaw |
| V3 aft vertical, centreline | CW | heave, pitch |

- Per-thruster output cap: 1.7 kgf (16.7 N, about 8.7 A); supplier maximum 2.1 kgf. The PWM value for the cap comes from the bench thrust test (2.6.1.3); keep it in config.
- No sway, no station-keeping, no tilt servos.
- Mixing table: heave up V1 +, V2 +, V3 + (k_v3 x V1); pitch nose up V1 +, V2 +, V3 -; roll to port V1 +, V2 -; surge H1 +, H2 +; yaw to port H1 +, H2 -. Signs and k_v3 (0.49 in CAD Issue C) to confirm on the bench and for the current CAD.
- Drive pack charged to 4.0 V/cell (16.0 V) because a full 4S charge exceeds the 16 V thruster rating.

### 5.3 Control loops

Depth hold (MS5837, V1+V2+V3); standoff guard (from Pi); pitch hold (V1+V2 vs V3); roll hold (V1 vs V2); heading hold (H1 vs H2, or tape correction from the Pi); adaptive lighting. PID gains: OPEN, tuned in the pool with 0.5 to 1.0 m depth steps in STABILIZE (2.6.2.2).

### 5.4 Modes (Table 2.6)

| Mode | Behaviour |
|---|---|
| STABILIZE | Holds depth (or standoff), heading, pitch and roll; operator adjusts setpoints from the dashboard |
| TRANSECT | Straight line to the set length and heading at survey speed, holding standoff; follows the tape when in view; stops at the end point |
| SURFACE | Ascends while the reel takes up tether at 0.3 m/s |

The dashboard selects the mode; the Pi passes it to the ESP32 as MODE. The ESP32 runs the control loops for every mode, so a mode change does not depend on the vision services.

### 5.5 Pi to ESP32 serial protocol

- Pi header UART (pin 8 TXD to ESP32 GPIO19, pin 10 RXD from ESP32 GPIO18, 100 Ohm series resistors). Device name on the Pi 5 for header UART0 (`/dev/ttyAMA0` with uart0 enabled): verify on the hardware. 921600 baud.
- Frame: type (1 byte), sequence (1 byte), payload, CRC-16; COBS-encoded, 0x00 terminated. CRC-16 variant and payload layouts: OPEN.

| Message | Direction | Rate | Payload |
|---|---|---:|---|
| SETPOINT | Pi to ESP32 | 20 Hz | target depth, heading (or tape heading correction), commanded standoff, cruise speed |
| MODE | Pi to ESP32 | on change | STABILIZE, TRANSECT, SURFACE |
| AUX | Pi to ESP32 | 10 Hz | standoff, valid-range flag, buffered reef depth, measured speed, exposure, lamp override, tether-link status, depth limit override (pool test) |
| HEARTBEAT | Pi to ESP32 | 5 Hz | Pi health flags |
| STATE | ESP32 to Pi | 50 Hz | depth, attitude, 5 thruster outputs, temperature, DO, humidity, both pack voltage, current and energy, leak, failsafe status, bad-CRC count |

### 5.6 ESP32 pin map (schematic sheet 3, DECIDED)

| GPIO | Net | Notes |
|---:|---|---|
| 21 | I2C_SDA | 4.7 kOhm pull-up; BNO055 0x28, MS5837 0x76, BME280 0x77, INA226 0x40 and 0x41 |
| 22 | I2C_SCL | 4.7 kOhm pull-up |
| 35 | BATT4S_ALERT | INA226 4S alert, 10 kOhm pull-up, input only |
| 39 | BATT2S_ALERT | INA226 2S alert, 10 kOhm pull-up, input only |
| 34 | Leak strip | 10 kOhm from 3V3 through the strip, 100 kOhm to ground: reads high when wet; input only |
| 4 | ONEWIRE | 3x DS18B20 |
| 14 | RS485_DE | drives DE and RE together; 10 kOhm pull-down keeps the MAX485 in receive |
| 16 | RS485_RXD | from MAX485 RO through a 1k/2k divider |
| 17 | RS485_TXD | to MAX485 DI |
| 18 | ESP_TX1 | to Pi RXD |
| 19 | ESP_RX1 | from Pi TXD |
| 25 | ESC_V1_PWM | 220 Ohm series |
| 26 | ESC_V2_PWM | 220 Ohm series |
| 27 | ESC_H1_PWM | 220 Ohm series |
| 13 | ESC_H2_PWM | 220 Ohm series |
| 23 | ESC_V3_PWM | 220 Ohm series |
| 32 | LAMP_P_DIM | 330 Ohm series |
| 33 | LAMP_S_DIM | 330 Ohm series |

## 6. Communication bridge

| Endpoint | Type | Purpose |
|---|---|---|
| /ws/telemetry | WebSocket, 10 Hz | vehicle state and detections |
| /ws/control | WebSocket | mode, mission, setpoints, standoff and speed per pass, lights, detection pause, transect start; also the topside heartbeat |
| /api/dive/{id}/download | HTTP | dive database and keyframes |
| /api/health | HTTP | service status for the pre-dive check |

- Pi static IP 192.168.2.2. Ethernet forced to 100BASE-TX (two pairs, slip ring rating). Laptop IP: OPEN.
- Video: port camera 1280x720, libx264 ultrafast zerolatency about 2 Mbit/s, MediaMTX WebRTC. Detections carry frame_id and timestamp for the canvas overlay. Target glass-to-glass latency 250 ms or less.
- Dashboard timestamps every telemetry message (test 2.6.2.7 counts missed or corrupted messages).

## 7. Link loss (DECIDED, 2.4.3, Figure 2.25, 2.6.2.7)

| Lost | Detected by | After | Action |
|---|---|---:|---|
| Pi heartbeat | ESP32 | 0.5 s | thrusters stop, lamps off, alert, float up, log, end dive |
| Tether link | Pi (topside WebSocket silent), reported to ESP32 | OPEN (timeout not stated) | same as above |
| Reel controller data | reel | 1 s | hold payout, tension floor only (CAD) |

The Rev 2 rule (hold 2 s, surface at 30 s) is SUPERSEDED.

## 8. Topside

### 8.1 Dashboard

- Next.js static export, TypeScript, Tailwind CSS, shadcn/ui, Lucide. Served from the laptop, fully offline. Chrome or Edge. High-contrast dark theme, large touch targets.
- Must support the Phase 4 user tasks (2.6.4.1) for non-technical users: set up, check health, record launch GPS fix, select mission, set transect length and heading, start a transect along a tape, monitor, download data, read the heatmap and COTS report. Use plain language; measure setup time and task success.
- HUD: live video with overlay; depth, standoff (commanded and measured), reef depth, heading; temperature, DO; both pack voltages and currents; leak, humidity; mode, lamp level; tape in view; COTS this dive, area surveyed, outbreak flag state; reel state, payout, tension; map with launch point, estimated track and COTS markers.
- Pre-dive health check: all onboard services healthy; restart any failed service and check again (Figure 2.20).
- Gamepad: CONFLICT. The block diagram still lists "Gamepad pilot input", but there is no manual mode. Do not build gamepad piloting until the team decides.

### 8.2 Topside FastAPI and maps

Offline MBTiles basemap (QGIS) served to Leaflet; Turf.js for track and segments; USB GPS for the launch fix; sends range, depth, altitude and surface command to the reel controller.

### 8.3 Reel controller (CAD, 2.3.7)

Payout `L = R + d + s + 1.5 m`; slack `s = min(0.5 + 0.03 R, 2 (a - 0.5))` so the slack hangs at least 0.5 m above coral; tension floor `T_set = w d + 1 N` (w about 0.06 N/m, weigh the real Cat5e); states FOLLOW, PAY OUT (over 8 N), TAKE UP, HOLD (no data 1 s), FREE-WHEEL + ALARM (over 15 N for 2 s or encoder fault). SURFACE reels in at 0.3 m/s. Drum is now Ø120 mm with a 3.2:1 gear pair: recompute line speed and encoder scaling (OPEN).

## 9. Failsafe watchdog (ESP32, 10 Hz, Figure 2.25)

Ends the dive (thrusters stop, lamps off, alert topside, float up, log, connector C):
- leak strip wet
- Pi heartbeat lost for 0.5 s
- tether link lost (reported by the Pi)
- either pack at 3.3 V per cell (4S 13.2 V, 2S 6.6 V)

Warning only (alert topside, dive continues):
- either pack at 3.5 V per cell (4S 14.0 V, 2S 7.0 V)
- internal humidity rising (BME280; rate or threshold OPEN)

Depth limit: at 10 m, block further descent and climb. The limit must be settable lower for the pool test (2.6.2.2).

Standoff rules (Figure 2.23, run before the depth setpoint):
1. No valid stereo range for 1 s: climb at 0.1 m/s
2. Standoff below 1.00 m: full upward thrust until 1.10 m
3. Speed below 0.05 m/s or reversing: hold depth, never descend

Other: lamps on only once submerged (depth threshold OPEN); no sustained inference on deck; Pi overheating lowers detection rate and alerts (threshold OPEN; Pi throttles at 80 degC, design expects 54 to 58 degC in 30 degC water).

## 10. Dive sequence (Figures 2.20 to 2.22)

Before: offline map; partner notice and permits; charge drive pack to 4.0 V/cell and logic pack; set up reel, buoy, floats; connect tether, laptop, reel controller; power on with the P11 switch loop plug; calibrate BNO055 with thrusters and batteries installed; check in-water stereo calibration; verify trim; dashboard health check; record launch GPS fix; select mission, transect length and heading.

During: lower LARIS; lamps on once submerged; descend in STABILIZE to the commanded standoff (10 m limit); TRANSECT with automatic reel payout; each cycle runs the transect and standoff loop, detection and counting, logging and 10 Hz telemetry with live video. Failsafe: watchdog takes over, dive ends. At the end point: run another pass (set next length and heading, back to TRANSECT) or end the dive.

After: SURFACE with reel take-up at 0.3 m/s (normal end) or already floating (failsafe); cut lamps; recover everything; download database and keyframes; post-dive analysis; export dive report (CSV and map image) to Reef Without Borders.

## 11. Post-dive analysis (Figure 2.26)

1. Load the dive database and keyframes.
2. SAHI with YOLOv8s on keyframes (laptop).
3. Merge live and SAHI detections; remove duplicates by track ID, position and time.
4. Divide the transect into fixed-length segments (5 m default).
5. Per segment: bleached share `B_seg = N_bleached / (N_healthy + N_bleached)` (Eq. 1.19), mean temperature, mean DO, COTS count, debris count, mean turbidity measure and runoff flag, mean commanded and measured standoff.
6. Build the coral status heatmap.
7. COTS count N, surveyed area `A = L x W` (Eq. 1.1, W = swath measured in the pool, about 2.5 m assumed), density `D = N x 10,000 / A` (Eq. 1.2). Combine all dives at a site.
8. Outbreak flag: if combined area is under 0.1 ha, report count and area, no flag. Otherwise compare density with the 10 to 15 COTS/ha threshold and raise the flag for diver confirmation.
9. Export the dive report.

CONFLICT: the flag rule says "at or above the 10 to 15 COTS per hectare threshold" without saying which number triggers. Make the trigger configurable and do not pick 10 or 15 until the team decides (one option: show "above 10" and "above 15" as two levels).

## 12. Test support the software must provide (2.6)

| Test | Software needs |
|---|---|
| 2.6.1.1 leak | log time from leak detect to thruster stop, lamp off, topside alert |
| 2.6.1.3 thrust and telemetry | command each mixer row individually; STATE and dashboard rates logged |
| 2.6.1.4 AI benchmark | per-frame inference time and FPS over 10 min; per-class TP, FP, FN, precision, recall, F1, mAP@0.5, mAP@0.5:0.95 |
| 2.6.2.2 PID and standoff | depth step commands; per-pass commanded standoff and speed; temporary depth limit; log gains per iteration |
| 2.6.2.3 waypoint | estimated along-track distance and end-point stop |
| 2.6.2.4 tape | tape-in-view log, heading error to tape |
| 2.6.2.5 battery | INA226 voltage, current, energy logged until alert; both thresholds verified |
| 2.6.2.6 software | 30 min run; CPU, memory, inference rate, Hailo and SoC temperatures, throttling, restarts, telemetry row count; detection pause toggle. ESC temperature source: OPEN |
| 2.6.2.7 link | timestamps per message, latency, download integrity, heartbeat and tether loss response time |
| 2.6.3.x field | per-5 m segment table; reel payout vs target and tension; turbidity measure; runoff flag |
| 2.6.5 statistics | export per-run and per-segment CSVs for regression models M1 to M5 (Python statsmodels) |

## 13. Verification targets

| Metric | Target |
|---|---:|
| Live detection | at least 10 FPS |
| Telemetry | 10 Hz |
| ESP32 control loop | 50 Hz |
| Glass-to-glass latency | at most 250 ms |
| Heartbeat failsafe | thrusters stopped within 500 ms |
| Standoff error | within about 24 mm, never below 1.00 m |
| Max depth | 10 m |
| Thrust per thruster | up to the 1.7 kgf cap |
| Endurance | about 82 min drive pack cruising, 183 min logic pack |
| Pi SoC in 30 degC water | 54 to 58 degC, below 80 degC throttle |

## 14. Backup plans

YOLOv8s on Hailo-8 to Hailo-8L with YOLOv8n; onboard detection to laptop detection (if under 10 FPS or AI HAT+ fails); Pi 5 to Jetson Orin Nano; LU2Net to classical enhancement; visual odometry to reel encoder payout; microSD to USB 3 SSD; ESP-IDF to Arduino-ESP32 core on the same board; Next.js to React + Vite; automatic reel to hand payout with floats. Keep the detector behind an interface so the laptop backup is a configuration switch.

## 15. Superseded (never implement)

Tilt servos and 3-thruster fields (`tilt_deg`, `rear_pct`, `left_pct`, `right_pct`); sway; station-keeping; MANUAL mode and stick-driven setpoints; hold-2 s/surface-30 s link-loss rule; SLAM; pH and salinity; downward or NoIR or standard (non-Wide) camera; NVMe; hardware H.264 at 1080p; ArduSub, MAVLink, QGroundControl; YOLO on Pi CPU as main path; vision as threads; failsafe on the Pi; live COTS density alert from one transect; 7 classes; 30 m tether; ADS1115 analog DO; galvanic DO; COTS removal or injection; trash collection; geofence buoys; 2 m default heatmap segments; magnetic keys and reed switches for power.

## 16. Still OPEN

- ZeroMQ socket names and topics
- Serial payload layouts and CRC-16 variant; Pi 5 UART device name
- LMS-DO10A Modbus address and register map; probe count (CONFLICT, section 3)
- Look-ahead distance L_a and k_v3 for the current CAD; fixed reef-depth sensor offset
- Tether-link loss timeout on the Pi
- Humidity alarm rate or threshold; Pi temperature threshold; submerged depth threshold for lamps
- Outbreak flag trigger value within 10 to 15 COTS/ha (CONFLICT, section 11)
- Gamepad (CONFLICT, section 8.1) and the shape of the STABILIZE setpoint command
- Runoff contrast threshold (from test 2.6.3.5); swath width (from pool runs)
- Tape colour and HSV ranges
- Class id order; local fine-tuning images
- Reel line speed and encoder scaling for the Ø120 mm drum
- ESC temperature measurement method (test 2.6.2.6 logs it)
- Dive report format for the partner
