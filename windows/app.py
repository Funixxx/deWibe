import os
import sys
import time
import traceback
import queue
import threading
import base64
import asyncio
import json
from pathlib import Path
from datetime import datetime
from sideload import configure, reveal
from engine import Stop, cache, github, sha, write_json, version

ICON=Path(__file__).with_name('icon.ico')
HOME=Path(os.environ.get('LOCALAPPDATA', '.'))/'deWibe Loader'
FILE=HOME/'settings.json'
events=queue.Queue()
commands=queue.Queue()
RUNKEY=r'Software\Microsoft\Windows\CurrentVersion\Run'


def worker():
    from device import sync
    settings=json.loads(FILE.read_text(encoding='utf8')) if FILE.exists() else {}
    def save():
        write_json(FILE,settings)
    def report(s):
        events.put(('result',s))
    def show(phone,mode):
        events.put(('device',(phone,mode)))
    deadline=0
    retry=0
    while True:
        try:
            cmd,arg=commands.get(timeout=10 if settings.get('sent') else 45)
        except queue.Empty:
            cmd,arg='tick',None
        if cmd=='tick' and time.monotonic()<retry:
            continue
        events.put(('busy',True))
        try:
            if cmd=='reveal':
                reveal(HOME,settings)
                report('Перетащи выделенный IPA в Sideloadly и нажми Start.')
                continue
            if cmd=='side':
                settings['side']=configure(arg)
                settings['side_auto']=True
                save()
            if cmd=='auto':
                settings['side_auto']=arg
                save()
                report('Автопередача включена.' if arg else 'Автопередача выключена.')
                continue
            if cmd=='sign':
                settings['side_auto']=False
                settings.pop('sent',None)
                events.put(('auto',False))
                settings['sign']=arg
                save()
            if cmd=='import':
                settings['package']=cache(arg[0],HOME,arg[1])
                settings.pop('sent',None)
                save()
            if cmd=='check' or (cmd=='side' and not settings.get('package')) or (cmd=='tick' and time.monotonic()>=deadline):
                deadline=time.monotonic()+1800
                report('Проверяю GitHub…')
                try:
                    package=github(HOME,settings.get('package',{}).get('version','0.0.0'))
                    if package:
                        settings['package']=package
                        save()
                    events.put(('network','GitHub  ·  '+time.strftime('%H:%M')+('  ·  загружено' if package else '  ·  новых IPA нет')))
                except Exception as e:
                    events.put(('network',str(e) if isinstance(e,Stop) else 'GitHub недоступен. Проверю позже.'))
            events.put(('package',settings.get('package',{}).get('version','—')))
            if cmd!='tick':show(None,'Проверка…')
            result=asyncio.run(asyncio.wait_for(sync(HOME,settings,cmd=='bind',report,show,save,cmd=='side'),240))
            report(result)

            if result.startswith(('Установлена','Продлена')):
                events.put(('notify',result))
            retry=0
        except Exception as e:
            msg=str(e) if isinstance(e,Stop) else 'Проверь устройства Apple, файлы и доверие iPhone. '+type(e).__name__
            report(msg)
            events.put(('notify',msg))
            retry=time.monotonic()+280
        finally:
            events.put(('busy',False))


