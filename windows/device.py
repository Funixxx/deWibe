import asyncio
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
        dates = set()
        try:
            async with MisagentService(self.client) as service:
                for p in await service.copy_all():
                    data = p.plist
                    if data.get('Entitlements',{}).get('application-identifier') == team+'.'+bundle and self.serial in data.get('ProvisionedDevices',[]):
                        dates.add(expiration(data))
        except Exception:
            dates.clear()
        return dict(udid=self.serial,bundle=bundle,team=team,version=v,
                    expiry=dates.pop() if len(dates)==1 else None)

    async def install(self, path):
        async with InstallationProxyService(self.client) as service:
            await service.install_from_local(path,cmd='Upgrade')


def sign(src,tmp,phone,settings):
    import win32crypt
    cfg=settings.get('sign')
    require(cfg, 'Нажми «Открыть в Sideloadly» или настрой локальную подпись.')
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
    devices=await list_devices()
    matches=[d for d in devices if (d.is_usb if bind else d.serial==settings['phone']['udid'])]
    if not matches:
        show(None,'Нет связи')
        return 'Жду iPhone по USB.' if bind else 'Жду iPhone. Очередь сохранена.'
    require(not bind or len(matches)==1,'Оставь один iPhone на USB.')
    d=sorted(matches,key=lambda x:not x.is_usb)[0]
    mode='USB' if d.is_usb else 'Wi-Fi'
    async with await create_using_usbmux(serial=d.serial,connection_type=d.connection_type,
                                          autopair=bind,pair_timeout=45) as client:
        device=Phone(client,d.serial)
        phone=await device.read()
        show(phone,mode)
        if bind:
            settings.pop('sent',None)
            settings['phone']=phone.copy()
            save()
            return 'Привязано. Включи синхронизацию по Wi-Fi в «Устройствах Apple».'
        external=handoff(folder,settings,phone,manual,save)
        if external:
            return external
        if settings.get('side') and not settings.get('sign') and not settings.get('package',{}).get('signed'):
            from engine import RENEW
            import time
            if settings.get('package') and version(settings['package']['version'])>version(phone['version']):
                return 'Обновление готово. Нажми «Открыть в Sideloadly».'
            if phone.get('expiry') and phone['expiry']<time.time()+RENEW:
                raise Stop('Срок профиля истекает. Обнови подпись через Sideloadly.')
        result=await update(folder,settings,phone,device,sign,report)
        show(phone,mode)
        return result
