# LARIS Semi-AUV: Software Development Handoff

> **Newer document available.** [Software Spec, Revision 3](LARIS_Software_Spec_Rev3.md) (19 December 2026) replaces this handoff wherever the two differ. Use this file only for details Rev 3 leaves out.

Basis: Final Manuscript, "LARIS: Localized Autonomous Coral Reef Assessment and COTS Outbreak Detection Using an AI-driven Submersible Drone" (CpE project design proposal, CIT-U)
Team: Peteros, Wilfred Justin; Rosal, Clyde Justine; Tadiamon, Sean Richard
Adviser: Engr. Jundith D. Alterado
Partner: Reef Without Borders (data, validation, field test site at Kontiki Beach Resort)
Handoff date: 16 December 2026
Next checking: Increment 2 (60 percent deliverable), Gantt week 4 of December


---

## 0. Read This First

### 0.1 What this file is

The starting point for anyone writing LARIS software: the Raspberry Pi services, the ESP32 firmware, the boat reel firmware, the topside dashboard and API, the post-dive pipeline, and the ML pipeline. Every requirement here is traced to a section of the final manuscript so the code and the thesis stay in step.

### 0.2 Source labels

| Label | Meaning |
|:---|:---|
| MS x.y | Stated in the final manuscript, section x.y. Build to it. |
| SPEC | From the earlier Software Stack Specification (Rev 2). The manuscript does not repeat it but does not contradict it. Keep unless the team changes it. |
| CAD | From the CAD tether and vehicle documents. Consistent with the manuscript. |
| PROPOSED | Filled in by this handoff where the manuscript is silent (byte layouts, ports, repo layout, IDs). Use as the default; the team may change it. |
| OPEN | Not decided. Put it in config, never hardcode a guess. |
| CHECK | A value that must be measured on the built vehicle before it is trusted. |

### 0.3 Conventions

- No em dashes in generated documents. Plain, copyable text.
- In tables, descriptions left-aligned and numbers right-aligned.
- Fractions written stacked, not inline with a slash.
- Past tense in the manuscript describes the planned build. Nothing is built yet.


---

## 1. Project Snapshot

### 1.1 What LARIS is (MS 1.1, 2.1, 2.3)

A tethered, semi-autonomous underwater drone that surveys coral reef transects down to 10 m, holding a commanded standoff of 1.10 m above the coral and never closer than 1.00 m. All critical real-time processing (flight control, sensor fusion, enhancement, inference) runs onboard. A 45 m Cat5e tether carries telemetry, detections, alarms, video, and post-dive file transfers to a laptop on the boat. Power stays onboard.

### 1.2 Objectives (MS 1.2) and the software that serves each

| Objective | Software that delivers it | Tests that prove it |
|:---|:---|:---|
| 1. Design and construct a semi-AUV for detecting and classifying coral health conditions using a YOLO family model and OpenCV | laris-vision, ESP32 control firmware, laris-core | 2.6.1.4, 2.6.2.2 to 2.6.2.6, 2.6.3.3 |
| 2. Provide timely and accurate coral reef assessment tools for local reef management | Dashboard, telemetry, post-dive heatmap, dive report export | 2.6.2.7, 2.6.3.1, 2.6.3.2, 2.6.3.8, 2.6.4.1 |
| 3. Identify COTS outbreaks and detect threats to coral health | ByteTrack counting, SAHI recheck, outbreak flag, debris and runoff flags | 2.6.3.5, 2.6.3.6, 2.6.3.7 |

### 1.3 Missions (MS 2.5)

| Mission (software enum) | Output |
|:---|:---|
| REEF_ASSESSMENT | Coral status heatmap per segment with bleached share, mean temperature, mean DO, debris, runoff flag |
| COTS_FLAGGING | COTS count, surveyed area, density, outbreak flag for diver confirmation |

### 1.4 Scope (MS 1.4)

In scope:
- Closed-loop PID depth hold and waypoint navigation, restricted to predefined survey paths and boundaries.
- TRANSECT mode follows a diver-laid transect tape by camera when visible and holds heading when not.
- Real-time detection of exactly four classes: healthy coral, bleached coral, COTS, marine debris.
- Water temperature and dissolved oxygen correlated with visual data.
- Marine debris and land runoff flagged as stressors. Runoff is flagged from a camera turbidity measure.
- Spatial heatmaps of coral status and COTS density. Outbreak threshold 10 to 15 COTS per hectare, applied only after a minimum surveyed area of 0.1 ha.
- HCI testing of the interface with non-technical citizen scientists.

Out of scope (do not build):
- Station-keeping.
- Any autonomous COTS injection, grabbing, or culling.
- Classifying coral disease, lesions, or algal overgrowth.
- SLAM or 3D mapping, pH, salinity, sway control.
- Operation outside Beaufort Sea State 0 to 2.


---

## 2. Architecture (MS 2.1, Figure 2.1)

### 2.1 Layers

```
+---------------------------------------------------------------------------+
| TOPSIDE (boat, offline)                                                   |
|  Laptop: Next.js dashboard, FastAPI backend, Gamepad, Leaflet map,        |
|          heatmap, post-dive SAHI recheck, COTS outbreak flag              |
|  USB GPS (NMEA): launch fix and transect anchor                           |
|  Boat reel ESP32: automatic payout (encoder, slip ring)                   |
+------------------------------+--------------------------------------------+
                               | Cat5e 45 m, 100BASE-TX, slip ring, buoy
+------------------------------v--------------------------------------------+
| VEHICLE: Raspberry Pi 5 (8 GB), Raspberry Pi OS headless                  |
|  Python 3.11+ services over ZeroMQ                                        |
|  - vision: capture CAM0+CAM1, enhance, YOLOv8s INT8 on Hailo-8 (AI HAT+), |
|            ByteTrack, stereo standoff, visual odometry, tape following,   |
|            turbidity, keyframes                                           |
|  - core:   FastAPI REST + WebSocket, mission logic, reef-depth buffer,    |
|            SQLite WAL logger, serial link to ESP32                        |
|  - video:  libx264 720p to MediaMTX (WebRTC)                              |
|  256 GB microSD: dive database and keyframes                              |
+------------------------------+--------------------------------------------+
                               | UART (Pi GPIO14/15 to ESP32 GPIO19/18)
+------------------------------v--------------------------------------------+
| ESP32-WROOM-32 DevKit, ESP-IDF / FreeRTOS                                 |
|  50 Hz PWM to 5 ESCs | depth, standoff, pitch, roll, heading PID          |
|  MS5837, BNO055, BME280, 2x INA226 (I2C) | 3x DS18B20 (1-Wire)            |
|  LMS-DO10A (RS485 Modbus RTU via MAX485) | leak strip | 2 lamp PWM        |
|  Failsafe watchdog at 10 Hz                                               |
+---------------------------------------------------------------------------+
```

### 2.2 Design rules

| Rule | Source |
|:---|:---|
| All critical real-time processing onboard to avoid tether latency | MS 2.1 |
| Headless Pi OS to leave RAM and CPU for compute | MS 2.1 |
| ESP32 runs the control loops for every mode, so a mode change does not depend on the vision services | MS 2.5 |
| ESP32 runs the failsafe; safety keeps working if the Pi slows or crashes | MS 1.5.3, 2.4.3 |
| A failed vision service must not stop telemetry or control | MS 2.6.2.6 |
| Training and inference images get the same preprocessing | MS 1.5.4 |
| Overlaid detections carry a frame ID or timestamp | MS 1.5.5 |
| Dead-reckoned positions are reported as estimates grouped into segments | MS 1.5.5 |
| Offline: no cloud or cellular dependency | SPEC |
| ~~Pydantic v2 models are the single definition of every message; TypeScript types generated from them~~ | ~~SPEC~~ |

