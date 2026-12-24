"""Export verified Sekka patterns from the public site, without a Git checkout."""

from __future__ import annotations

import argparse
import base64
import gzip
import hashlib
import io
import json
import os
import re
import subprocess
import sys
import tarfile
import tempfile
import time
from argparse import Namespace
from concurrent.futures import ThreadPoolExecutor
from http.client import IncompleteRead
from pathlib import Path, PurePosixPath, PureWindowsPath
from urllib.error import HTTPError, URLError
from urllib.parse import urljoin, urlsplit
from urllib.request import Request, urlopen

BASE_URL = "https://derandr.github.io/sekka-pattern-studio/"
COLLECTION = "data/processed/revival_collection/local-bundle/"
INDEX = COLLECTION + "studio-index.json"
CLI = "public_assets/agent/compose.mjs"
RASTERIZER = "public_assets/agent/rasterize-online.mjs"
RUNTIME = (
    CLI, INDEX, "public_assets/palettes.json",
    "apps/pattern-studio/collection.mjs", "apps/pattern-studio/creative.mjs",
    "apps/pattern-studio/director-colors.mjs", "apps/pattern-studio/presets.mjs",
    "apps/pattern-studio/export-options.mjs", "packages/pattern-composer/package.json",
    "packages/pattern-composer/index.js", "packages/pattern-composer/validation.js",
    "packages/pattern-composer/distribution.js", "packages/pattern-composer/templates-organic.js",
    "packages/pattern-composer/templates-structured.js",
)
PNG_RUNTIME = (RASTERIZER, "public_assets/agent/raster-repeat.mjs", "apps/pattern-studio/png-export.mjs")
RESVG_URL = "https://registry.npmjs.org/@resvg/resvg-wasm/-/resvg-wasm-2.6.2.tgz"
RESVG_SHA256 = "ff51acbb5ee0074601b75c3bea9226a18d346752af787f6d2d3adcdd98493d71"
LABEL_FONT_URL = "https://raw.githubusercontent.com/google/fonts/1b22086d13bdbbf5ec63d01a39a49246e4ac355f/ofl/atkinsonhyperlegible/AtkinsonHyperlegible-Regular.ttf"
LABEL_FONT_SHA256 = "7fb917c89019896d0b52ee84b7cbb3304c18cb90b19a62f5e32712bd23e97669"
MAX_DOWNLOAD = 32_000_000


def sha256(data):
    return hashlib.sha256(data).hexdigest()


def fetch(url, limit=MAX_DOWNLOAD):
    request = Request(url, headers={"User-Agent": "Sekka-Pattern-Studio-Online-Export"})
    for attempt in range(3):
        try:
            with urlopen(request, timeout=60) as response:
                data = response.read(limit + 1)
                if len(data) > limit:
                    raise ValueError(f"Download is too large: {url}")
                return data
        except HTTPError as error:
            if attempt == 2 or error.code not in (408, 429, 500, 502, 503, 504):
                raise
        except (URLError, TimeoutError, ConnectionError, IncompleteRead):
            if attempt == 2:
                raise
        time.sleep(0.3 * (attempt + 1))


def verified_bytes(data, expected, label):
    if sha256(data) != expected:
        raise ValueError(f"SHA-256 mismatch: {label}")
    return data


def checksums(data):
    result = {}
    for line in data.decode("utf-8").splitlines():
        digest, name = line.split("  ", 1)
        if not re.fullmatch(r"[0-9a-f]{64}", digest) or not valid_path(name) or name in result:
            raise ValueError("Invalid public checksum manifest.")
        result[name] = digest
    return result


def valid_path(name):
    return (re.fullmatch(r"[A-Za-z0-9_.\-/]+", name) is not None and
            not PurePosixPath(name).is_absolute() and
            all(part not in ("", ".", "..") for part in name.split("/")))


def site_file(name, hashes):
    if not valid_path(name) or name not in hashes:
        raise ValueError(f"File is not listed in the public checksums: {name}")
    return verified_bytes(fetch(urljoin(BASE_URL, name)), hashes[name], name)


