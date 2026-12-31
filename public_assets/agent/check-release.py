"""Check the integrity of a staged static release using only the standard library."""
from __future__ import annotations

import argparse
import hashlib
from html.parser import HTMLParser
import json
from pathlib import Path, PurePosixPath, PureWindowsPath
import re
import sys
from urllib.parse import unquote, urlsplit

INDEX = "data/processed/revival_collection/local-bundle/studio-index.json"
MANIFEST = "SHA256SUMS"
SKILLS = ("public_assets/agent/SKILL.md", "skills/sekka-pattern-studio/SKILL.md")
LINE = re.compile(r"([0-9a-fA-F]{64})  (.+)")


def digest(path):
    h = hashlib.sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


def safe_path(root, name):
    if (not isinstance(name, str) or not name or "\\" in name
            or PurePosixPath(name).is_absolute() or PureWindowsPath(name).drive
            or any(part in ("", ".", "..") for part in name.split("/"))):
        raise ValueError(f"Unsafe path: {name}")
    path = (root / name).resolve()
    if not path.is_relative_to(root):
        raise ValueError(f"Path outside release: {name}")
    return path


def check_manifest(root):
    manifest = root / MANIFEST
    entries = {}
    resolved_names = set()
    for number, line in enumerate(manifest.read_text(encoding="utf-8").splitlines(), 1):
        match = LINE.fullmatch(line)
        if not match:
            raise ValueError(f"Invalid manifest line {number}: {line}")
        sha, name = match.groups()
        path = safe_path(root, name)
        # Reject aliases on every platform so releases also work on Windows.
        key = str(path).casefold()
        if (key in resolved_names or name.casefold() == MANIFEST.casefold()
                or name.split("/")[0].casefold() == ".git"):
            raise ValueError(f"Duplicate or reserved manifest path: {name}")
        if not path.is_file():
            raise ValueError(f"Missing file: {name}")
        if digest(path) != sha.lower():
            raise ValueError(f"Digest mismatch: {name}")
        resolved_names.add(key)
        entries[name] = sha.lower()
    for path in sorted(root.rglob("*")):
        name = path.relative_to(root).as_posix()
        if name.split("/")[0] == ".git" or name == MANIFEST:
            continue
        if path.is_symlink():
            raise ValueError(f"Release symlink: {name}")
        if path.is_file() and name not in entries:
            raise ValueError(f"Unlisted file: {name}")
    return entries


def check_collection(root, entries):
    index_path = safe_path(root, INDEX)
    if INDEX not in entries:
        raise ValueError(f"Missing manifest entry: {INDEX}")
    index = json.loads(index_path.read_text(encoding="utf-8"))
    folder = str(PurePosixPath(INDEX).parent)
    seen = set()
    for motif in index["motifs"]:
        motif_id = motif["id"]
        if motif_id in seen or motif["status"] != "qa_pass":
            raise ValueError(f"Duplicate or unapproved motif: {motif_id}")
        seen.add(motif_id)
        variants = motif["variants"]
        if "clean" not in variants or set(variants) - {"clean", "geometry", "symmetric"}:
            raise ValueError(f"Invalid artwork variants: {motif_id}")
        source = motif["assets"]["svg"]["sha256"]
        digests = {source}
        for variant in variants.values():
            if variant["source_sha256"] != source or variant["svg"]["sha256"] in digests:
                raise ValueError(f"Variant source or digest mismatch: {motif_id}")
            digests.add(variant["svg"]["sha256"])
        for pair in (motif["assets"], *variants.values()):
            for kind in ("svg", "thumb"):
                descriptor = pair[kind]
                rel = descriptor["path"]
                safe_path(root / folder, rel)
                name = f"{folder}/{rel}"
                path = safe_path(root, name)
                if (name not in entries or entries[name] != descriptor["sha256"]
                        or path.stat().st_size != descriptor["bytes"]):
                    raise ValueError(f"Artwork receipt mismatch: {name}")
    if not seen:
        raise ValueError(f"Empty collection: {INDEX}")
    return len(seen)


