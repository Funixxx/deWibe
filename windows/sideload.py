"""Local handoff only. Never read credentials or drive the Apple login UI."""
import os
import subprocess
import shutil
from pathlib import Path
from engine import Stop, ORIGINAL, identity, inspect_ipa, require, sha, version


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
    out=folder/(v+'.ipa')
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


def transfer(folder,settings,action=None,serial=None):
    cfg=settings.get('side')
    require(cfg,'Выбери Sideloadly.exe в настройках.')
    exe=Path(cfg['exe'])
    require(exe.is_file() and sha(exe)==cfg['digest'],
            'Sideloadly изменился. Выбери его заново в настройках.')
    pkg=settings.get('package')
    require(pkg,'Сначала проверь обновления.')
    path=stage(folder,pkg)
    helper=Path(__file__).with_name('Transfer.exe')
    args=[str(helper),str(exe),str(path)]
    if action:
        require(action in ('--probe','--start') and serial, 'Сначала привяжи iPhone.')
        args.extend([action,serial])
    subprocess.Popen([str(exe)],cwd=exe.parent)
    try:
        proc=subprocess.run(args,timeout=40)
    except subprocess.TimeoutExpired:
        raise Stop('Передача не подтверждена. Проверь окно Sideloadly.')
    require(proc.returncode==0,{
        3:'Открой главное окно Sideloadly и повтори передачу.',
        4:'Закрой открытые диалоги Sideloadly и оставь главное окно на экране.',
        5:'Окно выбора не появилось. Нажми «Скопировать путь», затем значок IPA и Ctrl+V.',
        6:'Не распознал окно выбора. Нажми «Скопировать путь» и вставь в поле имени файла.',
        7:'Не удалось подтвердить выбор. Проверь имя IPA и нажми «Открыть».',
        11:'Имя IPA под иконкой не совпало. Start не нажат (11).',
        15:'Windows не видит подпись под иконкой IPA. Start не нажат (15).',
        12:'Проверь выбранный iPhone в Sideloadly. Его ID не подтверждён.',
        13:'Кнопка Start недоступна или не распознана. Проверь окно Sideloadly.',
        14:'Данные в окне изменились. Автозапуск остановлен.',
        8:'Windows запретила доступ к окну. Запусти обе программы с обычными правами.'
    }.get(proc.returncode,'Не удалось передать IPA. Открой файл через «Показать IPA».'))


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
    if not manual and settings.get('failed_drop')==pkg['digest']:
        return 'Повтори передачу по кнопке «Обновить» или открой IPA вручную.'
    if pending and (not manual or pending.get("started")):
        if pending.get('started'):
            return 'Жду подтверждения версии '+pending['version']+'. Проверь запросы Sideloadly.'
        return 'Жду версию '+pending['version']+' на iPhone. Проверь Start в Sideloadly.'
    auto=bool(settings.get('auto_start') and settings.get('side_auto') and pkg.get('source')=='github')
    if auto:
        if settings.get('attempt')==pkg['digest']:
            return 'Запуск уже запрашивался. Проверь результат в Sideloadly.'
        settings['attempt']=pkg['digest']
        save()
    try:
        transfer(folder,settings,'--start' if auto else None,phone['udid'])
    except (Stop,OSError):
        settings['failed_drop']=pkg['digest']
        save()
        raise
    settings.pop('failed_drop',None)
    settings['sent']=dict(started=auto,version=pkg['version'],digest=pkg['digest'])
    save()
    if auto:return 'Start запрошен. Жду подтверждения с iPhone.'
    return 'Проверь IPA и нажми Start в Sideloadly.'