### 2.3 Backup processing path (MS 2.6.1.4)

If onboard inference does not reach at least 10 FPS with acceptable per-class accuracy, detection falls back to the laptop. Build this from day one as a config switch (`inference.backend = "hailo" | "remote"`). The remote path (Pi streams video, laptop runs YOLOv8s on ONNX or PyTorch) is also the development path before the Pi arrives.


---

## 3. Technology Stack

### 3.1 Vehicle (MS 2.1 software unit)

| Function | Tool | Source |
|:---|:---|:---|
| OS | Raspberry Pi OS, headless | MS 2.1 |
| Language | Python 3.11+ | MS 2.1 |
| IPC | ZeroMQ (PyZMQ) | MS 2.1 |
| API | FastAPI, Uvicorn, Pydantic v2 (REST + WebSocket) | MS 2.1 |
| Database | SQLite in WAL mode (logs, positions, detections) | MS 2.1 |
| Video | libx264, WebRTC through MediaMTX | MS 2.1 |
| Camera | Picamera2 / libcamera | SPEC |
| Image processing | OpenCV | MS 2.1 |
| Enhancement | LU2Net on Hailo-8 if it fits the frame budget; else red compensation + gray-world + CLAHE | MS 2.1, 1.5.4 |
| Detection | YOLOv8s, INT8, compiled to HEF, on AI HAT+ (Hailo-8, 26 TOPS, PCIe) | MS 2.1 |
| Tracking | ByteTrack | MS 2.1 |
| Stereo | Semi-global matching (OpenCV StereoSGBM) | MS 1.5.4, SPEC |
| Visual odometry | Lucas-Kanade optical flow scaled by stereo range | MS 1.5.5 |
| Tape following | OpenCV HSV color filter, yaw-only PD | MS 2.1, 2.6.2.4 |
| Serial | pyserial-asyncio, COBS framing, CRC | MS 1.5.3, SPEC |
| Service manager | systemd, auto-restart | SPEC |
| ByteTrack implementation | `supervision` package | PROPOSED |

### 3.2 Firmware

| Function | Tool | Source |
|:---|:---|:---|
| Vehicle MCU | ESP32-WROOM-32 DevKit | MS 2.4.3 |
| Framework | ESP-IDF, FreeRTOS fixed-priority preemptive tasks | MS 2.1, 1.5.3 |
| ESC output | 50 Hz PWM, 5 channels | MS 2.4.3 |
| DO probe | Modbus RTU over RS485 at 9600 baud via MAX485 | MS 2.4.4 |
| Reel controller | ESP32 with 12 V gear motor, encoder, 3.2:1 gear pair | MS 2.3.7 |
| Backup framework | Arduino-ESP32 core on the same ESP32 (an Arduino board is not allowed) | SPEC |

### 3.3 Topside

| Function | Tool | Source |
|:---|:---|:---|
| ~~Dashboard~~ | ~~Next.js, TypeScript, Tailwind CSS, shadcn/ui~~ | ~~MS 2.1~~ |
| Backend | FastAPI | MS 2.1 (Fig 2.1) |
| Maps | Leaflet, Turf.js, local MBTiles | MS 2.1 |
| ~~Pilot input~~ | ~~Gamepad (browser Gamepad API)~~ | ~~MS 2.1 (Fig 2.1), SPEC~~ |
| GPS | USB GPS, NMEA | MS 2.1 |
| Post-dive | SAHI + YOLOv8s on the laptop | MS 2.1 |
| Statistics | Python statsmodels | MS 2.6.5 |

### 3.4 ML (MS 2.1, 1.5.4, 2.6.1.4)

| Step | Detail |
|:---|:---|
| Datasets | CSIRO (COTS), Seaclear (CoralNet), KAUST and Red Sea International (Kaggle), fine-tuned on local reef images |
| Split | Train, validation, test with classes proportional; rebalance and augment the training set only, after the split |
| Test set | 10 percent test split, at least 50 labeled instances per class, same enhancement as training |
| Training | Ultralytics on a local workstation or Google Colab |
| Export | ONNX, then INT8 with real calibration images, compiled to HEF for the Hailo-8 (x86 Linux, Hailo Dataflow Compiler) |
| Metrics | TP, FP, FN, precision, recall, F1, mAP@0.5, mAP@0.5:0.95 per class; INT8 vs unquantized on PC |

### 3.5 Dev tooling (PROPOSED)

uv or pip + venv, ruff, pytest and pytest-asyncio, pnpm, ESP-IDF Unity tests, one Git monorepo.


---

## 4. Hardware Interfaces the Software Touches

### 4.1 ESP32 pin map (MS Figure 2.17, 2.18)

| GPIO | Net | Direction | Notes |
|:---|:---|:---|:---|
| 21 | I2C_SDA | I/O | 4.7 kOhm pull-up |
| 22 | I2C_SCL | Out | 4.7 kOhm pull-up |
| 25 | ESC_V1_PWM | Out | 220 Ohm series |
| 26 | ESC_V2_PWM | Out | 220 Ohm series |
| 27 | ESC_H1_PWM | Out | 220 Ohm series |
| 13 | ESC_H2_PWM | Out | 220 Ohm series |
| 23 | ESC_V3_PWM | Out | 220 Ohm series |
| 32 | LAMP_P_DIM | Out | Port lamp CC driver dim, 330 Ohm |
| 33 | LAMP_S_DIM | Out | Starboard lamp CC driver dim, 330 Ohm |
| 4 | ONEWIRE | I/O | 3x DS18B20, 4.7 kOhm pull-up |
| 14 | RS485_DE | Out | Drives MAX485 DE and RE together; 10 kOhm pull-down (receive by default) |
| 16 | RS485_RXD | In | MAX485 RO through 1k/2k divider |
| 17 | RS485_TXD | Out | MAX485 DI |
| 18 | ESP_TX1 | Out | To Pi GPIO15 RXD (header pin 10), 100 Ohm series |
| 19 | ESP_RX1 | In | From Pi GPIO14 TXD (header pin 8), 100 Ohm series |
| 34 | Leak strip | In | Input-only pin. Reads high when the strip is wet (10k to 3V3 through strip, 100k pull-down) |
| 35 | BATT4S_ALERT | In | INA226 alert, input-only pin, 10 kOhm pull-up |
| 39 | BATT2S_ALERT | In | INA226 alert, input-only pin, 10 kOhm pull-up |

Firmware notes:
- UART for the Pi: use UART1 or UART2 remapped to GPIO18 (TX) and GPIO19 (RX). Keep UART0 for the USB console.
- UART for the DO probe: the other free UART on GPIO17 (TX) and GPIO16 (RX), with GPIO14 as the RS485 direction pin. ESP-IDF's UART RS485 half-duplex mode can drive it.
- GPIO34, 35, 39 are input-only and have no internal pull-ups; the external resistors on the schematic are required.

