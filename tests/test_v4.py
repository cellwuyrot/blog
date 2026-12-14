import io, unittest
from pathlib import Path
import app as a
from fixtures import publish_samples

class V4(unittest.TestCase):
 def setUp(self):
  publish_samples(a)
  self.c=a.app.test_client(); self.h={'X-CSRF-Token':'token'}
  with self.c.session_transaction() as s:s['admin']=True;s['csrf']='token'
 def upload(self,path):
  with open(path,'rb') as f:r=self.c.post('/api/admin/upload',data={'file':(io.BytesIO(f.read()),'test.png')},headers=self.h)
  self.assertEqual(r.status_code,200);return r.json['url']
 def test_distinct_canvas_images_and_settings(self):
  one=self.upload(Path(a.ROOT)/'static/favicon.png');duplicate=self.upload(Path(a.ROOT)/'static/favicon.png');two=self.upload(Path(a.ROOT)/'static/sera.webp')
  p=next(x for x in a.projects() if x['slug']=='connect');p.update(cover=one,canvas_images=[duplicate,two],detail_image=two,detail_fit='contain',background_image=one,darkness=43,blur=5)
  self.assertEqual(self.c.post('/api/admin/projects',json=p,headers=self.h).status_code,200)
  p=next(x for x in a.projects() if x['slug']=='connect');cards=a.gallery_assets([p]);self.assertEqual([x['src'] for x in cards],[one,two]);self.assertEqual(len({x['src'] for x in cards}),2)
  page=self.c.get('/ru/project/connect');self.assertEqual(page.status_code,200);self.assertIn('detail-mode-contain',page.text);self.assertIn('rgba(12,12,12,0.43)',page.text);self.assertIn(two,page.text)
  for invalid in (-1,101,True):
   p['darkness']=invalid;self.assertEqual(self.c.post('/api/admin/projects',json=p,headers=self.h).status_code,400)
 def test_unsaved_preview_and_access(self):
  p=next(x for x in a.projects() if x['slug']=='connect');old=p['title']['ru'];p['title']['ru']='ПРЕДПРОСМОТР ТЕСТ';p['published']=False
  r=self.c.post('/api/admin/preview-unsaved/ru',json=p,headers=self.h);self.assertEqual(r.status_code,200);self.assertIn('ПРЕДПРОСМОТР ТЕСТ',r.text);self.assertNotIn('<script',r.text);self.assertIn('noindex',r.headers['X-Robots-Tag']);self.assertEqual(next(x for x in a.projects() if x['slug']=='connect')['title']['ru'],old)
  c=a.app.test_client();self.assertNotEqual(c.post('/api/admin/preview-unsaved/ru',json=p).status_code,200);self.assertNotEqual(c.get('/api/admin/media-audit').status_code,200)
 def test_vpn_downloads(self):
  visitor=a.app.test_client()
  def upload(key,name,data=b'VPN installer'):
   return self.c.post('/api/admin/vpn/'+key,data={'file':(io.BytesIO(data),name)},headers=self.h)
  try:
   self.assertEqual(upload('vpn_windows','setup.txt').status_code,400)
   self.assertEqual(upload('vpn_windows','setup.exe').status_code,200)
   previous=a.site_content()['vpn_windows']['id']
   self.assertEqual(upload('vpn_windows','setup.msi',b'Replacement installer').status_code,200)
   self.assertFalse((a.VPN_DIR/previous).exists())
   self.assertEqual(a.site_content()['vpn_windows']['name'],'setup.msi')
   self.assertEqual(upload('vpn_android','app.apk',b'Android APK').status_code,200)
   self.assertEqual(upload('vpn_android','empty.apk',b'').status_code,400)
   with visitor.get('/downloads/vpn_android') as download:
    self.assertEqual(download.data,b'Android APK')
    self.assertIn('app.apk',download.headers['Content-Disposition'])
   page=self.c.get('/ru/').text
   self.assertIn('СКАЧАТЬ VPN',page);self.assertIn('VPN Windows ↓',page)
   self.assertIn('VPN Android ↓',page);self.assertIn('VPN iPhone · В разработке',page)
   self.assertIn('VPN iPhone · In development',self.c.get('/en/').text)
   with visitor.get('/downloads/vpn_windows') as download:
    self.assertEqual(download.data,b'Replacement installer');self.assertIn('attachment',download.headers['Content-Disposition'])
   self.assertEqual(self.c.get('/downloads/vpn_iphone').status_code,404)
   admin=self.c.get('/admin').text
   self.assertIn('data-vpn-file="vpn_windows"',admin);self.assertIn('setup.msi',admin)
   self.assertEqual(self.c.delete('/api/admin/vpn/vpn_android',headers=self.h).status_code,200)
   self.assertEqual(self.c.get('/downloads/vpn_android').status_code,404)
  finally:
   for key in ('vpn_windows','vpn_android'):self.c.delete('/api/admin/vpn/'+key,headers=self.h)
 def test_contacts_and_media_audit(self):
  contacts={'telegram':'https://t.me/aclbt','email':'acoulbot@gmail.com','connect':'http://trioz.ru/connect','discord':'https://discord.com/users/123456789012345678'}
  self.assertEqual(self.c.post('/api/admin/site/contacts',json=contacts,headers=self.h).status_code,200);self.assertIn(contacts['discord'],self.c.get('/ru/').text)
  orphan=self.upload(Path(a.ROOT)/'static/favicon.png').split('/')[-1];r=self.c.get('/api/admin/media-audit');self.assertEqual(r.status_code,200);self.assertIn(orphan,[f['name'] for f in r.json['files']]);self.assertTrue((a.UPLOADS/orphan).exists())
