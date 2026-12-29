import asyncio
import time
import base64
import secrets
import subprocess
from pathlib import Path
from pymobiledevice3.usbmux import list_devices
from pymobiledevice3.lockdown import create_using_usbmux
from pymobiledevice3.services.installation_proxy import InstallationProxyService
from pymobiledevice3.services.misagent import MisagentService
from cryptography.hazmat.primitives.serialization import pkcs12, BestAvailableEncryption, Encoding
from engine import ORIGINAL, require, version, expiration, check_profile, sha, profile_info, update


def serial_key(value):
    return value.replace('-','').lower()


def profile_dates(profiles,team,bundle,serial):
    dates=set()
    for profile in profiles:
        try:
            data=profile.plist
            key=data.get('Entitlements',{}).get('application-identifier')
            if key!=team+'.'+bundle:continue
            if not any(serial_key(x)==serial_key(serial) for x in data.get('ProvisionedDevices',[])):continue
            dates.add(expiration(data))
        except (KeyError,AttributeError,TypeError,ValueError):
            continue
    active=sorted(x for x in dates if x>time.time())
    if len(active)>1:
        return None,'от '+time.strftime('%d.%m.%Y',time.localtime(active[0]))+' (несколько)'
    if active:return active[0],''
    if dates:return max(dates),''
    return None,'Нет совпадения'


class Phone:
    def __init__(self, client, serial):
        self.client = client
        self.serial = serial

    async def read(self):
        async with InstallationProxyService(self.client) as service:
            apps = await service.get_apps(application_type='User')
        ids = [b for b,a in apps.items() if a.get('CFBundleDisplayName') == 'deWibe'
               and (b == ORIGINAL or b.startswith(ORIGINAL+'.'))]
        require(len(ids)==1, 'Нужна одна установленная копия deWibe с исходным ID или его суффиксом.')
        bundle = ids[0]
        app = apps[bundle]
        ent = app.get('Entitlements') or {}
        team = ent.get('com.apple.developer.team-identifier') or app.get('TeamIdentifier') or ent.get('application-identifier','').split('.')[0]
        if isinstance(team,list) and len(team)==1:
            team=team[0]
        require(team and isinstance(team,str), 'iOS не сообщила Team ID. Обновление приостановлено.')
        v = app.get('CFBundleShortVersionString')
        version(v)
        try:
            async with MisagentService(self.client) as service:
                profiles=await asyncio.wait_for(service.copy_all(),6)
                expiry,note=profile_dates(profiles,team,bundle,self.serial)
        except Exception:
            expiry,note=None,'Нет ответа iOS'
        return dict(udid=self.serial,bundle=bundle,team=team,version=v,expiry=expiry,expiry_note=note)

    async def install(self, path):
        async with InstallationProxyService(self.client) as service:
            await service.install_from_local(path,cmd='Upgrade')


def sign(src,tmp,phone,settings):
    import win32crypt
    cfg=settings.get('sign')
    require(cfg, 'Нажми «Обновить» или настрой локальную подпись.')
    exe=Path(cfg['exe'])
    require(sha(exe)==cfg['hash'],'zsign изменился. Настрой подпись повторно.')
    profile=tmp/'profile.mobileprovision'
    profile.write_bytes(Path(cfg['profile']).read_bytes())
    p=profile_info(profile.read_bytes())
    check_profile(p,phone)
    pw=win32crypt.CryptUnprotectData(base64.b64decode(cfg['pw']),None,None,None,1)[1]
    key,cert,chain=pkcs12.load_key_and_certificates(Path(cfg['key']).read_bytes(),pw or None)
    require(key and cert and cert.public_bytes(Encoding.DER) in p['DeveloperCertificates'],
            'Сертификат не соответствует профилю Apple.')
    nonce=secrets.token_hex(24)
    copy=tmp/'temporary.p12'
    copy.write_bytes(pkcs12.serialize_key_and_certificates(None,key,cert,chain,BestAvailableEncryption(nonce.encode())))
    out=tmp/'signed.ipa'
    try:
        proc=subprocess.run([str(exe),'-f','-k',str(copy),'-p',nonce,'-m',str(profile),
                             '-b',phone['bundle'],'-o',str(out),str(src)],cwd=tmp,
                            capture_output=True,timeout=100,creationflags=0x08000000)
        require(proc.returncode==0 and out.exists(),'Ошибка zsign. Проверь сертификат и профиль.')
        return out
    finally:
        copy.unlink(missing_ok=True)


async def sync(folder,settings,bind,report,show,save,manual=False):
    from sideload import handoff
    if not bind and not settings.get('phone'):
        return 'Подключи iPhone по USB и нажми «Привязать».'
    for delay in (0,1,2):
        if delay:await asyncio.sleep(delay)
        try:
            devices=await asyncio.wait_for(list_devices(),5)
        except Exception:
            if delay==2:
                show(None,'Сервис Apple')
                return 'Сервис Apple не ответил. Повторю поиск.'
            continue
        matches=[d for d in devices if (d.is_usb if bind else serial_key(d.serial)==serial_key(settings['phone']['udid']))]
        if matches:break
    if not matches:
        show(None,'Поиск iPhone')
        return 'Жду iPhone по USB.' if bind else 'Жду iPhone. Очередь сохранена.'
    require(not bind or len(matches)==1,'Оставь один iPhone на USB.')
    d=sorted(matches,key=lambda x:not x.is_usb)[0]
    mode='USB' if d.is_usb else 'Wi-Fi'
    async with await create_using_usbmux(serial=d.serial,connection_type=d.connection_type,
                                          autopair=bind,pair_timeout=45) as client:
        device=Phone(client,d.serial if bind else settings["phone"]["udid"])
        phone=await device.read()
        show(phone,mode)
        if bind:
            settings.pop('sent',None)
            settings.pop('attempt',None)
            settings['auto_start']=False
            settings['phone']=phone.copy()
            save()
            return 'Привязано. Включи синхронизацию по Wi-Fi в «Устройствах Apple».'
        from engine import identity
        identity(phone,settings['phone'])
        if settings['phone']!=phone:
            settings['phone']=phone.copy()
            save()
        external=handoff(folder,settings,phone,manual,save)
        if external:
            return external
        if settings.get('side') and not settings.get('sign') and not settings.get('package',{}).get('signed'):
            from engine import RENEW
            import time
            if settings.get('package') and version(settings['package']['version'])>version(phone['version']):
                return 'Обновление готово. Нажми «Обновить».'
            if phone.get('expiry') and phone['expiry']<time.time()+RENEW:
                raise Stop('Срок профиля истекает. Обнови подпись через Sideloadly.')
        result=await update(folder,settings,phone,device,sign,report)
        show(phone,mode)
        return result