### 4.2 I2C bus (one bus, MS 2.4.3)

| Device | Address | Data |
|:---|:---|:---|
| BNO055 IMU | 0x28 | Fused orientation (on-chip fusion), heading |
| MS5837-30BA depth | 0x76 | Pressure and temperature, depth via P = rho g h |
| BME280 internal | 0x77 | Humidity (early leak warning) |
| INA226, 4S drive pack (1 mOhm shunt) | 0x40 | Voltage, current, energy |
| INA226, 2S logic pack (10 mOhm shunt) | 0x41 | Voltage, current, energy |

### 4.3 Thrusters (MS 2.1, 2.3.2, Table 2.5)

| Drive | Position | Rotation | Port | Role |
|:---|:---|:---|:---|:---|
| V1 | Forward vertical, starboard side | CW | P1 | Heave, pitch, roll |
| V2 | Forward vertical, port side | CCW | P2 | Heave, pitch, roll |
| H1 | Axial, stern arm | CW | P3 | Surge, yaw |
| H2 | Axial, stern arm | CCW | P4 | Surge, yaw |
| V3 | Aft vertical, centreline | CW | P5 | Heave, pitch |

| Item | Value | Unit |
|:---|---:|:---|
| Supplier maximum thrust per thruster | 2.1 | kgf |
| Firmware thrust cap per thruster | 1.7 | kgf |
| Current at firmware cap (about) | 8.7 | A |
| Five thrusters together at cap (about) | 45 | A |
| Drive pack BMS limit | 60 | A |
| Side thruster spacing | 300 | mm |
| H1/H2 behind V1/V2 | 109 | mm |

ESC command (MS 1.5.2): common convention is 1500 us = stop, longer = forward, shorter = reverse (1100 to 1900 us on Blue Robotics ESCs). The ApisQueen ESC range must be confirmed on the bench (CHECK). The 1.7 kgf cap is implemented as a PWM limit derived from the thrust stand test (2.6.1.3).

### 4.4 Cameras (MS 2.1, 2.3.3)

| Item | Value |
|:---|:---|
| Units | 2x Camera Module 3 Wide (12 MP, 120 deg), behind the acrylic bow dome |
| Ports | Port camera on CAM0, starboard on CAM1 |
| Baseline | 70 mm |
| Tilt | 45 deg below horizontal |
| Settings | Autofocus locked; exposure and white balance set manually and identically on both |
| Sync | In software (pair by sensor timestamp) |
| Detection camera | Port (CAM0) |
| In-water vertical view | about 53 deg |
| Ground coverage at 1.10 m standoff | about 0.41 m to 3.6 m ahead; view centre meets the reef about 1.2 m ahead |
| Calibration | In water, through the dome (air calibration is not valid) |

### 4.5 Water quality (MS 2.3.4, 2.4.4)

| Sensor | Interface | Behavior |
|:---|:---|:---|
| 3x DS18B20 | 1-Wire on GPIO4 | Report the median of the three; plus or minus 0.5 degC each; 9 to 12 bit, 93.75 to 750 ms conversion |
| LUMINSENS LMS-DO10A optical DO | RS485 Modbus RTU, 9600 baud | Up to about 120 s to settle, so DO is reported as an average per transect segment; powered from the 4S bus (9 to 24 V) |

The Modbus register map, slave address, and scaling of the LMS-DO10A are OPEN (read from the datasheet).

### 4.6 Lamps (MS 2.3.3, 2.4.4)

Two sealed COB pods, 1,000 to 2,000 lm total, CRI 90 or more, constant-current drivers dimmed by PWM. Brightness follows camera exposure. Lamps stay off until the sensors confirm the vehicle is underwater (pods overheat in air).

### 4.7 Power and switching (MS 2.3.5, 2.4.1)

| Item | Value |
|:---|:---|
| Drive pack | 4S3P Li-ion (Molicel P28A), 14.8 V nominal, 60 A BMS; feeds ESCs, lamps, DO probe |
| Logic pack | 2S2P Li-ion, 15 A BMS, Hobbywing UBEC 5 V 5 A; feeds Pi 5, AI HAT+, cameras, ESP32 |
| Switching | MOSFET switches enabled by the switch loop plug on P11 (fit to power on, remove to power off) |
| Monitoring | INA226 on each pack to the ESP32 |
| Charge level before a dive | Drive pack to 4.0 V per cell |
| Run time estimate | 82 min cruising (drive), 183 min (logic) |

Because power comes on the moment the loop plug is fitted, the vehicle can boot on deck at any time. Firmware must start with thrusters stopped and lamps off.

### 4.8 Network (MS 2.4.2)

| Item | Value | Source |
|:---|:---|:---|
| Link | Pi Ethernet forced to 100BASE-TX (100 Mbit/s), two pairs, required by the reel slip ring | MS 2.4.2 |
| Live load | One 720p stream at about 2 Mbit/s plus 10 Hz telemetry | MS 2.4.2 |
| Pi static IP | 192.168.2.2 | SPEC |
| Laptop static IP | 192.168.2.1 | PROPOSED |
| Vehicle API port | 8000 | PROPOSED |
| MediaMTX WebRTC | 8889 (MediaMTX default) | PROPOSED |
| Topside API and dashboard | http://localhost:8100 | PROPOSED |

Force the link speed on the Pi, for example with `ethtool -s eth0 speed 100 duplex full autoneg off` in a systemd unit or NetworkManager profile, and verify on the real slip ring.


---

## 5. Operating Modes and Flow

### 5.1 Modes (MS 2.5, Table 2.6)

The manuscript defines exactly three operating modes. The dashboard selects one; the Pi passes it to the ESP32 as a MODE message.

| Mode | Behavior |
|:---|:---|
| STABILIZE | Holds depth (or standoff), heading, pitch and roll. The operator adjusts the setpoints from the dashboard (gamepad or buttons). |
| TRANSECT | Runs a straight line to the set length and heading at survey speed while holding standoff, then stops at the end point. Follows the tape when visible, holds the last heading when not. |
| SURFACE | Ascends to the surface while the reel takes up the tether at 0.3 m/s. |

There is no MANUAL mode in the manuscript. The gamepad in Figure 2.1 nudges STABILIZE setpoints (PROPOSED mapping in Section 10.3).

PROPOSED firmware-internal state, not an operator mode: SAFE (boot and post-failsafe), thrusters stopped, lamps off. The vehicle leaves SAFE only when the Pi sends a mode after the dashboard's preflight is complete.

### 5.2 Dive flow (MS Figures 2.20 to 2.22)

Before the dive:
1. Prepare the offline map; confirm the partner's written testing notice and permits.
2. Charge the drive pack to 4.0 V per cell and charge the logic pack.
3. Set up reel, buoy, floats; connect tether, laptop, reel controller.
4. Fit the switch loop plug (P11) to power on.
5. Calibrate BNO055 with thrusters and batteries installed; check in-water stereo calibration; verify trim.
6. All services healthy? If not, troubleshoot and restart the failed service, then repeat.
7. Record the launch GPS fix.
8. Select mission, transect length, and heading.

During the dive:
1. Lower LARIS; lamps switch on once submerged.
2. Descend in STABILIZE to 1.10 m standoff (10 m depth limit).
3. Start TRANSECT; the reel pays out automatically.
4. Loop: transect and standoff loop, detection and counting, log to microSD, send 10 Hz telemetry and video.
5. If a failsafe triggers, the watchdog takes over and the dive ends.
6. At the end point: run another pass with a new length and heading, or end.

