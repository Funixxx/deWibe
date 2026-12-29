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
from sideload import configure, reveal, transfer, stage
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
    settings['side_auto']=settings.get('drop_auto',False)
    def save():
        write_json(FILE,settings)
    def report(s):
        events.put(('result',s))
    def show(phone,mode):
        nonlocal online
        online=bool(phone)
        events.put(('device',(phone,mode)))
    online=False
    deadline=0
    retry=0
    while True:
        try:
            cmd,arg=commands.get(timeout=10 if settings.get('sent') or not online else 25)
        except queue.Empty:
            cmd,arg='tick',None
        if cmd=='tick' and time.monotonic()<retry:
            continue
        events.put(('busy',True))
        try:
            if cmd=='copy':
                if not settings.get('package'):raise Stop('Сначала проверь обновления.')
                events.put(('copy',str(stage(HOME,settings['package']))))
                report('Путь скопирован. Нажми значок IPA в Sideloadly, затем Ctrl+V и Enter.')
                continue
            if cmd=='reveal':
                reveal(HOME,settings)
                report('Перетащи выделенный IPA в Sideloadly и нажми Start.')
                continue
            if cmd in ('side','setup','test') and arg:
                selected=configure(arg)
                if selected!=settings.get('side'):
                    settings['auto_start']=False
                    events.put(('start',False))
                settings['side']=selected
                save()
                if cmd=='setup':
                    report('Sideloadly подключён.')
                    continue
            if cmd=='test':
                report('Открываю окно выбора IPA в Sideloadly…')
                transfer(HOME,settings,'--probe',settings.get('phone',{}).get('udid'))
                report('IPA, iPhone и Start распознаны. Тест завершён без установки.')
                continue
            if cmd=='start':
                if arg and not (settings.get('phone') and settings.get('side')):
                    events.put(('start',False))
                    raise Stop('Сначала привяжи iPhone и выбери Sideloadly.')
                settings['auto_start']=arg
                if arg:
                    settings['side_auto']=settings['drop_auto']=True
                    events.put(('auto',True))
                else:
                    settings.pop('attempt',None)
                    settings.pop('sent',None)
                save()
                report('Автоматический Start включён.' if arg else 'Start теперь вручную.')
                continue
            if cmd=='auto':
                if not arg:
                    settings['auto_start']=False
                    events.put(('start',False))
                settings['drop_auto']=settings['side_auto']=arg
                save()
                report('Автопередача включена.' if arg else 'Автопередача выключена.')
                continue
            if cmd=='sign':
                settings['auto_start']=False
                events.put(('start',False))
                settings['drop_auto']=settings['side_auto']=False
                settings.pop('sent',None)
                events.put(('auto',False))
                settings['sign']=arg
                save()
            if cmd=='import':
                settings['package']=cache(arg[0],HOME,arg[1])
                settings.pop('sent',None)
                save()
            if cmd=='check' or (cmd=='side') or (cmd=='tick' and time.monotonic()>=deadline):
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
            result=asyncio.run(asyncio.wait_for(sync(HOME,settings,cmd=='bind',report,show,save,cmd=='side' or (cmd=='check' and bool(settings.get('side')) and not settings.get('sign'))),240))
            if cmd=='bind':events.put(('start',bool(settings.get('auto_start'))))
            report(result)

            if result.startswith(('Установлена','Продлена','Start запрошен')):
                events.put(('notify',result))
            retry=0
        except Exception as e:
            msg=str(e) if isinstance(e,Stop) else 'Проверь устройства Apple, файлы и доверие iPhone. '+type(e).__name__
            report(msg)
            events.put(('notify',msg))
            if not isinstance(e,Stop):
                show(None,'Переподключение')
            retry=time.monotonic()+(15 if not online else 45)
        finally:
            events.put(('busy',False))


