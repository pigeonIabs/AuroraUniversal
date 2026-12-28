#!/usr/bin/env python3
"""Assemble local release packages. This command never publishes anything."""

from __future__ import annotations

import hashlib
import json
from pathlib import Path

from build_xpi import ROOT, build, collect_files, write_archive


def prepare() -> None:
    manifest = json.loads((ROOT / 'manifest.json').read_text(encoding='utf-8'))
    version = manifest['version']
    destination = ROOT / 'build'
    package = destination / f'aurora-universal-{version}.xpi'
    build(package)
    build(destination / 'aurora-universal-development.xpi')

    sources = collect_files(manifest)
    for name in ('.gitignore', '.gitattributes', 'README.md', 'DEVELOPMENT.md', 'amo-metadata.json',
                 'scripts/build_xpi.py', 'scripts/shadow_rules.py', 'scripts/prepare_release.py',
                 'scripts/check_shadow_clipping.cjs', 'scripts/generate_theme_art.py',
                 'scripts/render_deep_ocean.cjs', 'rust/wallpaper/lib.rs', 'rust/wallpaper/northern_lights.rs',
                 'proposals/scenic/ocean/original.js', 'proposals/scenic/ocean/original.webp'):
        sources[name] = ROOT / name
    for pattern in ('proposals/scenic/*.js', 'proposals/scenic/*.html', 'proposals/scenic/*.css',
                    'release/*.md', 'release/*.html', 'release/studio/*', 'release/media/*'):
        for path in ROOT.glob(pattern):
            if path.is_file():
                sources[path.relative_to(ROOT).as_posix()] = path
    source_archive = destination / f'aurora-universal-{version}-source.zip'
    write_archive(source_archive, sources)

    # Keep the launch films in the source archive, separate from the current stills.
    media = {'media/' + path.name: path for path in (ROOT / 'release/media').glob('flat-*.webp')}
    if not media:
        raise ValueError('Missing Flat glass screenshots for the press kit')
    media.update({
        'index.html': ROOT / 'release/index.html',
        'README.md': ROOT / 'release/MEDIA.md',
        'LICENSE': ROOT / 'LICENSE',
    })
    press_archive = destination / f'aurora-universal-{version}-press-kit.zip'
    write_archive(press_archive, media)

    artifacts = [package, source_archive, press_archive]
    checksums = []
    inventory = []
    for path in artifacts:
        digest = hashlib.sha256(path.read_bytes()).hexdigest()
        name = path.name
        checksums.append(f'{digest}  {name}')
        inventory.append({'file': name, 'bytes': path.stat().st_size, 'sha256': digest})
    (destination / 'SHA256SUMS').write_text('\n'.join(checksums) + '\n', encoding='utf-8')
    (destination / 'release-inventory.json').write_text(json.dumps({
        'name': 'Aurora Universal', 'version': version,
        'extensionId': manifest['browser_specific_settings']['gecko']['id'],
        'signed': False, 'artifacts': inventory
    }, indent=2) + '\n', encoding='utf-8')
    print(f'Prepared Aurora Universal {version} locally')
    for path in (package, source_archive, press_archive):
        print(f'{path.name}  {path.stat().st_size:,} bytes')


if __name__ == '__main__':
    prepare()