After the dive:
1. SURFACE (reel takes up at 0.3 m/s), or the vehicle has already floated up after a failsafe.
2. Cut lamp power; recover LARIS, buoy, and equipment.
3. Download the dive database and keyframes over the tether.
4. Run post-dive analysis.
5. Export the dive report (CSV and map image) and share with Reef Without Borders.


---

## 6. Algorithms

### 6.1 Transect and standoff loop (MS Figure 2.23)

Runs about 10 times per second on each stereo frame pair. Order of checks:

1. No valid stereo range within the last 1 s: climb slowly at 0.1 m/s.
2. Otherwise compute camera height and standoff:

$$
h = R \sin(\alpha + \theta)
$$

where R is the stereo range along the centre ray, alpha = 45 deg camera tilt, theta = pitch from the IMU (nose-down positive).

$$
s = h - 0.117 \ \text{m}
$$

0.117 m is the drop from the camera centres to the DO probe underside, the lowest point of the vehicle (hull band outer radius 85 mm + 3 mm clamp wall + 33 mm probe, camera centres 4 mm below the hull axis). At the 1.10 m command, h is about 1.22 m and R is about 1.72 m.

3. Store reef depth (vehicle depth + h) in a 10 s buffer. Storing seafloor depth keeps it valid if the vehicle changes depth.
4. Standoff below 1.00 m: full upward thrust until standoff reaches 1.10 m.
5. Speed below 0.05 m/s or reversing: hold depth, never descend (the reef under the body is not seen live).
6. Otherwise set the depth setpoint to the buffered reef depth under the probes minus 1.10 m, applied after the look-ahead delay:

$$
t_d = \frac{L_a}{v}
$$

where L_a is the horizontal look-ahead (m) between where the view centre meets the reef (about 1.2 m ahead at 1.10 m standoff) and the probe tips, and v is measured speed. L_a is CHECK: measure it from the final CAD.

7. Depth at the 10 m limit: block further descent.
8. Heading: transect tape in view, yaw toward the tape (HSV filter, PD control); tape not in view, hold the last heading.
9. ESP32 mixes thrust at 50 Hz: V1, V2, V3 for depth, pitch, roll; H1, H2 for surge and yaw.

Standoff error budget (MS Table 2.4):

| Source | Error (mm) |
|:---|---:|
| Stereo range (0.25 px disparity) | 6 |
| Pitch (1 deg IMU error) | 21 |
| Dome refraction residual after in-water calibration | 10 |
| Combined, root sum of squares | 24 |

### 6.2 Tape following (MS 2.6.2.4)

HSV filter finds the tape; its sideways offset becomes a heading correction sent to the ESP32. Yaw only:

$$
u_{yaw} = K_p \, e + K_d \, \frac{de}{dt}
$$

If the tape is lost, hold the last heading and reacquire it past the gap. Log: offset, heading error, times lost, drift while lost, whether reacquired.

### 6.3 Detection and counting (MS Figure 2.24)

1. Read frame from CAM0.
2. Enhance (LU2Net, or red compensation, gray-world, CLAHE).
3. Resize to 640 x 640, run YOLOv8s INT8 on the Hailo-8.
4. If detections: ByteTrack assigns track IDs.
5. A COTS with a new track ID adds 1 to the COTS count.
6. Tag each detection with estimated position, reef depth, temperature, and DO.
7. Log to SQLite; send to the dashboard with the frame ID.
8. About once per second, save a full-resolution keyframe to microSD.

Enhancement fallback (MS Eq. 1.12), RGB normalized 0 to 1:

$$
R_c = R + \alpha \, (\bar{G} - \bar{R}) \, (1 - R) \, G
$$

then gray-world white balance, then CLAHE on the L channel of LAB (SPEC: clip 2.0, tiles 8 x 8). Put this in one shared module imported by both the vehicle and the training pipeline.

### 6.4 Turbidity and runoff flag (MS 2.6.3.5)

Camera turbidity measure = RMS contrast of the luminance channel of each inference frame, computed before enhancement, averaged over each transect segment, with the lamp level logged:

$$
C_{rms} = \sqrt{\frac{1}{N} \sum_{i=1}^{N} (Y_i - \bar{Y})^2}
$$

with Y the luminance scaled 0 to 1. A segment gets the runoff flag when its contrast falls below a threshold found in test 2.6.3.5 (threshold OPEN until that test).

### 6.5 Position estimate (MS 2.1, 1.5.5)

Position = boat GPS fix at deployment + IMU heading + stereo visual odometry distance + pressure depth, cross-checked by the reel's rotary encoder payout. Report positions as estimates grouped into segments. Visual odometry degrades on bare sand, in turbidity, and with fish in frame; log a VO quality value so tests 2.6.2.3 and 2.6.3.2 can explain errors.

### 6.6 Post-dive analysis (MS Figure 2.26)

1. Load the downloaded dive database and keyframes.
2. Recheck keyframes with SAHI and YOLOv8s on the laptop.
3. Merge live and SAHI detections; remove duplicates by track ID, position, and time.
4. Divide the transect into fixed-length segments (default 5 m, matching the 5 m tape markers; shorten only if measured position error allows, MS 2.6.3.2).
5. Per segment: bleached share, mean temperature, mean DO, COTS count, debris count, turbidity and runoff flag.

$$
B = \frac{N_{bleached}}{N_{healthy} + N_{bleached}}
$$

6. Build the coral status heatmap.
7. Compute COTS count, surveyed area, and density:

$$
A = L \times W
$$

$$
D = \frac{N \times 10{,}000}{A}
$$

where L is transect length covered (m), W is the swath width measured in the pool (2.6.2.2; about 2.5 m assumed), N is COTS counted, D is COTS per hectare.

8. Outbreak decision, combining all field dives:

| Condition | Report |
|:---|:---|
| Combined area below 0.1 ha (1,000 m2) | Count and area; no flag (area too small) |
| Area at least 0.1 ha and density at or above the 10 to 15 per hectare threshold | Raise the outbreak flag for diver confirmation |
| Area at least 0.1 ha and density below threshold | Count, area, density; no flag |

The manuscript gives the threshold as a band. PROPOSED: config `cots_flag_threshold_per_ha = 10` (lower bound), and show "above upper bound" when density is 15 or more. Confirm with the team. With a 2.5 m swath, 0.1 ha is about 16 passes of the 25 m tape.

9. Export a dive report (CSV and map image).


---

## 7. Failsafe Watchdog (MS Figure 2.25)

Runs on the ESP32 at 10 Hz, in this order:

| Condition | Class | Action |
|:---|:---|:---|
| Leak detected (leak strip) | Ends the dive | Stop all thrusters, lamps off, alert topside, float up, log event |
| Pi heartbeat lost for 0.5 s | Ends the dive | Same |
| Tether link lost (reported by the Pi) | Ends the dive | Same |
| Battery at 3.3 V per cell | Ends the dive | Same |
| Battery at 3.5 V per cell | Warning only | Low-battery warning to topside; dive continues |
| Internal humidity rising (BME280) | Warning only | Early leak warning to topside; dive continues |
| Depth at the 10 m limit | Depth limit | Block descent and climb |

