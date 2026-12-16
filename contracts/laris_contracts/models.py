"""LARIS message contracts (Pydantic v2).

Single definition of every message between the vehicle, the topside API and the
dashboard. TypeScript types are generated from these (scripts/gen_ts.py).

Base: Software Handoff 16 Dec 2026, Section 8.1.
Items marked PROPOSED close gaps listed on the dashboard's "open contract gaps"
reminder. They are defaults until the team confirms them.
"""

from typing import List, Literal, Optional

from pydantic import BaseModel as _PydanticBase
from pydantic import ConfigDict, Field


class BaseModel(_PydanticBase):
    # Fields with defaults are always present on the wire, so they are required in TS.
    model_config = ConfigDict(json_schema_serialization_defaults_required=True)

# --- Enums -----------------------------------------------------------------

Mode = Literal["STABILIZE", "TRANSECT", "SURFACE"]  # MS Table 2.6, operator modes
# PROPOSED (gap 1): telemetry can also report the firmware SAFE state.
TelemetryMode = Literal["SAFE", "STABILIZE", "TRANSECT", "SURFACE"]
Mission = Literal["REEF_ASSESSMENT", "COTS_FLAGGING"]  # MS 2.5
Label = Literal["healthy_coral", "bleached_coral", "cots", "marine_debris"]  # MS 1.4
EventLevel = Literal["info", "warn", "alarm"]
ReelMode = Literal["FOLLOW", "PAY_OUT", "TAKE_UP", "HOLD", "FREE_WHEEL"]
OutbreakStatus = Literal["insufficient_area", "below_threshold", "flag"]
JobStage = Literal["idle", "downloading", "sahi", "merging", "heatmap", "done", "failed"]


# --- Vehicle telemetry (Section 8.1) ----------------------------------------


class Attitude(BaseModel):
    roll_deg: float
    pitch_deg: float  # nose-down positive (MS Eq. 1.17)
    yaw_deg: float


class Detection(BaseModel):
    class_id: int  # 0 healthy, 1 bleached, 2 cots, 3 debris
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


class PackState(BaseModel):  # from INA226
    voltage_v: float
    current_a: float
    energy_wh: float


class TelemetryPayload(BaseModel):
    timestamp: float
    frame_id: int
    mode: TelemetryMode
    mission: Mission
    dive_id: Optional[int] = None  # PROPOSED (gap 4)
    depth_m: float = Field(..., ge=0.0, le=15.0)
    commanded_standoff_m: float
    standoff_m: Optional[float] = None
    stereo_valid: bool
    reef_depth_m: Optional[float] = None
    speed_mps: Optional[float] = None
    vo_quality: Optional[float] = None
    heading_deg: float = Field(..., ge=0.0, lt=360.0)
    attitude: Attitude
    tape_in_view: bool
    tape_offset_px: Optional[float] = None
    water_temp_c: Optional[float] = None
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


# --- Events, health, acks (PROPOSED, gap 2 and 4) ---------------------------


class EventMessage(BaseModel):
    timestamp: float
    level: EventLevel
    code: str  # for example "leak", "batt_warn", "transect_complete"
    text: str
    ends_dive: bool = False
    value: Optional[float] = None


class ServiceStatus(BaseModel):
    name: str  # laris-vision, laris-core, laris-video
    up: bool
    restarts: int = 0
    detail: Optional[str] = None


class HealthStatus(BaseModel):
    timestamp: float
    services: List[ServiceStatus]
    soc_temp_c: Optional[float] = None
    hailo_temp_c: Optional[float] = None
    inference_fps: Optional[float] = None
    cpu_pct: Optional[float] = None
    disk_free_gb: Optional[float] = None
    hailort_version: Optional[str] = None
    model_version: Optional[str] = None
    compass_calibrated: Optional[bool] = None
    stereo_calibration_date: Optional[str] = None


class AckMessage(BaseModel):
    command: str
    ok: bool
    dive_id: Optional[int] = None
    text: Optional[str] = None


# --- Topside status (PROPOSED, gap 3) ---------------------------------------


class ReelState(BaseModel):
    connected: bool
    mode: ReelMode
    payout_m: float
    target_m: float
    tension_n: float
    alarm: bool = False


class GpsFix(BaseModel):
    timestamp: float
    lat: float
    lon: float
    satellites: int
    hdop: Optional[float] = None


class TopsideStatus(BaseModel):
    timestamp: float
    reel: Optional[ReelState] = None
    gps: Optional[GpsFix] = None
    tether_link_ok: bool
    map_tiles_loaded: bool


