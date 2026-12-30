#!/usr/bin/env python3
"""Match the public Claude catalogs to the message IDs of this Desktop build."""

import argparse
from collections import Counter, defaultdict
import json
from pathlib import Path
import re
import sys


HERE = Path(__file__).resolve().parent
REFERENCES = ('de-DE', 'ja-JP', 'ko-KR', 'fr-FR', 'pt-BR', 'es-ES')
# The 3P feature labels are loaded lazily, separately from the main catalog.
REGISTRY = re.compile(
    r'[\w$]+=\{(?="de-DE":\(\)=>Promise\.resolve\(\)\.then\(\(?\(\)=>require\("\./index\.chunk-)'
)


def read(path):
    values = json.loads(path.read_bytes())
    if not isinstance(values, dict) or not values or not all(isinstance(v, str) for v in values.values()):
        raise ValueError(f'invalid catalog {path}')
    return values


def save(path, values):
    path.parent.mkdir(parents=True, exist_ok=True)
    data = json.dumps(values, sort_keys=True, ensure_ascii=False, separators=(',', ':'))
    path.write_text(data, encoding='utf-8')


def reference_maps(folder):
    maps = [read(folder / f'{lang}.json') for lang in REFERENCES]
    if any(values.keys() != maps[0].keys() for values in maps[1:]):
        raise ValueError(f'inconsistent message IDs across reference languages in {folder}')
    return maps


def match_ids(bundled, public):
    """Prefer full IDs, then unique short IDs. Match renamed IDs only by all six translations."""
    lengths = Counter(key[:6] for key in bundled[0])
    matches = {}
    unmatched = []
    for key in bundled[0]:
        if key in public[0]:
            matches[key] = key
        elif len(key) == 10 and lengths[key[:6]] == 1 and key[:6] in public[0]:
            matches[key] = key[:6]
        else:
            unmatched.append(key)
    if unmatched:
        candidates = defaultdict(list)
        for key in public[0]:
            words = tuple(values[key] for values in public)
            if all(words):
                candidates[words].append(key)
        for key in unmatched:
            words = tuple(values[key] for values in bundled)
            options = candidates.get(words, ())
            if len(options) == 1:
                matches[key] = options[0]
    return matches


def catalogs(source, ion, output):
    manifest = json.loads((source / 'manifest.json').read_bytes())
    baseline = reference_maps(ion / 'i18n')
    public = reference_maps(source / 'short')
    mapping = match_ids(baseline, public)
    shell_ids = read(ion / 'i18n/frame-shell/ja-JP.json').keys()
    dynamic_ids = read(ion / 'i18n/dynamic/ja-JP.json').keys()
    for lang in manifest['released']:
        if not re.fullmatch(r'[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})*', lang):
            raise ValueError(f'unexpected locale code {lang!r}')
        name = f'{lang}.json'
        short = read(source / 'short' / name)
        frame = read(source / 'frame' / name)
        dynamic = read(source / 'dynamic' / name)
        if short.keys() != public[0].keys():
            raise ValueError(f'{lang}: public catalogs span different revisions')
        main = {key: short[match] for key, match in mapping.items()}
        # The frame uses full IDs even when the main web catalog uses short ones.
        main.update({key: frame[key] for key in frame.keys() & baseline[0].keys()})
        # The web release can retire a message still used by Desktop.
        # Always prefer public translations when they reappear.
        local = HERE / 'locales' / name
        if local.is_file():
            supplements = json.loads(local.read_bytes())['supplements']
            for key in baseline[0].keys() & supplements.keys():
                main.setdefault(key, supplements[key])
        shell = {key: frame.get(key, main.get(key)) for key in shell_ids}
        shell = {key: text for key, text in shell.items() if text}
        dynamic = {key: dynamic[key] for key in dynamic_ids if key in dynamic}
        save(output / name, main)
        save(output / 'frame-shell' / name, shell)
        save(output / 'dynamic' / name, dynamic)
        print(f'[3p-locales] {lang}: main {len(main)}/{len(baseline[0])}, '
              f'frame {len(shell)}/{len(shell_ids)}, dynamic {len(dynamic)}/{len(dynamic_ids)}')


def register_labels(app, labels):
    """Add a translation loader to the existing registry. The original function chooses the active keys."""
    chunks = [path for path in (app / '.vite/build').glob('index*.js')
              if b'exports.gatedMessagesFor=' in path.read_bytes()]
    if len(chunks) != 1:
        raise ValueError(f'expected one 3P feature label module, found {len(chunks)}')
    path = chunks[0]
    before = path.read_bytes().decode('utf-8')
    payload = '"zh-Hans":()=>(' + json.dumps(labels, ensure_ascii=True, separators=(',', ':')) + '),'
    clean = before.replace(payload, '', 1)
    original = set(re.findall(r'"(secret:[a-z0-9]+)":', clean))
    for section in ('default', 'keptHere'):
        translations = labels[section]
        if not translations or not translations.keys() <= original:
            raise ValueError(f'{path.name}: {section} feature label IDs changed')
        if not all(isinstance(text, str) and text.strip() for text in translations.values()):
            raise ValueError(f'{path.name}: invalid {section} translations')
    hits = list(REGISTRY.finditer(clean))
    if len(hits) != 1 or '"zh-Hans":' in clean:
        raise ValueError(f'{path.name}: unexpected 3P feature language registry')
    start = hits[0].end()
    result = clean[:start] + payload + clean[start:]
    if before not in (clean, result) or result.count(payload) != 1:
        raise ValueError('inconsistent existing zh-Hans loader')
    if result != before:
        path.write_bytes(result.encode('utf-8'))
    if path.read_bytes() != result.encode('utf-8'):
        raise ValueError(f'{path.name}: failed to register Simplified Chinese')
    print(f'[3p-locales] {path.name}: zh-Hans feature labels {len(labels["default"])}/{len(original)}')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--source', type=Path, required=True, help='verified output of fetch-3p-locales.py')
    parser.add_argument('--output', type=Path, required=True, help='private build staging directory')
    parser.add_argument('ion_dist', type=Path)
    parser.add_argument('app', type=Path)
    args = parser.parse_args()
    custom = json.loads((HERE / 'locales/zh-Hans.json').read_bytes())
    catalogs(args.source, args.ion_dist, args.output)
    register_labels(args.app, custom['features'])


if __name__ == '__main__':
    try:
        main()
    except (KeyError, OSError, ValueError) as error:
        sys.exit(f'[FAIL] 3P locale mapping: {error}')