Pack thresholds from per-cell values:

| Pack | Warn (V) | End dive (V) |
|---:|---:|---:|
| 4S drive | 14.0 | 13.2 |
| 2S logic | 7.0 | 6.6 |

Use a short debounce (PROPOSED 2 s below threshold) so thruster current sag does not end a dive.

Other safety behavior:
- Lamps off until submerged; cut lamp power at the end (MS 2.3.3, 2.5).
- Standoff rules from Section 6.1 live in the ESP32 control loop.
- Response target: thrusters stopped within the 500 ms heartbeat timeout (MS 2.6.2.7).

OPEN:
- How the Pi decides "tether link lost": PROPOSED, no /ws/control message (the topside heartbeat) for 2 s, plus Ethernet carrier loss. The topside API should send its own heartbeat so a refreshed browser tab does not end a dive.
- "Humidity rising" rule: PROPOSED, rise of more than 5 percentage points above the value at dive start, or more than 1 point per minute.


---

## 8. Interfaces and Data Contracts

### ~~8.1 Pydantic models (PROPOSED, built on the manuscript's fields)~~

```python
from typing import List, Literal, Optional
from pydantic import BaseModel, Field

Mode = Literal["STABILIZE", "TRANSECT", "SURFACE"]          # MS Table 2.6
Mission = Literal["REEF_ASSESSMENT", "COTS_FLAGGING"]        # MS 2.5
Label = Literal["healthy_coral", "bleached_coral", "cots", "marine_debris"]  # MS 1.4

class Attitude(BaseModel):
    roll_deg: float
    pitch_deg: float                     # nose-down positive (MS Eq. 1.17)
    yaw_deg: float

class Detection(BaseModel):
    class_id: int                        # 0 healthy, 1 bleached, 2 cots, 3 debris
    label: Label
    confidence: float = Field(..., ge=0.0, le=1.0)
    box: List[float] = Field(..., min_length=4, max_length=4)  # normalized [xc, yc, w, h]
    track_id: Optional[int] = None
    range_m: Optional[float] = None

class ThrusterState(BaseModel):
    v1_pct: float = Field(..., ge=-100, le=100)
    v2_pct: float = Field(..., ge=-100, le=100)
    h1_pct: float = Field(..., ge=-100, le=100)
    h2_pct: float = Field(..., ge=-100, le=100)
    v3_pct: float = Field(..., ge=-100, le=100)

class PackState(BaseModel):              # from INA226
    voltage_v: float
    current_a: float
    energy_wh: float

class TelemetryPayload(BaseModel):
    timestamp: float
    frame_id: int
    mode: Mode
    mission: Mission
    depth_m: float = Field(..., ge=0.0, le=15.0)
    commanded_standoff_m: float
    standoff_m: Optional[float] = None   # lowest point (DO probe underside) to reef
    stereo_valid: bool
    reef_depth_m: Optional[float] = None
    speed_mps: Optional[float] = None    # visual odometry
    vo_quality: Optional[float] = None
    heading_deg: float = Field(..., ge=0.0, lt=360.0)
    attitude: Attitude
    tape_in_view: bool
    tape_offset_px: Optional[float] = None
    water_temp_c: Optional[float] = None # median of 3 DS18B20
    dissolved_oxygen_mg_l: Optional[float] = None
    internal_humidity_pct: Optional[float] = None
    drive_pack: PackState
    logic_pack: PackState
    leak_detected: bool
    lamp_pct: float = Field(..., ge=0, le=100)
    turbidity_rms: Optional[float] = None
    thrusters: ThrusterState
    along_track_m: float
    est_lat: Optional[float] = None
    est_lon: Optional[float] = None
    cots_count: int = 0
    area_surveyed_m2: float = 0.0
    failsafe_flags: List[str] = []
    detections: List[Detection]

class SetpointNudge(BaseModel):          # gamepad in STABILIZE
    surge: float = Field(..., ge=-1.0, le=1.0)
    heave_rate: float = Field(..., ge=-1.0, le=1.0)
    yaw_rate: float = Field(..., ge=-1.0, le=1.0)

class ControlCommand(BaseModel):
    type: Literal["nudge", "set_mode", "set_mission", "start_transect",
                  "set_standoff", "set_launch_fix", "lamp_override", "heartbeat"]
    nudge: Optional[SetpointNudge] = None
    mode: Optional[Mode] = None
    mission: Optional[Mission] = None
    transect_length_m: Optional[float] = Field(None, gt=0)    # capped by usable tether in config
    transect_heading_deg: Optional[float] = Field(None, ge=0, lt=360)
    standoff_m: Optional[float] = Field(None, ge=1.0, le=2.0) # tests use 1.10, 1.30, 1.50, 2.00
    launch_lat: Optional[float] = None
    launch_lon: Optional[float] = None
    lamp_pct: Optional[float] = Field(None, ge=0, le=100)
```

`set_standoff` exists because the tests command 1.10, 1.30, 1.50 m (pool, 2.6.2.2) and 1.10, 1.50, 2.00 m (field, 2.6.3.3). The firmware still enforces the 1.00 m floor regardless of command.

~~Generate TypeScript types from `model_json_schema()` with json-schema-to-typescript (SPEC). Wrap WebSocket messages as `{"type": "telemetry" | "event" | "health", "data": {...}}` (PROPOSED).~~

### 8.2 Vehicle API

| Endpoint | Type | Purpose | Source |
|:---|:---|:---|:---|
| /ws/telemetry | WebSocket, 10 Hz | TelemetryPayload, events | MS 2.5, SPEC |
| /ws/control | WebSocket | ControlCommand; also the topside heartbeat | SPEC |
| /api/health | GET | Per-service status for the "all services healthy" check (MS Fig 2.20), SoC and Hailo temperatures, FPS, disk free | MS 2.5, SPEC |
| /api/services/{name}/restart | POST | "Restart failed service" from the dashboard (MS Fig 2.20) | PROPOSED |
| /api/dives | GET | List dives | PROPOSED |
| /api/dive/{id}/download | GET | Dive database and keyframes | MS 2.5, SPEC |

### 8.3 Pi to ESP32 serial protocol

Physical (MS 2.4.2, 2.4.3): Pi GPIO14 TXD (pin 8) to ESP32 GPIO19, ESP32 GPIO18 to Pi GPIO15 RXD (pin 10), 100 Ohm series each. On the Pi 5 enable it with `dtparam=uart0=on` (appears as /dev/ttyAMA0; verify on the board).

Framing (MS 1.5.3, SPEC): message type (1 byte) + sequence (1 byte) + payload + CRC, COBS-encoded, terminated by 0x00. Baud 921600 (SPEC).

PROPOSED details: CRC-16/CCITT-FALSE (poly 0x1021, init 0xFFFF) over type + seq + payload, little-endian, IEEE 754 float32, packed structs, NaN = no valid value.

