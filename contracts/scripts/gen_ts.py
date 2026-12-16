"""Generate TypeScript types from the Pydantic contracts.

Usage (from the repo root):
    python contracts/scripts/gen_ts.py

Writes contracts/gen/laris.schema.json and
topside/dashboard/src/contracts/generated.ts (via json-schema-to-typescript,
installed in the dashboard's node_modules).
"""

import json
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "contracts"))

from pydantic.json_schema import models_json_schema  # noqa: E402

from laris_contracts.models import INBOUND_MODELS, OUTBOUND_MODELS  # noqa: E402

GEN_DIR = ROOT / "contracts" / "gen"
DASHBOARD = ROOT / "topside" / "dashboard"
TS_OUT = DASHBOARD / "src" / "contracts" / "generated.ts"


def strip_property_titles(node):
    """Drop per-property titles so enums stay inline instead of becoming Mode1, Mode2 ..."""
    if isinstance(node, dict):
        props = node.get("properties")
        if isinstance(props, dict):
            for prop in props.values():
                if isinstance(prop, dict):
                    prop.pop("title", None)
        for value in node.values():
            strip_property_titles(value)
    elif isinstance(node, list):
        for item in node:
            strip_property_titles(item)


def main() -> None:
    # Outbound messages use serialization mode, so fields with defaults are
    # required in TS (they are always present on the wire).
    pairs = [(m, "serialization") for m in OUTBOUND_MODELS] + [(m, "validation") for m in INBOUND_MODELS]
    keys, defs = models_json_schema(pairs, ref_template="#/$defs/{model}")
    all_defs = defs.get("$defs", {})
    strip_property_titles(all_defs)

    root = {
        "title": "LarisContracts",
        "type": "object",
        "additionalProperties": False,
        "properties": {name: {"$ref": f"#/$defs/{name}"} for name in sorted(all_defs)},
        "$defs": all_defs,
    }

    GEN_DIR.mkdir(parents=True, exist_ok=True)
    schema_path = GEN_DIR / "laris.schema.json"
    schema_path.write_text(json.dumps(root, indent=2), encoding="utf-8")

    TS_OUT.parent.mkdir(parents=True, exist_ok=True)
    json2ts = DASHBOARD / "node_modules" / ".bin" / ("json2ts.cmd" if sys.platform == "win32" else "json2ts")
    banner = "/* Generated from contracts/laris_contracts by contracts/scripts/gen_ts.py. Do not edit. */"
    subprocess.run(
        [str(json2ts), "-i", str(schema_path), "-o", str(TS_OUT), "--bannerComment", banner, "--unreachableDefinitions", "--additionalProperties=false"],
        check=True,
        shell=sys.platform == "win32",
    )
    print(f"Wrote {schema_path.relative_to(ROOT)} and {TS_OUT.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
