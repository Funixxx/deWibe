"""deWibe Loader. Keep update decisions separate from transport and the UI."""
import hashlib
import json
import os
import plistlib
import re
import ssl
import time
import urllib.error
import urllib.request
import zipfile
from datetime import timezone
from pathlib import Path
from tempfile import TemporaryDirectory

ORIGINAL = 'app.dewibe.player'
REPO = 'Funixxx/deWibe'
LIMIT = 200 * 1024**2
RENEW = 48 * 3600
DAY = 86400


class Stop(Exception):
    pass


def require(ok, reason):
    if not ok:
        raise Stop(reason)


def version(s):
    require(isinstance(s, str) and re.fullmatch(r'\d{1,5}\.\d{1,5}\.\d{1,5}', s),
            'Ожидалась стабильная версия вида 0.10.13.')
    return tuple(map(int, s.split('.')))


def sha(path):
    with open(path, 'rb') as f:
        return hashlib.file_digest(f, 'sha256').hexdigest()


def profile_info(raw):
    start = raw.find(b'<?xml')
    end = raw.find(b'</plist>', start)
    require(start >= 0 and end > start, 'Профиль Apple не читается.')
    return plistlib.loads(raw[start:end + 8])


def expiration(profile):
    return int(profile['ExpirationDate'].replace(tzinfo=timezone.utc).timestamp())


def check_profile(p, device):
    key = p.get('Entitlements', {}).get('application-identifier', '')
    require(p.get('TeamIdentifier') == [device['team']] and
            key == device['team'] + '.' + device['bundle'],
            'Не совпадает Team ID или Bundle ID. Установка остановлена.')
    require(device['udid'] in p.get('ProvisionedDevices', []),
            'Для этого iPhone нужен персональный профиль разработки или Ad Hoc.')
    require(expiration(p) > time.time() + 300, 'Профиль истёк. Обнови его в Apple Developer.')
    return expiration(p)


def inspect_ipa(path):
    require(0 < path.stat().st_size <= LIMIT, 'Недопустимый размер IPA.')
    with zipfile.ZipFile(path) as z:
        names = z.namelist()
        require(len(names) < 8000 and len(set(names)) == len(names)
                and sum(i.file_size for i in z.infolist()) < LIMIT * 3, 'Неверная структура IPA.')
        for i in z.infolist():
            require(not (i.filename.startswith('/') or '\\' in i.filename or ':' in i.filename
                    or '..' in i.filename.split('/') or (i.external_attr >> 16) & 0o170000 == 0o120000),
                    'Небезопасный путь в архиве.')
        infos = [n for n in names if re.fullmatch(r'Payload/[^/]+\.app/Info.plist', n)]
        require(len(infos) == 1 and not z.testzip(), 'Повреждён IPA.')
        root = infos[0][:-len('Info.plist')]
        meta = plistlib.loads(z.read(infos[0]))
        require(meta.get('CFBundleDisplayName') == 'deWibe' and
                root + meta['CFBundleExecutable'] in names and root+'public/index.html' in names,
                'Выбери пакет deWibe для iPhone.')
        v = meta['CFBundleShortVersionString']
        version(v)
        prof = root + 'embedded.mobileprovision'
        return dict(version=v, bundle=meta['CFBundleIdentifier'],
                    profile=profile_info(z.read(prof)) if prof in names else None)


def write_json(path, data):
    tmp = path.with_suffix('.tmp')
    tmp.write_text(json.dumps(data, ensure_ascii=False), encoding='utf8')
    tmp.replace(path)


def cache(path, dest, digest, expected=None):
    require(re.fullmatch('[a-f0-9]{64}', digest) and sha(path) == digest,
            'Не совпадает SHA-256. Установка отменена.')
    info = inspect_ipa(path)
    require(not expected or info['version'] == expected, 'Версия не совпадает с релизом.')
    require(info['profile'] or info['bundle'] == ORIGINAL, 'Неизвестный Bundle ID.')
    target = dest / (digest + '.ipa')
    if not target.exists() or sha(target) != digest:
        import shutil
        tmp = target.with_suffix('.part')
        shutil.copyfile(path, tmp)
        require(sha(tmp) == digest, 'IPA изменился при копировании.')
        tmp.replace(target)
    return dict(version=info['version'], digest=digest, signed=bool(info['profile']))


