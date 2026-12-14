"""
Builds bots/data.json and generated downloads from the folders inside bots/files/.

One folder per character. The folder name is the character's id
and is also what shows up in share links (?bot=Character%20Name).

  bots/files/Ayaka Ishikawa/
      anything.png    REQUIRED  character card PNG (exactly one .png in the folder)
      meta.json       optional  portal-only info: series, altName, altGroup, altLabel, previewText...
      extras/         optional  extra images shown in the modal gallery and bundled into .zip

Generated outputs (written to bots/generated/<id>/ and bots/data.json):
  - <png-stem>.json            extracted character card JSON
  - <png-stem>-lorebook.json   extracted character_book JSON (only if non-empty)
  - <png-stem>.zip             bundle of .png + .json + lorebook (if any) + extras/ (if any),
                               only created when a lorebook or extras exist.

Run locally from the repo root to test:   python .github/build_bots.py
Never edit bots/data.json or bots/generated/ by hand; they are rebuilt every run.
"""
import base64
import json
import re
import shutil
import struct
import subprocess
import sys
import zipfile
import zlib
from collections import Counter
from datetime import date
from pathlib import Path
from urllib.parse import quote

BOTS_DIR = Path("bots")
FILES_DIR = BOTS_DIR / "files"
GENERATED_DIR = BOTS_DIR / "generated"
IMAGE_TYPES = {".png", ".jpg", ".jpeg", ".webp", ".gif"}
PNG_SIGNATURE = b"\x89PNG\r\n\x1a\n"

errors = []    # problems that stop the build (so a broken index is never published)
warnings = []  # things worth knowing, but not fatal


# ---------- helpers ----------

def web_path(path):
    """File on disk -> URL path relative to /bots/ (spaces etc. get encoded)."""
    return quote(path.relative_to(BOTS_DIR).as_posix())


def natural_key(path):
    """Sort key so that i2 comes before i10."""
    return [int(t) if t.isdigit() else t.lower() for t in re.split(r"(\d+)", path.name)]


def load_json(path):
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (json.JSONDecodeError, UnicodeDecodeError) as e:
        errors.append(f"{path}: not valid JSON ({e})")
        return None


def extract_png_card_json(png_path):
    """Read embedded SillyTavern/CharacterCard V2/V3 JSON from PNG tEXt/zTXt/iTXt chunks."""
    raw_bytes = png_path.read_bytes()
    if not raw_bytes.startswith(PNG_SIGNATURE):
        errors.append(f"{png_path}: not a valid PNG file")
        return None

    chunks = {}
    pos = len(PNG_SIGNATURE)
    while pos + 8 <= len(raw_bytes):
        length = struct.unpack(">I", raw_bytes[pos:pos + 4])[0]
        ctype = raw_bytes[pos + 4:pos + 8].decode("latin1")
        cdata = raw_bytes[pos + 8:pos + 8 + length]
        pos += 12 + length

        if ctype == "tEXt" and b"\x00" in cdata:
            key, val = cdata.split(b"\x00", 1)
            chunks[key.decode("latin1").lower()] = val.decode("latin1")
        elif ctype == "zTXt" and b"\x00" in cdata:
            key, rest = cdata.split(b"\x00", 1)
            if len(rest) >= 1 and rest[0] == 0:
                chunks[key.decode("latin1").lower()] = zlib.decompress(rest[1:]).decode("latin1")
        elif ctype == "iTXt" and b"\x00" in cdata:
            key, rest = cdata.split(b"\x00", 1)
            if len(rest) >= 2:
                comp_flag = rest[0]
                parts = rest[2:].split(b"\x00", 2)
                if len(parts) == 3:
                    text_bytes = zlib.decompress(parts[2]) if comp_flag == 1 else parts[2]
                    chunks[key.decode("latin1").lower()] = text_bytes.decode("utf-8")

        if ctype == "IEND":
            break

    payload_b64 = chunks.get("ccv3") or chunks.get("chara")
    if not payload_b64:
        errors.append(f"{png_path}: missing embedded 'chara' or 'ccv3' character metadata")
        return None

    try:
        decoded = base64.b64decode(payload_b64).decode("utf-8")
        return json.loads(decoded)
    except Exception as e:
        errors.append(f"{png_path}: could not decode embedded character JSON ({e})")
        return None


def date_first_committed(path):
    """Date the file first appeared in git history (follows renames and moves)."""
    try:
        out = subprocess.run(
            ["git", "log", "--follow", "--format=%as", "--", str(path)],
            capture_output=True, text=True).stdout.split()
    except OSError:  # git not installed
        return ""
    return out[-1] if out else ""


def strip_html(notes):
    return re.sub(r"<[^>]*>", "", notes or "")


def fallback_preview(notes):
    """Safety net when meta.json has no previewText: start of creator_notes, tags stripped."""
    text = " ".join(strip_html(notes).split())
    return text[:160] + ("…" if len(text) > 160 else "")


# ---------- one character ----------