def save(root, name, data):
    if not valid_path(name):
        raise ValueError(f"Invalid output-in-cache path: {name}")
    path = root / name
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(data)


def download_files(root, names, hashes):
    def download(name):
        save(root, name, site_file(name, hashes))
    with ThreadPoolExecutor(max_workers=6) as pool:
        list(pool.map(download, names))


def artwork_descriptors(index, refs):
    by_id = {motif["id"]: motif for motif in index["motifs"]}
    selected = []
    for ref in refs:
        motif = by_id.get(ref["motif_id"])
        if motif is None or motif["status"] != "qa_pass":
            raise ValueError(f"Unknown or unapproved motif: {ref['motif_id']}")
        candidates = [motif["assets"]["svg"]]
        if clean := motif.get("variants", {}).get("clean"):
            candidates.append(clean["svg"])
        descriptor = next((item for item in candidates if item["sha256"] == ref["artifact_sha256"]), None)
        if descriptor is None:
            raise ValueError(f"Unexpected artwork digest: {ref['motif_id']}")
        selected.append(descriptor)
    return selected


def save_artwork(root, descriptors, hashes, full_collection):
    def verify_save(descriptor, data):
        name = COLLECTION + descriptor["path"]
        if len(data) != descriptor["bytes"] or hashes.get(name) != descriptor["sha256"]:
            raise ValueError(f"Artwork manifest mismatch: {name}")
        save(root, name, verified_bytes(data, descriptor["sha256"], name))

    clean = all(item["path"].startswith("assets/clean/") for item in descriptors)
    historical = all(not item["path"].startswith("assets/clean/") for item in descriptors)
    pack = COLLECTION + f"sheet-packs/{'clean' if clean else 'historical'}.svgpack.gz"
    if full_collection and (clean or historical) and pack in hashes:
        # Full sheets use the same verified pack as the website, in index order.
        with gzip.GzipFile(fileobj=io.BytesIO(site_file(pack, hashes))) as stream:
            for descriptor in descriptors:
                verify_save(descriptor, stream.read(descriptor["bytes"]))
            if stream.read(1):
                raise ValueError("Unexpected data after the collection pack.")
    else:
        def download(descriptor):
            verify_save(descriptor, site_file(COLLECTION + descriptor["path"], hashes))
        with ThreadPoolExecutor(max_workers=6) as pool:
            list(pool.map(download, descriptors))


def install_rasterizer(root, labels):
    directory = root / "public_assets/agent/resvg"
    directory.mkdir()
    # Read only these two exact members from the integrity-pinned npm tarball.
    archive = verified_bytes(fetch(RESVG_URL), RESVG_SHA256, "resvg-wasm@2.6.2")
    with tarfile.open(fileobj=io.BytesIO(archive), mode="r:gz") as tar:
        for name in ("index.mjs", "index_bg.wasm"):
            (directory / name).write_bytes(tar.extractfile("package/" + name).read())
    if labels:
        (directory / "labels.ttf").write_bytes(verified_bytes(fetch(LABEL_FONT_URL), LABEL_FONT_SHA256, "Atkinson Hyperlegible"))


def node_json(script, *args):
    env = {**os.environ, "PYTHON": sys.executable}
    result = subprocess.run(["node", str(script), *(str(arg) for arg in args)], env=env,
                            capture_output=True, encoding="utf-8", timeout=300)
    if result.returncode:
        raise ValueError(result.stderr.strip() or f"Node exited with code {result.returncode}.")
    return json.loads(result.stdout)


def parse_remix(url):
    parts = urlsplit(url)
    match = re.fullmatch(r"recipe=([A-Za-z0-9_-]+)", parts.fragment)
    if not match or len(url) > 24_000 or parts.scheme != "https" or parts.netloc != "derandr.github.io" or not parts.path.startswith("/sekka-pattern-studio/"):
        raise ValueError("Provide a valid Sekka Pattern Studio Remix URL.")
    encoded = match.group(1)
    return json.loads(base64.urlsafe_b64decode(encoded + "=" * (-len(encoded) % 4)))