def fetch(url, limit, sink):
    import certifi
    ctx = ssl.create_default_context(cafile=certifi.where())
    req = urllib.request.Request(url, headers={'User-Agent':'deWibe-Loader/0.1'})
    with urllib.request.urlopen(req, context=ctx, timeout=25) as resp:
        require(resp.url.startswith('https://'), 'Нужен HTTPS.')
        n = 0
        while block := resp.read(131072):
            n += len(block)
            require(n <= limit, 'Слишком большой ответ.')
            sink.write(block)


def github(folder, minimum):
    import io
    buf = io.BytesIO()
    try:
        fetch('https://api.github.com/repos/'+REPO+'/releases/latest', 2**21, buf)
    except urllib.error.HTTPError as e:
        if e.code == 404:
            return None
        raise
    r = json.loads(buf.getvalue())
    if r['draft'] or r['prerelease']:
        return None
    v = r['tag_name'].removeprefix('v')
    if version(v) <= version(minimum):
        return None
    assets = [a for a in r['assets'] if a['name'].lower() in
              ('dewibe-'+v+'.ipa', 'dewibe.ipa', 'dewibe-v'+v+'.ipa')]
    require(len(assets) == 1, 'Нужен один deWibe IPA в релизе '+v+'.')
    asset = assets[0]
    digest = asset.get('digest') or ''
    require(re.fullmatch(r'sha256:[a-f0-9]{64}', digest), 'GitHub не предоставил SHA-256.')
    url = asset['browser_download_url']
    require(url.startswith('https://github.com/'+REPO+'/releases/download/'), 'Неизвестный источник IPA.')
    with TemporaryDirectory(dir=folder) as temp:
        path = Path(temp)/'download.ipa'
        with path.open('wb') as out:
            fetch(url, LIMIT, out)
        return dict(cache(path, folder, digest[7:], v), source='github')


def identity(phone, saved):
    require(phone['udid'] == saved['udid'] and phone['bundle'] == saved['bundle']
            and phone['team'] == saved['team'] and saved['team'],
            'Другой iPhone, Bundle ID или Team ID. Ничего не удалено.')


async def update(folder, settings, phone, device, sign, report):
    identity(phone, settings['phone'])
    package = settings.get('package')
    expiry = phone.get('expiry')
    due = bool(expiry and expiry < time.time() + RENEW)
    if not package or version(package['version']) < version(phone['version']):
        if due:
            raise Stop('Подпись истекает. Добавь актуальный IPA и новый профиль Apple.')
        return 'Ожидаю новую версию.'
    new = version(package['version']) > version(phone['version'])
    if not new and not due:
        return 'Текущая версия установлена.'
    src = folder / (package['digest']+'.ipa')
    require(src.is_file() and sha(src) == package['digest'], 'Файл отсутствует или SHA-256 не совпадает.')
    info = inspect_ipa(src)
    require(info['version'] == package['version'], 'Версия пакета изменилась.')
    if info['profile']:
        require(info['bundle'] == phone['bundle'], 'Bundle ID отличается. Установка остановлена.')
        check_profile(info['profile'], phone)
    else:
        require(info['bundle'] == ORIGINAL, 'Посторонний пакет.')
    with TemporaryDirectory(dir=folder) as tmp:
        candidate = src
        if not info['profile'] or (due and expiration(info['profile']) <= expiry):
            report('Подготовка подписи…')
            candidate = sign(src, Path(tmp), phone, settings)
        checked = inspect_ipa(candidate)
        require(checked['bundle'] == phone['bundle'] and checked['version'] == package['version']
                and checked['profile'], 'Проверь подпись IPA и Bundle ID.')
        until = check_profile(checked['profile'], phone)
        if due:
            require(until > expiry, 'Нужен профиль Apple с более поздней датой окончания.')
        before = await device.read()
        identity(before, phone)
        require(before['version'] == phone['version'] and before.get('expiry') == expiry,
                'Состояние изменилось. Нажми «Проверить».')
        report('Обновляю приложение на iPhone…')
        await device.install(candidate)
        after = await device.read()
        identity(after, phone)
        require(after['version'] == checked['version'], 'Версия на iPhone пока не подтверждена.')
        if due:
            require((after.get('expiry') or 0) > expiry, 'Продление пока не подтверждено на iPhone.')
        phone.update(after)
        return ('Установлена версия ' if new else 'Продлена подпись ') + after['version']