def prepare_bot(folder):
    """Validate inputs and prepare generated file payloads in memory before writing."""
    files = [p for p in folder.iterdir() if p.is_file()]
    pngs = [p for p in files if p.suffix.lower() == ".png"]

    if len(pngs) != 1:
        errors.append(f"{folder}: needs exactly one .png in the folder (found {len(pngs)})")
        return None
    png = pngs[0]

    raw = extract_png_card_json(png)
    meta_file = folder / "meta.json"
    meta = load_json(meta_file) if meta_file.exists() else {}
    if raw is None or meta is None:
        return None

    data = raw.get("data", raw)  # V2/V3 cards nest everything under "data"
    out_dir = GENERATED_DIR / folder.name
    card_path = out_dir / f"{png.stem}.json"

    character_book = data.get("character_book")
    lorebook_data = None
    lorebook_info = None
    if isinstance(character_book, dict):
        entries = character_book.get("entries")
        has_entries = isinstance(entries, (list, dict)) and len(entries) > 0
        if has_entries:
            lorebook_path = out_dir / f"{png.stem}-lorebook.json"
            lorebook_data = character_book
            lorebook_info = {
                "name": lorebook_path.name,
                "bookName": character_book.get("name") or "",
                "entries": len(entries),
                "path": web_path(lorebook_path),
            }

    extra_files = [
        p for p in sorted((folder / "extras").glob("*"), key=natural_key)
        if p.is_file() and p.suffix.lower() in IMAGE_TYPES
    ]
    extras = [web_path(p) for p in extra_files]

    zip_path = out_dir / f"{png.stem}.zip" if (lorebook_info or extra_files) else None
    bundle_path_str = web_path(zip_path) if zip_path else ""

    added = meta.get("dateAdded") or date_first_committed(png) or date.today().isoformat()

    preview = meta.get("previewText")
    if not preview:
        warnings.append(f"{folder.name}: no previewText in meta.json, using start of creator_notes")
        preview = fallback_preview(data.get("creator_notes"))
    if isinstance(preview, list):
        preview = " ".join(preview)

    # fullDescription is raw HTML, taken from meta.json override or creator_notes.
    full_description = meta.get("fullDescription")
    if full_description is None:
        full_description = data.get("creator_notes") or ""
    if isinstance(full_description, list):   # old array-of-paragraphs format, still supported
        full_description = "".join(f"<p>{p}</p>" for p in full_description)

    entry = {
        "id": folder.name,
        "name": data.get("name", folder.name),
        "characterVersion": data.get("character_version", ""),
        "altName": meta.get("altName", ""),
        "altGroup": meta.get("altGroup", ""),
        "altLabel": meta.get("altLabel", ""),
        "series": meta.get("series", ""),
        "tags": data.get("tags", []),
        "previewText": preview,
        "fullDescription": full_description,
        "image": web_path(png),
        "card": web_path(card_path),
        "lorebook": lorebook_info,
        "bundle": bundle_path_str,
        "extraImages": extras,
        "dateAdded": added,
        "dateCreated": meta.get("dateCreated") or added,
        "legacy": meta.get("legacy", False),
        "isAlt": meta.get("isAlt", False),
    }

    artifacts = {
        "out_dir": out_dir,
        "png": png,
        "card_path": card_path,
        "raw": raw,
        "lorebook_data": lorebook_data,
        "lorebook_path": out_dir / lorebook_info["name"] if lorebook_info else None,
        "extra_files": extra_files,
        "zip_path": zip_path,
    }
    return entry, artifacts


def write_bot_artifacts(artifacts):
    out_dir = artifacts["out_dir"]
    if out_dir.exists():
        shutil.rmtree(out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)

    card_path = artifacts["card_path"]
    card_path.write_text(
        json.dumps(artifacts["raw"], indent=2, ensure_ascii=False), encoding="utf-8")

    lorebook_path = artifacts["lorebook_path"]
    if lorebook_path and artifacts["lorebook_data"] is not None:
        lorebook_path.write_text(
            json.dumps(artifacts["lorebook_data"], indent=2, ensure_ascii=False), encoding="utf-8")

    zip_path = artifacts["zip_path"]
    if zip_path:
        png = artifacts["png"]
        with zipfile.ZipFile(zip_path, "w", compression=zipfile.ZIP_DEFLATED) as zf:
            zf.write(png, arcname=png.name)
            zf.write(card_path, arcname=card_path.name)
            if lorebook_path:
                zf.write(lorebook_path, arcname=lorebook_path.name)
            for extra in artifacts["extra_files"]:
                zf.write(extra, arcname=f"extras/{extra.name}")


# ---------- everything ----------

def main():
    if not FILES_DIR.is_dir():
        sys.exit(f"{FILES_DIR}/ not found. Run this from the repo root.")

    prepared = []
    for folder in sorted(p for p in FILES_DIR.iterdir() if p.is_dir()):
        res = prepare_bot(folder)
        if res:
            prepared.append(res)

    for w in warnings:
        print(f"warning: {w}")
    if errors:
        for e in errors:
            print(f"ERROR: {e}")
        sys.exit(1)  # data.json and generated/ are left untouched, so the live site keeps working

    GENERATED_DIR.mkdir(parents=True, exist_ok=True)
    active_names = {entry["id"] for entry, _ in prepared}
    for existing in GENERATED_DIR.iterdir():
        if existing.is_dir() and existing.name not in active_names:
            shutil.rmtree(existing)

    bots = []
    for entry, artifacts in prepared:
        write_bot_artifacts(artifacts)
        bots.append(entry)

    # "alts" is worked out, not typed: 2+ characters sharing an altGroup
    groups = Counter(b["altGroup"] for b in bots if b["altGroup"])
    for b in bots:
        b["alts"] = bool(b["altGroup"]) and groups[b["altGroup"]] > 1

    (BOTS_DIR / "data.json").write_text(
        json.dumps({"bots": bots}, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"Built bots/data.json with {len(bots)} character(s).")


if __name__ == "__main__":
    main()
