import unittest
from unittest.mock import AsyncMock,patch
from datetime import datetime
from engine import *
import device


class Tests(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        tmp=TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.folder=Path(tmp.name)
        self.phone=dict(udid='demo',team='TEST',bundle=ORIGINAL,version='0.10.12',expiry=int(time.time())+5*DAY)
        self.settings=dict(phone=self.phone.copy())
        self.dev=AsyncMock()
        self.dev.read.return_value=self.phone.copy()
        self.prepare()

    def prepare(self,v='0.10.13',team='TEST'):
        self.until=int(time.time())+7*DAY
        p=dict(Entitlements={'application-identifier':team+'.'+ORIGINAL},TeamIdentifier=[team],
               ExpirationDate=datetime.fromtimestamp(self.until,timezone.utc).replace(tzinfo=None),ProvisionedDevices=['demo'])
        m=dict(CFBundleDisplayName='deWibe',CFBundleExecutable='App',CFBundleIdentifier=ORIGINAL,CFBundleShortVersionString=v)
        f=self.folder/'test.ipa'
        with zipfile.ZipFile(f,'w') as z:
            for n,b in [('Info.plist',plistlib.dumps(m)),('public/index.html',b'x'),('App',b'x'),('embedded.mobileprovision',plistlib.dumps(p))]:
                z.writestr('Payload/App.app/'+n,b)
        self.settings['package']=cache(f,self.folder,sha(f))
        async def install(path):
            self.dev.read.return_value=dict(self.phone,version=v,expiry=self.until)
        self.dev.install.side_effect=install

    async def run_update(self):
        return await update(self.folder,self.settings,self.phone,self.dev,None,lambda x:None)

    async def test_disconnect_resume_once(self):
        with patch.object(device,'list_devices',AsyncMock(return_value=[])):
            self.assertIn('Жду',await device.sync(self.folder,self.settings,False,None,lambda *a:None,None))
        await self.run_update()
        self.assertEqual(self.phone['version'],'0.10.13')
        await self.run_update()
        self.dev.install.assert_awaited_once()

    async def test_renew(self):
        self.phone['expiry']=self.dev.read.return_value['expiry']=int(time.time())+DAY
        self.prepare('0.10.12')
        await self.run_update()
        self.assertEqual(self.phone['expiry'],self.until)

    async def test_wrong_team(self):
        self.prepare(team='OTHER')
        with self.assertRaises(Stop):await self.run_update()
        self.dev.install.assert_not_called()

    async def test_changed_bundle(self):
        self.phone['bundle']='another'
        with self.assertRaises(Stop):await self.run_update()
        self.dev.install.assert_not_called()

    async def test_corruption(self):
        (self.folder/(self.settings['package']['digest']+'.ipa')).write_bytes(b'bad')
        with self.assertRaises(Stop):await self.run_update()
        self.dev.install.assert_not_called()

    async def test_unconfirmed(self):
        self.dev.install.side_effect=None
        with self.assertRaises(Stop):await self.run_update()

    def setup_side(self):
        import sideload
        exe=self.folder/'Sideloadly.exe'
        exe.write_bytes(b'test only')
        ipa=self.folder/'unsigned.ipa'
        with zipfile.ZipFile(self.folder/'test.ipa') as src,zipfile.ZipFile(ipa,'w') as dst:
            for n in src.namelist():
                if not n.endswith('mobileprovision'):dst.writestr(n,src.read(n))
        self.settings.update(side=sideload.configure(exe),side_auto=True,package=cache(ipa,self.folder,sha(ipa)))
        return lambda:sideload.handoff(self.folder,self.settings,self.phone,False,lambda:None)

    @patch('sideload.subprocess.run')
    @patch('sideload.subprocess.Popen')
    def test_external_confirmation(self,launch,drop):
        drop.return_value.returncode=0
        send=self.setup_side()
        self.assertIn('Start',send())
        self.assertIn('Жду',send())
        self.assertEqual(drop.call_args.args[0][2],str(self.folder/'deWibe-0.10.13.ipa'))
        self.phone['version']='0.10.13'
        self.assertIn('Установлена',send())
        self.assertIsNone(send())
        launch.assert_called_once()

    @patch('sideload.subprocess.run')
    @patch('sideload.subprocess.Popen')
    def test_changed_executable(self,launch,drop):
        drop.return_value.returncode=0
        send=self.setup_side()
        (self.folder/'Sideloadly.exe').write_bytes(b'changed')
        with self.assertRaises(Stop):send()
        launch.assert_not_called()

    @patch('sideload.subprocess.run')
    @patch('sideload.subprocess.Popen')
    def test_disabled_and_wrong_device(self,launch,drop):
        drop.return_value.returncode=0
        send=self.setup_side()
        self.settings['side_auto']=False
        self.assertIsNone(send())
        self.settings['side_auto']=True
        self.phone['udid']='different'
        with self.assertRaises(Stop):send()
        launch.assert_not_called()

    @patch('sideload.subprocess.run')
    @patch('sideload.subprocess.Popen')
    def test_external_corrupt_cache(self,launch,drop):
        drop.return_value.returncode=0
        send=self.setup_side()
        (self.folder/(self.settings['package']['digest']+'.ipa')).write_bytes(b'bad')
        with self.assertRaises(Stop):send()
        launch.assert_not_called()

    @patch('sideload.subprocess.run')
    @patch('sideload.subprocess.Popen')
    def test_refused_drop(self,launch,drop):
        send=self.setup_side()
        drop.return_value.returncode=5
        with self.assertRaises(Stop):send()
        self.assertNotIn('sent',self.settings)
        self.assertIn('Повтори',send())
        launch.assert_called_once()

    @patch('sideload.subprocess.run')
    @patch('sideload.subprocess.Popen')
    def test_auto_start_once(self,launch,drop):
        send=self.setup_side()
        drop.return_value.returncode=0
        self.settings['auto_start']=True
        self.settings['package']['source']='github'
        self.assertIn('Start запрошен',send())
        self.assertEqual(drop.call_args.args[0][-2:],['--start','demo'])
        self.assertIn('Жду',send())
        self.settings.pop('sent')
        self.assertIn('уже',send())
        drop.assert_called_once()

    @patch('sideload.subprocess.run')
    @patch('sideload.subprocess.Popen')
    def test_import_never_starts(self,launch,drop):
        send=self.setup_side()
        drop.return_value.returncode=0
        self.settings['auto_start']=True
        send()
        self.assertNotIn('--start',drop.call_args.args[0])

    def test_multiple_profiles(self):
        from types import SimpleNamespace
        def profile(t):
            return SimpleNamespace(plist=dict(Entitlements={'application-identifier':'T.b'},
                ProvisionedDevices=['ABC-123'],ExpirationDate=datetime.fromtimestamp(t,timezone.utc)))
        t=int(time.time())
        p=[profile(t-1),profile(t+100)]
        self.assertEqual(device.profile_dates(p,'T','b','abc123')[0],t+100)
        p.append(profile(t+200))
        self.assertIsNone(device.profile_dates(p,'T','b','abc123')[0])
        self.assertIn('несколько',device.profile_dates(p,'T','b','abc123')[1])