# --- Control (Section 8.1, with gap 4 additions) ----------------------------


class SetpointNudge(BaseModel):  # gamepad or on-screen pad in STABILIZE
    surge: float = Field(..., ge=-1.0, le=1.0)
    heave_rate: float = Field(..., ge=-1.0, le=1.0)  # positive = up
    yaw_rate: float = Field(..., ge=-1.0, le=1.0)  # positive = clockwise


class ControlCommand(BaseModel):
    type: Literal[
        "nudge",
        "set_mode",
        "set_mission",
        "start_transect",
        "set_standoff",
        "set_launch_fix",
        "lamp_override",
        "heartbeat",
        "start_dive",  # PROPOSED (gap 4), acked with the new dive id
        "end_dive",  # PROPOSED (gap 4)
    ]
    nudge: Optional[SetpointNudge] = None
    mode: Optional[Mode] = None
    mission: Optional[Mission] = None
    transect_length_m: Optional[float] = Field(None, gt=0)
    transect_heading_deg: Optional[float] = Field(None, ge=0, lt=360)
    standoff_m: Optional[float] = Field(None, ge=1.0, le=2.0)
    launch_lat: Optional[float] = None
    launch_lon: Optional[float] = None
    lamp_pct: Optional[float] = Field(None, ge=0, le=100)  # null with lamp_override = automatic


# --- Post-dive (PROPOSED, Section 6.6 and 10.4) ------------------------------


class DiveSummary(BaseModel):
    id: int
    started_at: float
    ended_at: Optional[float] = None
    mission: Mission
    launch_lat: Optional[float] = None
    launch_lon: Optional[float] = None
    transect_heading_deg: Optional[float] = None
    length_m: float = 0.0
    downloaded: bool = False
    analysed: bool = False


class PostDiveJob(BaseModel):
    dive_id: int
    stage: JobStage
    progress: float = Field(..., ge=0.0, le=1.0)
    text: Optional[str] = None


class SegmentReport(BaseModel):  # one CSV row per segment (Section 10.4)
    index: int
    start_m: float
    end_m: float
    est_lat: Optional[float] = None
    est_lon: Optional[float] = None
    mean_reef_depth_m: Optional[float] = None
    commanded_standoff_m: float
    mean_standoff_m: Optional[float] = None
    mean_temp_c: Optional[float] = None
    mean_do_mg_l: Optional[float] = None
    healthy_count: int
    bleached_count: int
    bleached_share: Optional[float] = None  # null when no coral was seen
    cots_count: int
    debris_count: int
    mean_turbidity: Optional[float] = None
    runoff_flag: bool
    mean_lamp_pct: Optional[float] = None


class CotsMarker(BaseModel):
    track_id: int
    along_track_m: float
    est_lat: Optional[float] = None
    est_lon: Optional[float] = None
    source: Literal["live", "sahi"] = "live"


class DiveReport(BaseModel):
    dive: DiveSummary
    segment_length_m: float
    segments: List[SegmentReport]
    cots: List[CotsMarker]
    total_cots: int
    area_m2: float
    density_per_ha: Optional[float] = None
    sahi_added: int = 0


class CombinedOutbreak(BaseModel):  # all field dives together (MS 2.6.3.7)
    dives: List[int]
    total_cots: int
    combined_area_m2: float
    min_area_m2: float
    density_per_ha: Optional[float] = None
    threshold_per_ha: float
    upper_per_ha: float
    status: OutbreakStatus


# --- WebSocket envelopes -----------------------------------------------------


class TelemetryEnvelope(BaseModel):
    type: Literal["telemetry"]
    data: TelemetryPayload


class EventEnvelope(BaseModel):
    type: Literal["event"]
    data: EventMessage


class HealthEnvelope(BaseModel):
    type: Literal["health"]
    data: HealthStatus


class AckEnvelope(BaseModel):  # PROPOSED (gap 4)
    type: Literal["ack"]
    data: AckMessage


class TopsideEnvelope(BaseModel):  # on the topside API's /ws/topside (PROPOSED, gap 3)
    type: Literal["topside"]
    data: TopsideStatus


OUTBOUND_MODELS = [
    TelemetryPayload,
    EventMessage,
    HealthStatus,
    AckMessage,
    TopsideStatus,
    DiveSummary,
    PostDiveJob,
    DiveReport,
    CombinedOutbreak,
    TelemetryEnvelope,
    EventEnvelope,
    HealthEnvelope,
    AckEnvelope,
    TopsideEnvelope,
]
INBOUND_MODELS = [ControlCommand]