| ID | Message | Direction | Rate | Payload (PROPOSED) |
|:---|:---|:---|---:|:---|
| 0x01 | SETPOINT | Pi to ESP32 | 20 Hz | f32 surge; f32 target_depth_m; f32 target_heading_deg; u8 heading_source (0 hold, 1 tape) |
| 0x02 | MODE | Pi to ESP32 | on change | u8 mode (0 SAFE, 1 STABILIZE, 2 TRANSECT, 3 SURFACE); f32 commanded_standoff_m |
| 0x03 | AUX | Pi to ESP32 | 10 Hz | f32 standoff_m; u8 stereo_valid; f32 reef_depth_under_probes_m; f32 speed_mps; f32 exposure; u8 submerged_hint |
| 0x04 | HEARTBEAT | Pi to ESP32 | 5 Hz | u8 flags (bit0 vision ok, bit1 core ok, bit2 tether link ok, bit3 overheating) |
| 0x81 | STATE | ESP32 to Pi | 50 Hz | f32 depth_m; f32 roll; f32 pitch; f32 yaw; i8 thr_pct[5]; f32 temp_c; f32 do_mg_l; f32 humidity_pct; f32 drive_v; f32 drive_a; f32 logic_v; f32 logic_a; u8 leak; u16 failsafe_bits; u8 mode; u8 lamp_pct |
| 0x82 | EVENT | ESP32 to Pi | on event | u16 code; u8 level; f32 value |

PROPOSED `failsafe_bits`: bit0 leak, bit1 pi_heartbeat_lost, bit2 tether_lost, bit3 batt_end, bit4 batt_warn, bit5 humidity_warn, bit6 depth_limit, bit7 standoff_floor, bit8 stereo_invalid_climb, bit9 slow_hold.

Keep message IDs and layouts in one `protocol.yaml` that generates both the Python codec and the C header.

### 8.4 ZeroMQ topics (PROPOSED)

| Topic | Publisher | Content |
|:---|:---|:---|
| det | vision | frame_id, ts, detections, cots_count |
| stereo | vision | ts, centre-ray range R or null |
| vo | vision | ts, along-track delta, speed, quality |
| tape | vision | ts, in_view, offset, heading error |
| img | vision | ts, exposure, turbidity_rms (pre-enhancement) |
| cmd | core | mission, dive id, recording on/off |

laris-core combines the stereo range with the latest ESP32 depth and pitch to compute h, s, and reef depth, owns the 10 s buffer, and sends AUX. This keeps vision free of vehicle state.

Camera ownership (design gap from the earlier spec): only one process can open a camera. The vision service owns both cameras and feeds the CAM0 main stream to an ffmpeg (libx264) subprocess that pushes RTSP to MediaMTX. The video service only runs MediaMTX. The 2.6.2.6 test (stop vision on purpose) must still show telemetry and control running.

### 8.5 Onboard SQLite (MS 2.1 tables PROPOSED)

```sql
CREATE TABLE dives (id INTEGER PRIMARY KEY, started_at REAL, ended_at REAL,
  launch_lat REAL, launch_lon REAL, mission TEXT, settings_json TEXT);
CREATE TABLE telemetry (dive_id INTEGER, ts REAL, mode TEXT,
  depth_m REAL, commanded_standoff_m REAL, standoff_m REAL, stereo_valid INTEGER,
  reef_depth_m REAL, speed_mps REAL, vo_quality REAL,
  heading_deg REAL, roll_deg REAL, pitch_deg REAL,
  tape_in_view INTEGER, tape_offset_px REAL,
  along_track_m REAL, est_lat REAL, est_lon REAL,
  lamp_pct REAL, turbidity_rms REAL,
  v1 REAL, v2 REAL, h1 REAL, h2 REAL, v3 REAL,
  drive_v REAL, drive_a REAL, logic_v REAL, logic_a REAL,
  leak INTEGER, humidity_pct REAL, soc_temp_c REAL, hailo_temp_c REAL, fps REAL);
CREATE TABLE detections (id INTEGER PRIMARY KEY, dive_id INTEGER, ts REAL, frame_id INTEGER,
  class_id INTEGER, label TEXT, confidence REAL, xc REAL, yc REAL, w REAL, h REAL,
  track_id INTEGER, range_m REAL, along_track_m REAL, est_lat REAL, est_lon REAL,
  reef_depth_m REAL, temp_c REAL, do_mg_l REAL, source TEXT DEFAULT 'live');
CREATE TABLE keyframes (id INTEGER PRIMARY KEY, dive_id INTEGER, ts REAL, frame_id INTEGER,
  path TEXT, along_track_m REAL, est_lat REAL, est_lon REAL, reef_depth_m REAL);
CREATE TABLE water_quality (dive_id INTEGER, ts REAL, depth_m REAL,
  temp_c REAL, temp_tip1 REAL, temp_tip2 REAL, temp_tip3 REAL, do_mg_l REAL);
CREATE TABLE events (id INTEGER PRIMARY KEY, dive_id INTEGER, ts REAL,
  level TEXT, code TEXT, message TEXT);
```

The extra telemetry columns exist because the tests and regression models need them (Section 11).


---

## 9. Vehicle and Firmware Implementation Notes

### 9.1 Pi services (PROPOSED names)

| Service | Job |
|:---|:---|
| laris-vision | Cameras, enhancement, Hailo inference, ByteTrack, stereo, VO, tape, turbidity, keyframes, ffmpeg feed |
| laris-core | FastAPI, serial link, reef-depth buffer, mission logic, logging, link watchdog |
| laris-video | MediaMTX |

All start at boot with automatic restart. Install notes: Picamera2 and the Hailo runtime come from apt on Raspberry Pi OS, so create the venv with `--system-site-packages`; the HailoRT version on the Pi must match the version the HEF was compiled for.

Thermal: the cooling path needs water around the aluminum aft plug (MS 1.5.2, 2.3.5). PROPOSED: cap inference to 1 FPS when depth is under 0.3 m unless a bench override is set. Log SoC and Hailo temperatures; design expects 54 to 58 degC in 30 degC water, below the 80 degC throttle point.

### 9.2 ESP32 tasks

| Task | Rate (Hz) | Source |
|:---|---:|:---|
| Control loop and thrust mixing | 50 | MS 2.4.3, 2.5 |
| Failsafe watchdog | 10 | MS Fig 2.25 |
| Fast sensors (MS5837, BNO055) | 50 | SPEC |
| Slow sensors (DS18B20, DO Modbus, BME280, INA226) | 1 | SPEC |
| Serial link | 50 | SPEC |
| Lamp loop | 10 | SPEC |

Never block the control loop on the DS18B20 conversion (up to 750 ms) or a Modbus timeout.

### 9.3 Thrust allocation (MS Eq. 1.7)

$$
\tau = T u
$$

Implement T as a configurable matrix so signs and gains change without reflashing (PROPOSED).

| Command | V1 | V2 | V3 | H1 | H2 |
|:---|:---|:---|:---|:---|:---|
| Heave up | + | + | + (k x V1) | 0 | 0 |
| Pitch nose up | + | + | - | 0 | 0 |
| Roll | + | - | 0 | 0 | 0 |
| Surge forward | 0 | 0 | 0 | + | + |
| Yaw | 0 | 0 | 0 | + | - |

k (V3 share for level heave) depends on the final thruster positions relative to the CG (X170 in Figure 2.7). CHECK from the final CAD. Confirm every sign on the bench (2.6.1.3 commands each row and observes direction). Clamp every output to the 1.7 kgf cap while keeping ratios.

### 9.4 PID (MS Eq. 1.11)

$$
u(t) = K_p e(t) + K_i \int_0^t e(\tau) \, d\tau + K_d \frac{de(t)}{dt}
$$