def check_atlas(root, entries):
    """Validate the explorer's references against the approved collection."""
    prefix = "apps/crystal-explorer"
    if not (root / prefix).exists():
        return
    name = f"{prefix}/atlas.json"
    if name not in entries:
        raise ValueError(f"Missing atlas: {name}")
    atlas = json.loads((root / name).read_text(encoding="utf-8"))
    index = json.loads((root / INDEX).read_text(encoding="utf-8"))
    motifs = {m["id"]: m for m in index["motifs"]}
    ids = set(motifs)
    if set(atlas) != ids:
        raise ValueError("Atlas inventory differs from collection")
    if {record["rank"] for record in atlas.values()} != set(range(len(ids))):
        raise ValueError("Invalid atlas visual ordering")
    for ident, record in atlas.items():
        if record["scan"] != f"scans/{ident}.webp" or f"{prefix}/{record['scan']}" not in entries:
            raise ValueError(f"Invalid atlas scan: {ident}")
        similar = record["similar"]
        if (not similar or len(set(similar)) != len(similar)
                or ident in similar or not set(similar) <= ids):
            raise ValueError(f"Invalid atlas neighbors: {ident}")
        page = record["page"]
        address = re.fullmatch(r"sekka\.page-(\d{3})\.row-([1-9]\d*)\.column-([1-9]\d*)", ident)
        if (not isinstance(page["frame"], int) or page["frame"] < 1
                or not address or (page["number"], page["row"], page["column"]) !=
                (address[1], int(address[2]), int(address[3]))
                or page["frame"] != motifs[ident]["source"]["frame"]
                or page["provider"] != motifs[ident]["source"]["provider"]):
            raise ValueError(f"Invalid atlas page: {ident}")
        if (page["image"] != f"pages/{page['number']}.webp"
                or f"{prefix}/{page['image']}" not in entries):
            raise ValueError(f"Invalid atlas page image: {ident}")
        for bounds in (*record["bounds"].values(), page["rect"]):
            if (not isinstance(bounds, list) or len(bounds) != 4
                    or not all(isinstance(v, (int, float)) and 0 <= v <= 1 for v in bounds)
                    or bounds[2] <= 0 or bounds[3] <= 0
                    or bounds[0] + bounds[2] > 1.00001 or bounds[1] + bounds[3] > 1.00001):
                raise ValueError(f"Invalid atlas bounds: {ident}")
        if set(record["bounds"]) != {"scan", "ink", "clean", "symmetric"}:
            raise ValueError(f"Invalid atlas views: {ident}")


class Links(HTMLParser):
    def __init__(self):
        super().__init__()
        self.targets = []

    def handle_starttag(self, tag, attrs):
        self.targets.extend(value for key, value in attrs
                            if key in ("href", "src") and value is not None)

    handle_startendtag = handle_starttag


def check_links(root, entries):
    count = 0
    for name in sorted(entries):
        if not name.lower().endswith((".html", ".htm")):
            continue
        parser = Links()
        parser.feed((root / name).read_text(encoding="utf-8"))
        for target in parser.targets:
            url = urlsplit(target.strip())
            if url.scheme or url.netloc or not url.path:
                continue
            raw = unquote(url.path)
            # Root-relative links refer to the release root.
            base = root if raw.startswith("/") else (root / name).parent
            path = (base / raw.lstrip("/")).resolve()
            if path.is_dir() or raw.endswith("/"):
                path = path / "index.html"
            if not path.is_relative_to(root) or not path.is_file():
                raise ValueError(f"Broken local link in {name}: {target}")
            count += 1
    return count


def check_release(root):
    root = root.resolve()
    entries = check_manifest(root)
    motifs = check_collection(root, entries)
    check_atlas(root, entries)
    links = check_links(root, entries)
    for name in SKILLS:
        if name not in entries:
            raise ValueError(f"Missing skill copy: {name}")
    if (root / SKILLS[0]).read_bytes() != (root / SKILLS[1]).read_bytes():
        raise ValueError(f"Skill copies differ: {SKILLS[1]}")
    return len(entries), links, motifs


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("release", type=Path)
    args = parser.parse_args()
    try:
        files, links, motifs = check_release(args.release)
    except (OSError, ValueError, KeyError, TypeError) as exc:
        print(f"Release check failed: {exc}", file=sys.stderr)
        return 1
    print(f"Release OK: {files} files, {links} local links, {motifs} motifs")
    return 0


if __name__ == "__main__":
    sys.exit(main())