def parse_args(argv):
    parser = argparse.ArgumentParser(description=__doc__, epilog="Example: python compose-online.py --preset winter-lace-2027 overlay.png --transparent-background")
    kind = parser.add_mutually_exclusive_group()
    kind.add_argument("--preset", help="Curated preset ID.")
    kind.add_argument("--spec", type=Path, help="JSON design specification.")
    kind.add_argument("--receipt", type=Path, help="Existing verified receipt JSON.")
    kind.add_argument("--replay-export", type=Path, help="Replay a pattern export manifest.")
    kind.add_argument("--batch", type=Path, help="Export 1–8 variants from a receipt and batch JSON file.")
    kind.add_argument("--remix", help="Exact editable Remix URL (quote it).")
    kind.add_argument("--list-presets", action="store_true", help="List available presets and verified motif references.")
    parser.add_argument("paths", nargs="*", type=Path, help="Output .svg or .png, optionally preceded by a receipt JSON path.")
    parser.add_argument("--mode", choices=("tile", "surface"))
    parser.add_argument("--size", help="Surface size ID, e.g. 4k, phone, or a4.")
    parser.add_argument("--transparent-background", action=argparse.BooleanOptionalAction, default=None)
    parser.add_argument("--black-white-print", action=argparse.BooleanOptionalAction, default=None, help="Render patterns in black ink on white paper.")
    parser.add_argument("--export-manifest", action="store_true", help="Write an optional .export.json for a pattern export.")
    parser.add_argument("--sheet", choices=("selected", "collection"))
    parser.add_argument("--no-labels", action="store_true")
    args = parser.parse_args(argv)
    if args.batch:
        if args.paths or args.mode or args.size or args.sheet or args.no_labels or args.transparent_background is not None or args.black_white_print is not None or args.export_manifest:
            parser.error("--batch does not accept other export options or paths.")
        try:
            args.batch_data = read_batch(args.batch)
        except (OSError, ValueError) as error:
            parser.error(str(error))
        return args
    if args.list_presets:
        if args.paths or args.mode or args.size or args.sheet or args.no_labels or args.transparent_background is not None or args.black_white_print is not None or args.export_manifest:
            parser.error("--list-presets does not accept export options.")
        return args
    named_input = any((args.preset, args.spec, args.receipt, args.remix, args.replay_export))
    if len(args.paths) != (1 if named_input else 2):
        parser.error("Supply --preset, --spec, --receipt, --remix, --replay-export, or a receipt JSON path, followed by output.svg or output.png.")
    if not named_input:
        args.receipt = args.paths[0]
    args.output = args.paths[-1].resolve()
    if args.output.suffix.lower() not in (".svg", ".png"):
        parser.error("Output must end in .svg or .png.")
    if args.no_labels and not args.sheet:
        parser.error("--no-labels requires --sheet.")
    if args.sheet and args.black_white_print is not None:
        parser.error("--black-white-print applies to patterns only.")
    if args.sheet and (args.replay_export or args.export_manifest):
        parser.error("Export manifests and replay support patterns only; omit --sheet.")
    if args.replay_export:
        try:
            receipt, export = read_export_manifest(args.replay_export)
            if args.output.suffix.lower() != "." + export["format"]:
                raise ValueError(f"Output must end in .{export['format']} to match the export manifest.")
            for name, explicit in (("mode", args.mode), ("size", args.size),
                                   ("transparent_background", args.transparent_background), ("black_white_print", args.black_white_print)):
                if explicit is not None and explicit != export.get(name, False):
                    flag = name.replace("_", "-")
                    raise ValueError(f"--{flag} conflicts with the export manifest; omit it or use the recorded value.")
            args.mode = export["mode"]
            args.size = export["size"]
            args.transparent_background = export["transparent_background"]
            args.black_white_print = export.get("black_white_print", False)
            args.replay_receipt = receipt
        except (OSError, ValueError) as error:
            parser.error(str(error))
    return args


