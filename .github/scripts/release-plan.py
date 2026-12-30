"""Choose an unused Next release tag and compare numeric versions, including first releases."""
import os
from pathlib import Path
import re
import subprocess
import sys


VERSION = r'[0-9]+[.][0-9]+[.][0-9]+'
TAG = re.compile(rf'v({VERSION})(?:-([1-9][0-9]*))?')


def version_tuple(version):
    if not re.fullmatch(VERSION, version):
        raise ValueError(f'Expected X.Y.Z, got {version!r}')
    return tuple(map(int, version.split('.')))


def plan(version, pinned, tags, published):
    current = version_tuple(version)
    highest = version_tuple(pinned)
    pkgrel = 1
    for name in tags | published:
        match = TAG.fullmatch(name)
        if not match:
            continue
        upstream = version_tuple(match[1])
        if upstream == current:
            pkgrel = max(pkgrel, int(match[2] or 1) + 1)
        if name in published:
            highest = max(highest, upstream)
    tag = f'v{version}' if pkgrel == 1 else f'v{version}-{pkgrel}'
    return pkgrel, tag, current >= highest


def github_rows(endpoint, query):
    repo = os.environ['GITHUB_REPOSITORY']
    return subprocess.check_output([
        'gh', 'api', '--paginate', f'repos/{repo}/{endpoint}?per_page=100', '--jq', query,
    ], text=True).splitlines()


def release_history():
    # Imported tags and draft releases also reserve their package numbers.
    # Only a published stable release can raise the Latest version threshold.
    tags = set(github_rows('tags', '.[].name'))
    published = set()
    for row in github_rows('releases', '.[] | [.tag_name, .prerelease, .draft] | @tsv'):
        name, prerelease, draft = row.split('\t')
        tags.add(name)
        if prerelease == draft == 'false':
            published.add(name)
    return tags, published


def main():
    pinned = Path('.upstream-version').read_text().strip()
    version = sys.argv[1] or pinned
    version_tuple(version)
    tags, published = release_history() if os.environ.get('PUBLISH') == 'true' else (set(), set())
    pkgrel, tag, latest = plan(version, pinned, tags, published)
    print(f'version={version}')
    print(f'pkgrel={pkgrel}')
    print(f'tag={tag}')
    print(f'make_latest={str(latest).lower()}')


if __name__ == '__main__':
    main()
