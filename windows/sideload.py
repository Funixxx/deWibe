"""Local handoff only. Never read credentials or drive the Apple login UI."""
import os
import subprocess
import shutil
from pathlib import Path
from engine import ORIGINAL, identity, inspect_ipa, require, sha, version


def configure(path):
    exe=Path(path).resolve()
    require(exe.name.lower()=='sideloadly.exe' and exe.is_file(),
            'Выбери установленный Sideloadly.exe.')
    return dict(exe=str(exe),digest=sha(exe))


def stage(folder,pkg):
    v=pkg['version']
    version(v)
    src=folder/(pkg['digest']+'.ipa')
    require(src.is_file() and sha(src)==pkg['digest'],'Проверь SHA-256 файла в кэше.')
    info=inspect_ipa(src)
    require(not info['profile'] and info['bundle']==ORIGINAL and info['version']==v,
            'Для Sideloadly нужен оригинальный неподписанный IPA deWibe.')
    out=folder/('deWibe-'+v+'.ipa')
    if not out.exists() or sha(out)!=pkg['digest']:
        tmp=out.with_suffix('.part')
        shutil.copyfile(src,tmp)
        require(sha(tmp)==pkg['digest'],'Файл изменился при копировании.')
        tmp.replace(out)
    return out


def reveal(folder,settings):
    pkg=settings.get('package')
    require(pkg,'Сначала проверь обновления.')
    path=stage(folder,pkg)
    subprocess.Popen([str(Path(os.environ['WINDIR'])/'explorer.exe'),'/select,',str(path)])


def handoff(folder,settings,phone,manual,save):
    identity(phone,settings['phone'])
    pkg=settings.get('package')
    pending=settings.get('sent')
    if pending and version(phone['version'])>=version(pending['version']):
        settings.pop('sent')
        save()
        return 'Установлена версия '+phone['version']+' · проверено на iPhone'
    if not pkg or pkg['signed'] or version(pkg['version'])<=version(phone['version']):
        return None
    if not manual and not settings.get('side_auto') and not pending:
        return None
    if not manual and pending:
        return 'Жду версию '+pending['version']+' на iPhone. Проверь Start в Sideloadly.'
    cfg=settings.get('side')
    require(cfg,'Нажми «Открыть в Sideloadly» и выбери Sideloadly.exe.')
    exe=Path(cfg['exe'])
    require(exe.is_file() and sha(exe)==cfg['digest'],
            'Sideloadly изменился. Открой его через кнопку и выбери заново.')
    path=stage(folder,pkg)
    subprocess.Popen([str(exe),str(path)],cwd=exe.parent)
    settings['sent']=dict(version=pkg['version'],digest=pkg['digest'])
    save()
    return 'Проверь IPA и нажми Start в Sideloadly. Если поле пустое, перетащи файл через «Показать IPA».'
