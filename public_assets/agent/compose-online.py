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
from concurrent.futures import ThreadPoolExecutor
from http.client import IncompleteRead
from pathlib import Path, PurePosixPath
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
    kind.add_argument("--remix", help="Exact editable Remix URL (quote it).")
    kind.add_argument("--list-presets", action="store_true", help="List available presets and verified motif references.")
    parser.add_argument("paths", nargs="*", type=Path, help="Output .svg or .png, optionally preceded by a receipt JSON path.")
    parser.add_argument("--mode", choices=("tile", "surface"))
    parser.add_argument("--size", help="Surface size ID, e.g. 4k, phone, or a4.")
    parser.add_argument("--transparent-background", action="store_true")
    parser.add_argument("--sheet", choices=("selected", "collection"))
    parser.add_argument("--no-labels", action="store_true")
    args = parser.parse_args(argv)
    if args.list_presets:
        if args.paths or args.mode or args.size or args.sheet or args.no_labels or args.transparent_background:
            parser.error("--list-presets does not accept export options.")
        return args
    named_input = any((args.preset, args.spec, args.receipt, args.remix))
    if len(args.paths) != (1 if named_input else 2):
        parser.error("Supply --preset, --spec, --receipt, --remix, or a receipt JSON path, followed by output.svg or output.png.")
    if not named_input:
        args.receipt = args.paths[0]
    args.output = args.paths[-1].resolve()
    if args.output.suffix.lower() not in (".svg", ".png"):
        parser.error("Output must end in .svg or .png.")
    if args.no_labels and not args.sheet:
        parser.error("--no-labels requires --sheet.")
    return args


def input_command(args, root):
    if args.preset:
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
    manifest = fetch(urljoin(BASE_URL, "SHA256SUMS"))
    hashes = checksums(manifest)
    with tempfile.TemporaryDirectory(prefix="sekka-online-") as temporary:
        root = Path(temporary)
        print("Fetching verified online composer...", file=sys.stderr)
        download_files(root, RUNTIME, hashes)
        cli = root / CLI
        if args.list_presets:
            return node_json(cli, "--list-presets")
        sidecar = Path(str(args.output) + (".sheet.json" if args.sheet else ".receipt.json"))
        input_path = args.spec or args.receipt
        if input_path and input_path.resolve() in (args.output, sidecar):
            raise ValueError("Choose an output path different from the input JSON.")
        command = input_command(args, root)
        plan = node_json(cli, *command, "--prepare")
        metadata = plan.get("sheet") or plan["receipt"]
        index = json.loads((root / INDEX).read_text(encoding="utf-8"))
        descriptors = artwork_descriptors(index, metadata["motifs"])
        print(f"Fetching {len(descriptors)} verified motif SVGs...", file=sys.stderr)
        save_artwork(root, descriptors, hashes, args.sheet == "collection")
        svg_path = root / "pattern.svg"
        # Output paths are the second positional value, following the design input.
        position = 2 if command[0] in ("--preset", "--spec") else 1
        compose_command = command[:position] + [svg_path] + command[position:]
        result = node_json(cli, *compose_command)
        artifact = svg_path
        if args.output.suffix.lower() == ".png":
            print("Rendering PNG with pinned resvg-wasm...", file=sys.stderr)
            download_files(root, PNG_RUNTIME, hashes)
            install_rasterizer(root, bool(result.get("sheet", {}).get("labels")))
            result_path = root / "result.json"
            result_path.write_text(json.dumps(result, ensure_ascii=False), encoding="utf-8")
            artifact = root / "pattern.png"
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
        result.update(output=str(args.output), format=args.output.suffix.lower()[1:],
                      public_checksums_sha256=sha256(manifest), downloaded_motifs=len(descriptors))
        result[sidecar_key] = str(sidecar)
        return result


def main(argv=None):
    try:
        print(json.dumps(run(parse_args(argv)), ensure_ascii=True, indent=2))
    except (OSError, ValueError, KeyError, subprocess.SubprocessError) as error:
        print(f"Sekka online export: {error}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