Separate loops for depth (pressure), pitch, roll, heading (IMU). The integral term is needed: the vehicle is slightly positive, so the vertical thrusters push down for the whole dive (MS 2.1). Gains tuned in the pool (2.6.2.2) with 0.5 m to 1.0 m depth steps; store gains in NVS and log them.

### 9.5 BNO055

On-chip fusion. Calibrate after assembly with thrusters and batteries in place (hard- and soft-iron); store and restore calibration offsets (PROPOSED).

### 9.6 Boat reel controller (MS 2.3.7; formulas from CAD)

Hardware: Ø120 mm drum, Ø240 mm flanges, 45 m of cable, 12 V gear motor with encoder, 3.2:1 gear pair, Ethernet slip ring, ESP32 in a box beside the drum. Pays out and winds in from the drone's distance from the boat, its depth, and its height above the coral; keeps loose cable at least 0.5 m above the coral. SURFACE take-up at 0.3 m/s.

CAD control law (consistent with the manuscript):

$$
L = R + d + s + L_0
$$

$$
s = \min\left(0.5 + 0.03 R, \ \ 2 \times (a - 0.5)\right)
$$

where R is horizontal range, d depth, a height above coral, L0 the drum-to-water run. CAD tension limits (normal ceiling 8 N, overload 15 N for 2 s) and states (FOLLOW, PAY OUT, TAKE UP, HOLD, FREE-WHEEL) carry over; tether wet weight and drum geometry must be redone for the manuscript reel (CHECK). Log payout vs target and tension for test 2.6.3.8.


---

## 10. Topside

### 10.1 Dashboard screens (PROPOSED, driven by MS 2.5 and 2.6.4.1)

The users in Phase 4 are LGU officers, MPA watchers and citizen guardians, so the dashboard must be usable without the team.

| Screen | Content |
|:---|:---|
| ~~Preflight~~ | ~~Checklist mirroring Figure 2.20: map loaded, packs charged, reel connected, power on, compass calibrated, stereo check, trim, all services healthy (with restart buttons), launch GPS fix, mission, length, heading~~ |
| ~~Dive~~ | ~~Live video with detection overlay (matched by frame ID), depth, standoff, reef depth, heading, tape in view, temperature, DO, both packs, leak, humidity, lamp, mode buttons, COTS count, area, outbreak status, reel state, map with estimated track~~ |
| ~~Alerts~~ | ~~Every failsafe and warning as a clear banner with plain-language text~~ |
| ~~Post-dive~~ | ~~Download progress, SAHI recheck, heatmap per segment, COTS report, export CSV and map image~~ |

~~Instrumentation for Phase 4 metrics (PROPOSED): timestamp "setup started" and "ready to dive" (setup time), count crashes, disconnections and unplanned surfacings per session (stability), log task completion events (task success rate).~~

~~High-contrast dark theme with large touch targets; Chrome or Edge on localhost so the Gamepad API works without HTTPS (SPEC).~~

### 10.2 Topside API

Serves the static dashboard, MBTiles tiles, the USB GPS fix (NMEA), the reel bridge (sends range, depth, height above coral, surface command to the reel ESP32 over USB; returns reel state, payout, tension), the dive store, and post-dive jobs.

### 10.3 Gamepad (PROPOSED)

| Input | Action in STABILIZE |
|:---|:---|
| ~~Left stick vertical~~ | ~~Surge~~ |
| ~~Left stick horizontal~~ | ~~Heading setpoint rate~~ |
| ~~Right stick vertical~~ | ~~Depth or standoff setpoint rate~~ |
| ~~Buttons~~ | ~~Mode changes, lamp override~~ |

~~Send at 20 Hz on /ws/control; every message also counts as the topside heartbeat.~~

### ~~10.4 Dive report CSV (PROPOSED, from MS 2.6.3.2)~~

~~One row per segment: segment index, start and end along-track (m), estimated lat and lon, mean reef depth, commanded and mean measured standoff, mean temperature, mean DO, healthy count, bleached count, bleached share, COTS count, debris count, mean turbidity, runoff flag, mean lamp level. Plus a summary block: total COTS, total area, density with its area, outbreak status.~~


---

## 11. What the Tests Need From the Software

Every metric below must be logged automatically, or the Chapter 3 tables cannot be produced.

| Test (MS) | Software must log or provide |
|:---|:---|
| 2.6.1.1 Pressure and leak | BME280 humidity before and after; leak strip state; time from leak detection to thruster stop, lamp off, topside alert |
| 2.6.1.2 Sensor calibration | Raw and calibrated readings at set points; BNO055 heading; per-tip DS18B20 and median |
| 2.6.1.3 Thrust and telemetry | Per-row mixer test command; thruster outputs, depth, attitude, pack voltages vs commands; STATE rate and dashboard rate |
| 2.6.1.4 Inference | Per-class precision, recall, F1, mAP@0.5, mAP@0.5:0.95 (INT8 and unquantized); ms per frame and FPS over 10 min |
| 2.6.2.1 Buoyancy | Resting pitch and roll; time to surface with thrusters off |
| 2.6.2.2 Depth hold and standoff | PID gains per iteration; step response (steady-state error, overshoot, settling time); standoff error mean and SD, lowest standoff, floor violations; safety rules triggered; swath width; 36 factorial runs (standoff 1.10, 1.30, 1.50 m; speed 0.15, 0.25, 0.35 m/s; obstacle 0.10, 0.20 m) with RMS standoff error, lowest standoff, mean drive-pack power |
| 2.6.2.3 Waypoint navigation | Heading deviation, sideways drift, end-point error, estimated vs measured along-track distance, overrun past end point or lane |
| 2.6.2.4 Line following | Tape offset, heading error, times lost, drift while lost, reacquired, full length done |
| 2.6.2.5 Battery | 4S and 2S voltage, current, power vs time until alert; alert and cutoff events; energy per transect |
| 2.6.2.6 Software performance | 30 min run: FPS, CPU, memory, AI HAT+ power (logic-pack power with detection running minus paused, 5 min each), energy per frame, Hailo, SoC, ESC temperatures, throttling, restarts, telemetry rows vs expected at 10 Hz |
| 2.6.2.7 Wired connection | Timestamp on every telemetry message; latency over 100 samples; download time and integrity; link-loss response time |
| 2.6.3.1 Current resistance | VO speed vs commanded, heading error, tape offset, share on tape vs heading hold, standoff error, thruster output, reel tension, transect completed |
| 2.6.3.2 Map scaling | Estimated position at each 5 m marker; per-segment heatmap values with temperature and DO |
| 2.6.3.3 AI robustness | Same keyframes with and without enhancement; depth, time of day, lamp level; per-segment F1 with commanded and measured standoff (Model M1) |
| 2.6.3.5 Turbidity | Valid stereo range share, tape-in-view share, lamp level, turbidity measure and runoff flag per segment |
| 2.6.3.6 COTS accuracy | COTS count from unique track IDs; detections before and after SAHI |
| 2.6.3.7 Outbreak | Combined count, area, density, flag across dives |
| 2.6.3.8 Connection | Telemetry rate, dropouts, video latency, reel states, payout vs target, tension, download time |
| 2.6.4.1 Usability | Setup time, task success, crashes, disconnections, unplanned surfacings |
| 2.6.5 Statistics | Per-run and per-segment tables ready for statsmodels (Models M1 to M5) |