def read_batch(path):
    data = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(data, dict) or set(data) != {"schema_version", "receipt", "outputs"} or type(data["schema_version"]) is not int or data["schema_version"] != 1:
        raise ValueError("Batch requires schema_version 1, receipt and outputs.")
    if not isinstance(data["receipt"], dict):
        raise ValueError("Batch receipt must be an object.")
    outputs = data["outputs"]
    if not isinstance(outputs, list) or not 1 <= len(outputs) <= 8:
        raise ValueError("Batch requires 1–8 outputs.")
    base = path.resolve().parent
    destinations = set()
    entries = []
    for index, item in enumerate(outputs, 1):
        if not isinstance(item, dict) or set(item) != {"path", "mode", "size", "transparent_background"}:
            raise ValueError(f"Batch output {index} requires path, mode, size and transparent_background.")
        name, mode, size, transparent = (item[key] for key in ("path", "mode", "size", "transparent_background"))
        if (not isinstance(name, str) or not name or re.search(r'[<>:"\\|?*\x00-\x1f]', name)
                or PureWindowsPath(name).is_absolute() or PurePosixPath(name).is_absolute()
                or any(part in ("", ".", "..") or part.endswith((".", " "))
                       or re.match(r"(?i)^(con|prn|aux|nul|conin\$|conout\$|com[1-9¹²³]|lpt[1-9¹²³])(?:\.|$)", part)
                       for part in name.split("/"))):
            raise ValueError(f"Batch output {index} must be a safe relative path using forward slashes.")
        candidate = base / name
        if candidate.is_symlink():
            raise ValueError(f"Batch output {index} cannot be a symbolic link.")
        output = candidate.resolve()
        if not output.is_relative_to(base) or output.suffix.lower() not in (".svg", ".png"):
            raise ValueError(f"Batch output {index} must stay inside the batch directory and end in .svg or .png.")
        if mode not in ("tile", "surface") or type(transparent) is not bool:
            raise ValueError(f"Batch output {index} has an invalid mode or transparency.")
        if size is not None and (not isinstance(size, str) or not size or mode != "surface"):
            raise ValueError(f"Batch output {index} size must be null or a surface size ID.")
        for destination in (output, Path(str(output) + ".receipt.json"), Path(str(output) + ".export.json")):
            resolved = destination.resolve()
            if not resolved.is_relative_to(base) or resolved in destinations or resolved == path.resolve():
                raise ValueError(f"Batch output {index} has a destination collision.")
            if destination.exists() or destination.is_symlink():
                raise ValueError(f"Batch destination already exists: {destination}")
            if any(parent.exists() and not parent.is_dir() for parent in resolved.parents):
                raise ValueError(f"Batch destination has a non-directory parent: {destination}")
            destinations.add(resolved)
        entries.append(Namespace(output=output, mode=mode, size=size, transparent_background=transparent,
                                 sheet=None, no_labels=False, export_manifest=True))
    if any(parent in destinations for dest in destinations for parent in dest.parents):
        raise ValueError("Batch destinations overlap a parent path.")
    return data["receipt"], entries


def read_export_manifest(path):
    data = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(data, dict) or type(data.get("schema_version")) is not int or data["schema_version"] != 1:
        raise ValueError("Unsupported export manifest schema_version; expected 1.")
    receipt, export = data.get("receipt"), data.get("export")
    if not isinstance(receipt, dict) or not isinstance(export, dict):
        raise ValueError("Export manifest requires a receipt and export object.")
    required = {"mode", "size", "format", "transparent_background"}
    if not required <= set(export) or set(export) - required - {"black_white_print"}:
        raise ValueError("Export manifest requires mode, size, format and transparent_background.")
    if export["mode"] not in ("tile", "surface") or export["format"] not in ("svg", "png"):
        raise ValueError("Export manifest mode must be tile or surface and format must be svg or png.")
    size = export["size"]
    if size is not None and (not isinstance(size, str) or not size or export["mode"] != "surface"):
        raise ValueError("Export manifest size must be null or a surface size ID.")
    if type(export["transparent_background"]) is not bool:
        raise ValueError("Export manifest transparent_background must be a boolean.")
    if "black_white_print" in export and type(export["black_white_print"]) is not bool:
        raise ValueError("Export manifest black_white_print must be a boolean.")
    return receipt, export