def main():
    import win32api,win32event,win32crypt,winreg
    import pystray
    from PIL import Image
    import tkinter as tk
    from tkinter import filedialog, simpledialog, messagebox
    import device
    root=tk.Tk()
    root.withdraw()
    root.iconbitmap(str(ICON))
    if '--self-test' in sys.argv:
        assert version('0.10.13')>version('0.10.12')
        assert Image.open(ICON).width>0
        assert win32crypt.CryptUnprotectData(win32crypt.CryptProtectData(b'ok','test',None,None,None,1),None,None,None,1)[1]==b'ok'
        Path('smoke.ok').touch()
        root.destroy()
        return
    mutex=win32event.CreateMutex(None,False,r'Local\deWibeLoaderWindows')
    if win32api.GetLastError()==183:
        messagebox.showinfo('deWibe','Loader уже работает. Открой его из трея.')
        return
    HOME.mkdir(exist_ok=True,parents=True)
    root.title('deWibe Loader 0.2')
    bg='#f1f5fc'
    root.configure(bg=bg)
    root.resizable(False,False)
    box=tk.Frame(root,bg=bg,padx=25,pady=10)
    box.pack()
    def label(parent,text,size=11,bold=False,color='#151921',**kw):
        return tk.Label(parent,text=text,font=('Segoe UI',size,'bold' if bold else 'normal'),
                        bg=parent['bg'],fg=color,anchor='w',justify='left',**kw)
    label(box,'deWibe Loader',23,True).pack(fill='x')
    network=label(box,'GitHub  ·  каждые 30 минут',10,color='#51627c',wraplength=390)
    network.pack(fill='x',pady=(0,16))
    panel=tk.Frame(box,bg='white',padx=15,pady=10)
    panel.pack(fill='x')
    rows=[]
    for i,title in enumerate(['iPhone','На устройстве','В очереди / кэше','Профиль до']):
        label(panel,title,color='#52627a').grid(row=i,column=0,sticky='w',pady=4)
        value=label(panel,'—',11,True)
        value.grid(row=i,column=1,sticky='e')
        rows.append(value)
    panel.columnconfigure(1,weight=1)
    result=label(box,'Запуск…',11,True,wraplength=390,height=4)
    result.pack(fill='x')
    buttons=[]
    def button(title,fn,primary=False):
        b=tk.Button(box,text=title,command=fn,bg='#155eee' if primary else 'white',
                    fg='white' if primary else '#15213a',font=('Segoe UI',11,'bold'),
                    bd=0,pady=6,width=36,cursor='hand2')
        b.pack(fill='x',pady=3)
        buttons.append(b)
    def pick(ext):
        return filedialog.askopenfilename(filetypes=[(ext,'*.'+ext)])
    def ipa():
        path=pick('ipa')
        if not path:return
        known='395f884e46f815062991d8abdab7c74309b3f375c65c0295dc39942de63fd9b9'
        digest=simpledialog.askstring('Импорт IPA','SHA-256 от автора сборки',initialvalue=known if sha(path)==known else '')
        if digest: commands.put(('import',(Path(path),digest.strip().lower())))
    def signer():
        if not messagebox.askokcancel('Локальная подпись','Выбери доверенный zsign.exe, профиль .mobileprovision и сертификат .p12. Пароль P12 защищается Windows DPAPI. Не вводи пароль Apple.'):return
        exe=pick('exe')
        if not exe:return
        prof=pick('mobileprovision')
        if not prof:return
        key=pick('p12')
        if not key:return
        pw=simpledialog.askstring('Подпись','Пароль файла P12',show='*')
        if pw is None:return
        blob=win32crypt.CryptProtectData(pw.encode(),'deWibe',None,None,None,1)
        commands.put(('sign',dict(exe=exe,hash=sha(exe),profile=prof,key=key,pw=base64.b64encode(blob).decode())))
    def bind():
        if messagebox.askyesno('Привязать','Использовать подключённый по USB iPhone для обновлений deWibe?'):
            commands.put(('bind',None))
    cfg=json.loads(FILE.read_text(encoding='utf8')) if FILE.exists() else {}
    side_auto=tk.BooleanVar(value=cfg.get('side_auto',False))
    def choose_side():
        candidates=[Path(os.environ[k])/'Sideloadly'/'Sideloadly.exe'
                    for k in ('LOCALAPPDATA','ProgramFiles','ProgramFiles(x86)') if k in os.environ]
        suggested=next((str(p) for p in candidates if p.exists()),'')
        path=cfg.get('side',{}).get('exe',suggested)
        if not path or not Path(path).is_file() or not messagebox.askyesno('Sideloadly','Использовать этот файл для новых IPA?\n'+path):
            path=filedialog.askopenfilename(title='Выбери установленный Sideloadly.exe',filetypes=[('Sideloadly','Sideloadly.exe')])
        if path:
            cfg['side']={'exe':path}
            side_auto.set(True)
            commands.put(('side',path))
    def change_side():
        if side_auto.get() and not cfg.get('side'):
            side_auto.set(False)
            choose_side()
        else:
            commands.put(('auto',side_auto.get()))
    button('Открыть в Sideloadly',choose_side,True)
    button('Проверить и обновить',lambda:commands.put(('check',None)))
    button('Показать IPA',lambda:commands.put(('reveal',None)))
    button('Привязать iPhone по USB',bind)
    button('Импортировать IPA',ipa)
    button('Настроить подпись',signer)
    tk.Checkbutton(box,text='Открывать новые версии в Sideloadly',variable=side_auto,command=change_side,bg=bg,font=('Segoe UI',10)).pack(anchor='w',pady=(8,0))
    auto=tk.BooleanVar()
    with winreg.CreateKey(winreg.HKEY_CURRENT_USER,RUNKEY) as k:
        try:auto.set(bool(winreg.QueryValueEx(k,'deWibeLoader')[0]))
        except FileNotFoundError:pass
    def toggle():
        with winreg.CreateKey(winreg.HKEY_CURRENT_USER,RUNKEY) as k:
            if auto.get():winreg.SetValueEx(k,'deWibeLoader',0,winreg.REG_SZ,'"'+sys.executable+'" --tray')
            else:winreg.DeleteValue(k,'deWibeLoader')
    tk.Checkbutton(box,text='Запускать вместе с Windows',variable=auto,command=toggle,bg=bg,font=('Segoe UI',10)).pack(anchor='w',pady=(12,0))
    item=pystray.MenuItem
    tray=pystray.Icon('deWibe',Image.open(ICON),'deWibe Loader',pystray.Menu(
        item('Открыть',lambda:events.put(('open',None)),default=True),
        item('Проверить',lambda:commands.put(('check',None))),
        item('Выйти',lambda:events.put(('exit',None)))))
    tray.run_detached()
    root.protocol('WM_DELETE_WINDOW',root.withdraw)
    if '--tray' not in sys.argv:root.deiconify()
    last=''
    def poll():
        nonlocal last
        while not events.empty():
            kind,val=events.get()
            if kind=='exit':
                if buttons[0]['state']=='disabled':
                    root.deiconify()
                    result.configure(text='Дождись завершения проверки и повтори выход.')
                    continue
                tray.stop()
                root.destroy()
                return
            if kind=='open':root.deiconify();root.lift()
            if kind=='busy':
                for b in buttons:b.configure(state='disabled' if val else 'normal')
            if kind=='auto':side_auto.set(val)
            if kind=='result':result.configure(text=val)
            if kind=='network':network.configure(text=val)
            if kind=='package':rows[2].configure(text=val)
            if kind=='device':
                p,mode=val
                rows[0].configure(text=mode)
                if p:
                    rows[1].configure(text=p['version'])
                    rows[3].configure(text=datetime.fromtimestamp(p['expiry']).strftime('%d.%m.%Y %H:%M') if p['expiry'] else 'Неизвестно')
            if kind=='notify' and val!=last:
                last=val
                try:tray.notify(val,'deWibe Loader')
                except Exception:pass
        root.after(100,poll)
    threading.Thread(target=worker,daemon=True).start()
    commands.put(('tick',None))
    poll()
    root.mainloop()


if __name__=='__main__':
    try:main()
    except Exception:
        if '--self-test' in sys.argv:
            Path('smoke.err').write_text(traceback.format_exc(),encoding='utf8')
            sys.exit(1)
        raise