def main():
    import win32api,win32event,win32crypt,winreg
    import pystray
    from PIL import Image
    import tkinter as tk
    from tkinter import filedialog, simpledialog, messagebox
    import device
    import customtkinter as ct
    root=ct.CTk()
    root.withdraw()
    root.iconbitmap(str(ICON))
    if '--self-test' in sys.argv:
        assert version('0.10.13')>version('0.10.12')
        assert Image.open(ICON).width>0
        assert win32crypt.CryptUnprotectData(win32crypt.CryptProtectData(b'ok','test',None,None,None,1),None,None,None,1)[1]==b'ok'
        import subprocess
        subprocess.run([str(ICON.with_name('Transfer.exe')),'--self-test'],check=True,timeout=38)
    else:
        mutex=win32event.CreateMutex(None,False,r'Local\deWibeLoaderWindows')
        if win32api.GetLastError()==183:
            messagebox.showinfo('deWibe','Loader уже работает. Открой его из трея.')
            return
    HOME.mkdir(exist_ok=True,parents=True)
    root.title('deWibe Loader 0.4.1')
    bg='#edf3fc'
    root.configure(bg=bg)
    root.resizable(False,False)
    import customtkinter as ct
    from PIL import ImageTk
    import math
    ct.set_appearance_mode('light')
    frame=ct.CTkFrame(root,fg_color=bg,corner_radius=0,width=404)
    frame.pack(fill='both',expand=True)
    ink='#10131b'
    grey='#53617a'
    def font(n,b=False):
        return ct.CTkFont('Segoe UI',n,weight='bold' if b else 'normal')
    def label(parent,text,size=14,bold=False,color=ink,**kw):
        return ct.CTkLabel(parent,text=text,font=font(size,bold),text_color=color,**kw)
    header=tk.Canvas(frame,width=404,height=139,highlightthickness=0,bg=bg)
    header.pack(fill='x')
    for y in range(139):
        f=(1-y/139)**2
        header.create_line(0,y,1500,y,fill='#%02x%02x%02x'%(237-int(60*f),243-int(34*f),252+int(3*f)))
    cat=ImageTk.PhotoImage(Image.open(ICON.with_name('cat.png')).resize((106,80),Image.Resampling.LANCZOS))
    mascot=header.create_image(202,48,image=cat)
    title=header.create_text(202,100,text='deWibe Loader',font=('Segoe UI',-27,'bold'),fill=ink)
    subtitle=header.create_text(202,127,text='WINDOWS    /    0.4.1',font=('Segoe UI',-11,'bold'),fill=grey)
    panel=ct.CTkFrame(frame,fg_color='white',corner_radius=23)
    panel.pack(fill='x',padx=20,pady=(12,0))
    rows=[]
    for i,title_text in enumerate(['iPhone','На устройстве','В кэше','Профиль до']):
        pad=(13,2) if i==0 else (2,13) if i==3 else 2
        label(panel,title_text,color=grey).grid(row=i,column=0,sticky='w',padx=19,pady=pad)
        value=label(panel,'—',15,True)
        value.grid(row=i,column=1,sticky='e',padx=19,pady=pad)
        rows.append(value)
    panel.columnconfigure(1,weight=1)
    result=label(frame,'Запуск…',14,True,wraplength=347,height=64,justify='center')
    result.pack(fill='x',padx=18,pady=(3,0))
    bar=ct.CTkProgressBar(frame,height=5,fg_color='#dbe4f3',progress_color='#2564f6',mode='indeterminate')
    bar.pack(fill='x',padx=30,pady=(1,14))
    bar.set(0)
    buttons=[]
    def button(title,fn,primary=False,parent=None):
        b=ct.CTkButton(parent or frame,text=title,command=fn,fg_color=ink if primary else 'white',
                     text_color='white' if primary else ink,hover_color='#235be0' if primary else '#dae8ff',
                     corner_radius=22,height=46 if primary else 36,font=font(16 if primary else 14,True))
        b.pack(fill='x',padx=20,pady=3)
        buttons.append(b)
        return b
    busy=False
    def animate():
        if root.state()=='normal':
            t=time.monotonic()
            x=header.winfo_width()/2
            header.coords(mascot,x,47+math.sin(t*(5 if busy else 2))*(5 if busy else 2.5))
            header.coords(title,x,100)
            header.coords(subtitle,x,127)
        root.after(32 if root.state()=='normal' else 500,animate)
    animate()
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
            cfg['phone']=True
            options.withdraw()
            commands.put(('bind',None))
    cfg=json.loads(FILE.read_text(encoding='utf8')) if FILE.exists() else {}
    side_auto=tk.BooleanVar(value=cfg.get('drop_auto',False))
    def choose_side(action="side"):
        candidates=[Path(os.environ[k])/'Sideloadly'/'Sideloadly.exe'
                    for k in ('LOCALAPPDATA','ProgramFiles','ProgramFiles(x86)') if k in os.environ]
        suggested=next((str(p) for p in candidates if p.exists()),'')
        path=cfg.get('side',{}).get('exe',suggested)
        if not path or not Path(path).is_file() or not messagebox.askyesno('Sideloadly','Использовать этот файл для новых IPA?\n'+path):
            path=filedialog.askopenfilename(title='Выбери установленный Sideloadly.exe',filetypes=[('Sideloadly','Sideloadly.exe')])
        if path:
            cfg['side']={'exe':path}
            options.withdraw()
            commands.put((action,path))
    def change_side():
        if side_auto.get() and not cfg.get('side'):
            side_auto.set(False)
            choose_side('setup')
        else:
            commands.put(('auto',side_auto.get()))
    def update_now():
        if not cfg.get('side') and not cfg.get('sign') and cfg.get('phone'):
            choose_side()
        else:
            commands.put(('check',None))
    button('Обновить',update_now,True)
    button('Проверить передачу IPA',lambda:commands.put(('test',None)) if cfg.get('side') else choose_side('test'))
    button('Скопировать путь',lambda:commands.put(('copy',None)))
    button('Показать IPA',lambda:commands.put(('reveal',None)))
    network=label(frame,'GitHub  ·  каждые 30 минут',12,color=grey,wraplength=345)
    network.pack(pady=(3,0))
    options=ct.CTkToplevel(root,fg_color=bg)
    options.withdraw()
    options.title('Настройки deWibe')
    options.resizable(False,False)
    options.protocol('WM_DELETE_WINDOW',options.withdraw)
    label(options,'Настройки',22,True).pack(pady=14)
    def open_options():
        options.deiconify()
        options.lift()
    button('Настройки',open_options).pack_configure(pady=(4,16))
    button('Привязать iPhone по USB',bind,parent=options)
    button('Выбрать Sideloadly.exe',lambda:choose_side('setup'),parent=options)
    button('Импортировать IPA',ipa,parent=options)
    button('Настроить локальную подпись',signer,parent=options)
    ct.CTkSwitch(options,text='Передавать новые IPA автоматически',variable=side_auto,
        command=change_side,font=font(13)).pack(anchor='w',padx=21,pady=(18,3))
    start_auto=tk.BooleanVar(value=cfg.get('auto_start',False))
    def change_start():
        if start_auto.get() and not messagebox.askyesno('Автоматическое обновление',
            'Разрешить Loader нажимать Start для новых версий deWibe с GitHub на привязанном iPhone? Проверь, что в Sideloadly выбран прежний Apple ID и Bundle ID.'):
            start_auto.set(False)
            return
        commands.put(('start',start_auto.get()))
    start_switch=ct.CTkSwitch(options,text='Автоматически нажимать Start',variable=start_auto,
        command=change_start,font=font(13))
    start_switch.pack(anchor='w',padx=21,pady=(8,3))
    label(options,'Только для новых релизов GitHub. Вход в Apple и запросы подтверждаешь сам.',
          12,color=grey,wraplength=300,justify='left').pack(anchor='w',padx=21,pady=(0,12))
    auto=tk.BooleanVar()
    with winreg.CreateKey(winreg.HKEY_CURRENT_USER,RUNKEY) as k:
        try:auto.set(bool(winreg.QueryValueEx(k,'deWibeLoader')[0]))
        except FileNotFoundError:pass
    def toggle():
        with winreg.CreateKey(winreg.HKEY_CURRENT_USER,RUNKEY) as k:
            if auto.get():winreg.SetValueEx(k,'deWibeLoader',0,winreg.REG_SZ,'"'+sys.executable+'" --tray')
            else:winreg.DeleteValue(k,'deWibeLoader')
    ct.CTkSwitch(options,text='Запускать вместе с Windows',variable=auto,command=toggle,font=font(13)).pack(anchor='w',padx=21,pady=(0,22))
    if '--self-test' in sys.argv:
        root.update()
        bar.start()
        root.update()
        bar.stop()
        root.destroy()
        Path('smoke.ok').touch()
        return
    item=pystray.MenuItem
    tray=pystray.Icon('deWibe',Image.open(ICON),'deWibe Loader',pystray.Menu(
        item('Открыть',lambda:events.put(('open',None)),default=True),
        item('Проверить',lambda:commands.put(('check',None))),
        item('Выйти',lambda:events.put(('exit',None)))))
    tray.run_detached()
    root.protocol('WM_DELETE_WINDOW',lambda:(options.withdraw(),root.withdraw()))
    if '--tray' not in sys.argv:root.deiconify()
    last=''
    def poll():
        nonlocal last,busy
        while not events.empty():
            kind,val=events.get()
            if kind=='exit':
                if busy:
                    root.deiconify()
                    result.configure(text='Дождись завершения проверки и повтори выход.')
                    continue
                tray.stop()
                root.destroy()
                return
            if kind=='open':root.deiconify();root.lift()
            if kind=='busy':
                busy=val
                start_switch.configure(state='disabled' if val else 'normal')
                if busy:bar.start()
                else:bar.stop();bar.set(0)
                for b in buttons:b.configure(state='disabled' if val else 'normal')
            if kind=='copy':
                root.clipboard_clear()
                root.clipboard_append(val)
            if kind=='start':start_auto.set(val)
            if kind=='auto':side_auto.set(val)
            if kind=='result':result.configure(text=val)
            if kind=='network':network.configure(text=val)
            if kind=='package':rows[2].configure(text=val)
            if kind=='device':
                p,mode=val
                rows[0].configure(text=mode)
                if p:
                    rows[1].configure(text=p['version'])
                    rows[3].configure(text=datetime.fromtimestamp(p['expiry']).strftime('%d.%m.%Y %H:%M') if p['expiry'] else p.get('expiry_note','Нет данных'))
                elif mode!='Проверка…':
                    rows[1].configure(text='—')
                    rows[3].configure(text='—')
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
