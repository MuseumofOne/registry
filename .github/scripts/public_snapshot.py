"""Freeze public catalogue exports without touching collectors, private data or live databases."""
from datetime import datetime, timezone
from hashlib import sha256
from pathlib import Path
from urllib.request import Request, urlopen
import json
import re
import sys
import zipfile

ART = 'https://index.museumofone.art'
MUSEUMS = 'https://museumnarrative.museumofone.art'
PIRR = 'https://registry.museumofone.art'
SOURCES = {
    'discourse.json': (ART + '/export/discourse.json', 'records'),
    'museum-artworks.json': (MUSEUMS + '/export/museum-artworks.json', 'narratives'),
    'museum-publications.json': (MUSEUMS + '/export/museum-publications.json', 'records'),
    'records.json': (PIRR + '/data/records.json', 'registry'),
}
MAX_BYTES = 70 * 1024 * 1024


def utc():
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat().replace('+00:00', 'Z')


def check(ok, message):
    if not ok:
        raise ValueError(message)


def fetch(url):
    req = Request(url, headers={'User-Agent': 'MuseumOfOne-PublicEditions/1.0', 'Accept': 'application/json'})
    with urlopen(req, timeout=60) as response:
        check(response.status == 200 and response.geturl() == url, 'Unexpected response at ' + url)
        data = response.read(MAX_BYTES + 1)
    check(0 < len(data) <= MAX_BYTES, 'Invalid size at ' + url)
    return data


def verify(name, data, pirr):
    url, kind = SOURCES[name]
    obj = json.loads(data)
    rows = obj['records']
    check(isinstance(rows, list) and len(rows) > 0, 'Empty or malformed export: ' + name)
    registry = kind == 'registry'
    if registry:
        check(obj['edition'] == pirr['edition'] and len(rows) == pirr['record_count'], 'PIRR edition mismatch')
        check(sha256(data).hexdigest() == pirr['sha256']['records.json'], 'PIRR checksum mismatch')
    else:
        check(obj['page'] == 1 and obj['pageSize'] == obj['total'] == len(rows), 'Incomplete export: ' + name)
    keys = set()
    for row in rows:
        key = row['id' if registry else 'indexId']
        check(isinstance(key, str) and re.fullmatch('[a-zA-Z0-9_-]+', key) and key not in keys, 'Bad or duplicate ID in ' + name)
        keys.add(key)
        check(isinstance(row['title'], str) and row['title'].strip(), 'Missing title: ' + name)
        path = ('id' if key.startswith('pir-prj-') else 'reference') if registry else kind
        expected = url.split('/export/')[0].split('/data/')[0] + '/' + path + '/' + key
        check(row['url' if registry else 'indexUrl'].rstrip('/') == expected, 'Record URL mismatch in ' + name)
        if not registry:
            check(row.get('originalUrl') and row.get('lastObserved'), 'Missing provenance: ' + name)
            check('searchText' not in row and 'evidence' not in row, 'Unexpected non-export fields')
    result = {'path':name, 'url':url, 'records':len(rows), 'bytes':len(data), 'sha256':sha256(data).hexdigest()}
    if registry:
        result['registryEdition'] = obj['edition']
    else:
        result['latestObservation'] = max(row['lastObserved'] for row in rows)
    return result


def prepare(out, month, get=fetch):
    check(re.fullmatch(r'\d{4}-(0[1-9]|1[012])', month), 'Invalid capture month')
    stamp = utc()
    pirr_url = PIRR + '/data/manifest.json'
    pirr_bytes = get(pirr_url)
    pirr = json.loads(pirr_bytes)
    blobs, items = {}, []
    for name, (url, _) in SOURCES.items():
        blobs[name] = get(url)
        meta = verify(name, blobs[name], pirr)
        meta['capturedAtUTC'] = utc()
        items.append(meta)
        print(name, meta['records'], meta['sha256'])
    # Do not combine two releases if a publisher switched files during capture.
    for name,(url,_) in SOURCES.items():
        check(get(url) == blobs[name], 'Export changed during capture: ' + name)
    check(pirr_bytes == get(pirr_url), 'Registry changed during capture')
    tag = 'services-' + month
    packet = {'version':tag, 'publisher':'Museum of One', 'startedAtUTC':stamp, 'completedAtUTC':utc(),
              'scope':'Four public metadata exports. Source dates differ. No full articles, private records or museum text histories.',
              'files':items}
    out.mkdir(parents=True, exist_ok=True)
    manifest = (json.dumps(packet,indent=2)+'\n').encode()
    notice = f"""Museum of One · Research services · {tag}

These files reproduce public metadata exports retrieved from the three services.
The manifest gives the capture time, source URL, record count and SHA-256 of each file.
Each source has its own observation dates. The capture time cannot date an edit.
Counts describe the coverage of the services. They cannot establish readership.

discourse.json — Global Art Criticism Index, bibliographic records.
museum-artworks.json — Museum Narratives Index, artwork records and change counts.
museum-publications.json — Museum Narratives Index, institutional publications.
records.json — Post-Interpretive Research Registry, including programme references.
A programme reference and a project identifier serve different purposes.

To verify the download, run sha256sum -c SHA256SUMS in the release folder.
After extraction, run the same command against the sums inside the ZIP.
Cite Museum of One, the service, {tag}, filename and record identifier, with
https://github.com/MuseumofOne/registry/releases/tag/{tag}
For a quotation cite the original source and retain its attribution and licence.
No new rights in third-party material are granted. This snapshot has no Zenodo DOI.
Send questions and corrections to research@museumofone.art.
"""
    blobs['manifest.json'] = manifest
    blobs['README.txt'] = notice.encode()
    def sums(files):
        return ''.join(sha256(b).hexdigest()+'  '+n+'\n' for n,b in files.items()).encode()
    archive = out / ('museum-of-one-' + tag + '.zip')
    with zipfile.ZipFile(archive, 'x', compression=zipfile.ZIP_DEFLATED, compresslevel=9) as z:
        for name, data in blobs.items():
            z.writestr(name, data)
        z.writestr('SHA256SUMS', sums(blobs))
    with zipfile.ZipFile(archive) as z:
        check(z.testzip() is None and all(z.read(k) == v for k,v in blobs.items()), 'Archive verification failed')
    (out/'manifest.json').write_bytes(manifest)
    (out/'SHA256SUMS').write_bytes(sums({archive.name:archive.read_bytes(), 'manifest.json':manifest}))
    return packet


if __name__ == '__main__':
    prepare(Path(sys.argv[1]), sys.argv[2])