PROPOSED: a `postdive/export_tests.py` that writes one CSV per test from the dive databases, so analysis in statsmodels starts from clean tables.


---

## 12. Verification Targets (MS)

| Metric | Target | Unit | Source |
|:---|---:|:---|:---|
| Onboard inference rate (minimum) | 10 | FPS | 2.6.1.4 |
| Telemetry rate on the dashboard | 10 | Hz | 2.6.1.3 |
| ESP32 control loop | 50 | Hz | 2.6.1.3 |
| Glass-to-glass video latency (maximum) | 250 | ms | 2.6.2.7 |
| Thrusters stopped after heartbeat loss (maximum) | 500 | ms | 2.6.2.7 |
| Commanded standoff | 1.10 | m | 2.3 |
| Standoff floor | 1.00 | m | 2.3 |
| Standoff error (combined estimate) | 24 | mm | 2.3.3 |
| Operating depth limit | 10 | m | 2.3 |
| Tether length | 45 | m | 2.3.7 |
| Software run without gaps | 30 | min | 2.6.2.6 |
| Expected SoC temperature in 30 degC water, low | 54 | degC | 2.3.5 |
| Expected SoC temperature in 30 degC water, high | 58 | degC | 2.3.5 |
| Minimum area before outbreak flag | 0.1 | ha | 2.6.3.7 |
| Outbreak threshold, low | 10 | COTS per ha | 1.4 |
| Outbreak threshold, high | 15 | COTS per ha | 1.4 |


---

## 13. Configuration Defaults (`vehicle/config/laris.toml`, PROPOSED file)

| Parameter | Default | Unit | Status |
|:---|---:|:---|:---|
| Commanded standoff | 1.10 | m | MS |
| Standoff floor | 1.00 | m | MS |
| Camera tilt | 45 | deg | MS |
| Camera-to-lowest-point offset | 0.117 | m | MS (CHECK on build) |
| Stereo baseline | 70 | mm | MS |
| No valid stereo range timeout | 1 | s | MS |
| Climb rate when stereo invalid | 0.1 | m/s | MS |
| Slow or reversing threshold | 0.05 | m/s | MS |
| Reef depth buffer | 10 | s | MS |
| Look-ahead L_a | 1.2 | m | CHECK |
| Survey speed | 0.25 | m/s | MS (2.6.2.2) |
| Depth limit | 10 | m | MS |
| Thrust cap per thruster | 1.7 | kgf | MS |
| Battery warning per cell | 3.5 | V | MS |
| Battery end-dive per cell | 3.3 | V | MS |
| Pi heartbeat timeout | 0.5 | s | MS |
| Tether link timeout | 2 | s | OPEN (value PROPOSED) |
| Heatmap segment length | 5 | m | MS (2.6.3.2) |
| Swath width | 2.5 | m | CHECK (measured in 2.6.2.2) |
| Minimum area for outbreak flag | 1,000 | m2 | MS |
| Outbreak flag threshold | 10 | COTS per ha | PROPOSED reading of MS |
| Runoff turbidity threshold | none | RMS contrast | OPEN (2.6.3.5) |
| Keyframe rate | 1 | per s | MS |
| Inference input | 640 | px | MS |
| Telemetry rate | 10 | Hz | MS |
| Video | 720p, about 2 Mbit/s | | MS |
| Reel take-up on SURFACE | 0.3 | m/s | MS |
| Minimum tether clearance above coral | 0.5 | m | MS |
| CLAHE clip limit | 2.0 | | SPEC |
| V3 level-heave share k | none | ratio | CHECK |

Snapshot the config into `dives.settings_json` at every dive start.


---

## 14. Build Order Against the Gantt (MS Table 2.2)

| Checking | Due | Software scope |
|:---|:---|:---|
| Increment 1 (40 percent) | Dec week 3 | OpenCV preprocessing and baseline YOLO training; dataset curation and annotation |
| Increment 2 (60 percent) | Dec week 4 | Edge AI integration (HEF on Hailo), telemetry and GUI backend, thruster PWM and AI latency benchmark, sensor calibration code |
| Increment 3 (80 percent) | Feb week 2 | Pool: buoyancy trim, PID depth hold, waypoint and transect line-following, onboard real-time inference and battery test |
| Increment 4 (100 percent) | Apr weeks 2 to 4 | Field tests, 2D heatmap generation, usability testing, final documentation |

Fastest path to Increment 2 (PROPOSED): ~~contracts package~~, serial codec, a mock ESP32 on a pseudo-terminal, laris-core with /ws/telemetry, ~~dashboard HUD on mock data~~, HEF compiled and benchmarked on the Pi, ESC PWM test firmware with the 1.7 kgf cap.


---

## 15. Repository Layout (PROPOSED)

```
laris/
  contracts/        Pydantic models, protocol.yaml, generated TS and C header
  vehicle/          laris_core, laris_vision, laris_video, config, systemd
  firmware/         vehicle-esp32, reel-esp32 (ESP-IDF)
  topside/          api (FastAPI), dashboard (Next.js)
  postdive/         SAHI recheck, merge, heatmap, COTS, report, test exports
  ml/               train, export (ONNX, HEF), shared enhancement module
  tools/            mock_esp32, replay, stereo calibration
```


---

## 16. Manuscript Items to Reconcile

Found while building this handoff. The software side needs the first three settled.

| Item | Where | Issue |
|:---|:---|:---|
| Number of DO probes | 2.3.4 and Figure 2.18 show one LMS-DO10A; 2.4.4 and 2.6.1.2 say "three" | Firmware polls one Modbus address unless this changes |
| Number of DS18B20 | Table 2.1 lists quantity 1; text and schematic use 3 | Firmware expects 3 on one bus |
| MANUAL mode | Table 2.6 has 3 modes; Figure 2.1 lists gamepad pilot input | Handoff treats the gamepad as STABILIZE setpoint input |
| Switch loop vs magnet keys | 2.3.5 says the switch loop replaced magnetic keys; Figure 2.2 label 13 and Figure 2.12 still show magnet or reed keys | Update the figures |
| Hull material in Gantt | Table 2.2 says "Acrylic Pressure Hull"; design is 160 mm PVC | Wording |
| Keel mass and CB height | 2.3.6 text says 1.2 kg keel and CB 12.1 mm above CG; Table 2.3 says 1.06 kg and 11 mm | Text explains the change; make the table and figure callouts match |
| Figure numbering | "Figure 2.13" is used for both Tether System and Power Circuit 1; 2.14 and 2.15 repeat too | Renumber |
| TOC | 2.4.1 Power Circuit is missing from the table of contents | Add |


---

## 17. Open Items for Software

| Item | Needed for |
|:---|:---|
| LMS-DO10A Modbus register map, address, scaling | DO driver |
| ApisQueen ESC PWM range and arming | ESC driver, 1.7 kgf cap |
| Look-ahead L_a and V3 share k from final CAD | Standoff loop, mixer |
| Tether link loss detection rule and timeout | Failsafe |
| Humidity-rising rule | Failsafe warning |
| Outbreak flag reading of the 10 to 15 band | Post-dive |
| Runoff turbidity threshold | From test 2.6.3.5 |
| Swath width | From test 2.6.2.2 |
| Local reef images for fine-tuning | ML |
| Report sharing format and timeline with the partner | Export (MOA) |
