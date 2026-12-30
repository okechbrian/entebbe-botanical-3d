"""Fetch only the pinned CC0 input data for the offline Blender build."""
from hashlib import sha256
from pathlib import Path
from urllib.request import urlopen
from zipfile import ZipFile
import json

root = Path(__file__).resolve().parents[1]/'.data/mh-ranger'
root.mkdir(parents=True,exist_ok=True)
revision = 'a8bc2d54ff0ac92e78ff71431b1023eda42bf482'
base = f'https://raw.githubusercontent.com/makehumancommunity/makehuman/{revision}/makehuman/data/'
pack = 'https://files.makehumancommunity.org/asset_packs/makehuman_system_assets/makehuman_system_assets_cc0.zip'
manifest = json.loads(Path(__file__).with_name('ranger_sources.json').read_text())


def ok(path):
    if not path.exists():
        return False
    return sha256_stream(path)==manifest[str(path.relative_to(root).as_posix())]


def fetch(path,url):
    temp = path.with_suffix(path.suffix+'.part')
    with urlopen(url,timeout=120) as response, temp.open('wb') as out:
        for chunk in iter(lambda:response.read(1024*1024),b''):
            out.write(chunk)
    if sha256_stream(temp)!=manifest[path.name]:
        raise ValueError('Unexpected asset revision: '+path.name)
    temp.replace(path)


def sha256_stream(path):
    digest = sha256()
    with path.open('rb') as stream:
        for chunk in iter(lambda:stream.read(1024*1024),b''):
            digest.update(chunk)
    return digest.hexdigest()


for name in manifest:
    path = root/name
    if ok(path) or '/' in name:
        continue
    if name=='core.zip':
        url=pack
    elif name=='adult.target':
        url=base+'targets/macrodetails/african-female-young.target'
    elif name=='base.obj':
        url=base+'3dobjs/base.obj'
    else:
        url=base+'targets/expression/units/african/'+name
    fetch(path,url)
with ZipFile(root/'core.zip') as archive:
    for name,expected in manifest.items():
        if '/' not in name or ok(root/name):
            continue
        content = archive.read(name)
        if sha256(content).hexdigest()!=expected:
            raise ValueError('Unexpected content: '+name)
        (root/name).parent.mkdir(parents=True,exist_ok=True)
        (root/name).write_bytes(content)
print('Verified MakeHuman source assets.')