def input_command(args, root):
    if args.replay_export:
        path = root / "replay-receipt.json"
        path.write_text(json.dumps(args.replay_receipt, ensure_ascii=False), encoding="utf-8")
        command = [path]
    elif args.preset:
        command = ["--preset", args.preset]
    elif args.spec:
        command = ["--spec", args.spec.resolve()]
    elif args.remix:
        path = root / "remix-receipt.json"
        path.write_text(json.dumps(parse_remix(args.remix), ensure_ascii=False), encoding="utf-8")
        command = [path]
    else:
        command = [args.receipt.resolve()]
    for flag, value in (("--mode", args.mode), ("--size", args.size), ("--sheet", args.sheet)):
        if value:
            command.extend((flag, value))
    if args.transparent_background:
        command.append("--transparent-background")
    if getattr(args, "black_white_print", False):
        command.append("--black-white-print")
    if args.no_labels:
        command.append("--no-labels")
    return command


def atomic_write(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = None
    try:
        with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as file:
            temporary = Path(file.name)
            file.write(data)
        os.replace(temporary, path)
    finally:
        if temporary is not None:
            temporary.unlink(missing_ok=True)


def run(args):
    if not args.list_presets and not args.batch:
        sidecar = Path(str(args.output) + (".sheet.json" if args.sheet else ".receipt.json"))
        export_path = Path(str(args.output) + ".export.json")
        input_path = args.spec or args.receipt or args.replay_export
        destinations = [args.output, sidecar] + ([export_path] if args.export_manifest else [])
        if input_path and input_path.resolve() in (path.resolve() for path in destinations):
            raise ValueError("Choose an output path different from the input JSON or export manifest.")
    manifest = fetch(urljoin(BASE_URL, "SHA256SUMS"))
    hashes = checksums(manifest)
    with tempfile.TemporaryDirectory(prefix="sekka-online-") as temporary:
        root = Path(temporary)
        print("Fetching verified online composer...", file=sys.stderr)
        download_files(root, RUNTIME, hashes)
        cli = root / CLI
        if args.list_presets:
            return node_json(cli, "--list-presets")
        if args.batch:
            return run_batch(args.batch_data, root, cli, hashes, manifest)
        command = input_command(args, root)
        plan = node_json(cli, *command, "--prepare")
        metadata = plan.get("sheet") or plan["receipt"]
        index = json.loads((root / INDEX).read_text(encoding="utf-8"))
        descriptors = artwork_descriptors(index, metadata["motifs"])
        print(f"Fetching {len(descriptors)} verified motif SVGs...", file=sys.stderr)
        save_artwork(root, descriptors, hashes, args.sheet == "collection")
        return render_export(args, root, root, cli, command, hashes, manifest, descriptors)


def run_batch(batch_data, root, cli, hashes, manifest):
    receipt, entries = batch_data
    receipt_path = root / "batch-receipt.json"
    receipt_path.write_text(json.dumps(receipt, ensure_ascii=False), encoding="utf-8")
    commands = []
    # Validate all settings and the receipt with the same CLI used for standalone exports.
    for entry in entries:
        command = [receipt_path, "--mode", entry.mode]
        if entry.size:
            command.extend(("--size", entry.size))
        if entry.transparent_background:
            command.append("--transparent-background")
        commands.append(command)
        plan = node_json(cli, *command, "--prepare")
    index = json.loads((root / INDEX).read_text(encoding="utf-8"))
    descriptors = artwork_descriptors(index, plan["receipt"]["motifs"])
    print(f"Fetching {len(descriptors)} verified motif SVGs...", file=sys.stderr)
    save_artwork(root, descriptors, hashes, False)
    if any(entry.output.suffix.lower() == ".png" for entry in entries):
        download_files(root, PNG_RUNTIME, hashes)
        install_rasterizer(root, False)
    completed, failed = [], []
    for entry, command in zip(entries, commands):
        try:
            with tempfile.TemporaryDirectory(prefix="output-", dir=root) as temporary:
                result = render_export(entry, root, Path(temporary), cli, command, hashes, manifest, descriptors,
                                       raster_ready=True)
            completed.append(result)
        except (OSError, ValueError, KeyError, subprocess.SubprocessError) as error:
            paths = [entry.output, Path(str(entry.output) + ".receipt.json"), Path(str(entry.output) + ".export.json")]
            failed.append({"output": str(entry.output), "error": str(error),
                           "files_exist": [str(path) for path in paths if path.is_file()]})
    return {"success": not failed, "completed": completed, "failed": failed}


def render_export(args, root, work, cli, command, hashes, manifest, descriptors, raster_ready=False):
    sidecar = Path(str(args.output) + (".sheet.json" if args.sheet else ".receipt.json"))
    export_path = Path(str(args.output) + ".export.json")
    svg_path = work / "pattern.svg"
    # Output paths are the second positional value, following the design input.
    position = 2 if command[0] in ("--preset", "--spec") else 1
    compose_command = command[:position] + [svg_path] + command[position:]
    result = node_json(cli, *compose_command)
    artifact = svg_path
    if args.output.suffix.lower() == ".png":
        print("Rendering PNG with pinned resvg-wasm...", file=sys.stderr)
        if not raster_ready:
            download_files(root, PNG_RUNTIME, hashes)
            install_rasterizer(root, bool(result.get("sheet", {}).get("labels")))
        result_path = work / "result.json"
        result_path.write_text(json.dumps(result, ensure_ascii=False), encoding="utf-8")
        artifact = work / "pattern.png"
        try:
            raster = node_json(root / RASTERIZER, svg_path, result_path, artifact)
        except ValueError as error:
            if args.sheet or "SVG raster rendering failed:" not in str(error):
                raise
            print("Retrying with clipped visible vector placements...", file=sys.stderr)
            raster = node_json(root / RASTERIZER, svg_path, result_path, artifact, "--expand-repeat")
        result.update(raster)
    elif args.sheet:
        result.update(result["sheet"]["canvas"])
    sidecar_key = "sheet_path" if args.sheet else "receipt_path"
    atomic_write(sidecar, Path(result[sidecar_key]).read_bytes())
    atomic_write(args.output, artifact.read_bytes())
    if args.export_manifest:
        export = {"schema_version": 1, "receipt": result["receipt"], "export": {
            "mode": result["mode"], "size": args.size, "format": args.output.suffix.lower()[1:],
            "transparent_background": bool(args.transparent_background),
            **({"black_white_print": True} if getattr(args, "black_white_print", False) else {}),
        }}
        atomic_write(export_path, (json.dumps(export, ensure_ascii=False, indent=2) + "\n").encode("utf-8"))
        result["export_manifest_path"] = str(export_path)
    result.update(output=str(args.output), format=args.output.suffix.lower()[1:],
                  public_checksums_sha256=sha256(manifest), downloaded_motifs=len(descriptors))
    result[sidecar_key] = str(sidecar)
    return result


def main(argv=None):
    try:
        result = run(parse_args(argv))
        print(json.dumps(result, ensure_ascii=True, indent=2))
        if isinstance(result, dict) and result.get("success") is False:
            return 1
    except (OSError, ValueError, KeyError, subprocess.SubprocessError) as error:
        print(f"Sekka online export: {error}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
