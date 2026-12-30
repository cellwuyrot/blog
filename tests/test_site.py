import os,tempfile,sys,json,io,unittest,re,xml.etree.ElementTree as ET
from urllib.parse import urlparse
D=tempfile.TemporaryDirectory();os.environ['DATA_DIR']=D.name;os.environ['SITE_URL']='https://acoulbot.space';sys.path.insert(0,os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import app as a
from fixtures import publish_samples
class Web(unittest.TestCase):
 @classmethod
 def setUpClass(cls): publish_samples(a); cls.c=a.app.test_client()
 def test_public(self):
  for lang in ['ru','en']:
   for path in ['','news','about','privacy','project/tophit','project/asiabasa','project/connect']:
    r=self.c.get('/'+lang+'/'+path);s=r.get_data(as_text=True);self.assertEqual(r.status_code,200,path);self.assertEqual(len(re.findall(r'<h1\b',s)),1,path);self.assertIn('rel="canonical"',s);self.assertIn('hreflang="en"',s);self.assertIn('property="og:image"',s)
  self.assertEqual(self.c.get('/ru/project/sera').status_code,301);self.assertEqual(self.c.get('/ru/project/sera').headers['Location'],'/ru/book');self.assertEqual(self.c.get('/ru/nope').status_code,404);self.assertEqual(self.c.get('/project/tophit').status_code,301)
  self.assertIn('/ru/project/tophit',self.c.get('/ru/').text)
 def test_sitemap_feed(self):
  r=self.c.get('/sitemap.xml');root=ET.fromstring(r.data);locs=[e.text for e in root.findall('{*}url/{*}loc')];self.assertGreaterEqual(len(locs),16)
  for loc in locs:self.assertEqual(self.c.get(urlparse(loc).path).status_code,200,loc)
  self.assertIn('Sitemap: https://acoulbot.space/sitemap.xml',self.c.get('/robots.txt').text)
  root=ET.fromstring(self.c.get('/ru/feed.xml').data);urls=[i.findtext('link') for i in root.findall('./channel/item')];self.assertTrue(any('journal' in u for u in urls));self.assertFalse(any('tophit' in u for u in urls))
 def test_auth_validation_upload(self):
  self.assertEqual(self.c.get('/api/admin/projects').status_code,401);self.assertEqual(self.c.get('/ru/preview/1').status_code,302)
  with self.c.session_transaction() as s:s['admin']=True;s['csrf']='secret'
  self.assertIn('noindex',self.c.get('/ru/preview/1').headers['X-Robots-Tag'])
  p=a.project('test-example',a.t('','English'),a.t('категория','category'),a.t('описание','description'),'');p['kind']='news'
  self.assertEqual(self.c.post('/api/admin/projects',json=p,headers={'X-CSRF-Token':'secret'}).status_code,400)
  p['published']=False;r=self.c.post('/api/admin/projects',json=p,headers={'X-CSRF-Token':'secret'});self.assertEqual(r.status_code,200);self.assertNotIn('test-example',self.c.get('/sitemap.xml').text)
  p['id']=r.json['id'];p['title']['ru']='Заголовок';p['published']=True;r=self.c.post('/api/admin/projects',json=p,headers={'X-CSRF-Token':'secret'});self.assertEqual(r.status_code,200);self.assertIn('test-example',self.c.get('/ru/feed.xml').text)
  self.assertEqual(self.c.post('/api/admin/upload',data={'file':(io.BytesIO(b'not-image'),'test.png')},headers={'X-CSRF-Token':'secret'}).status_code,400)
  data=b'GIF89a'+b'x'*100;r=self.c.post('/api/admin/upload',data={'file':(io.BytesIO(data),'test.gif')},headers={'X-CSRF-Token':'secret'});self.assertEqual(r.status_code,200);response=self.c.get(r.json['url']);self.assertEqual(response.data,data);response.close()
 def test_publication_attachments(self):
  admin=a.app.test_client()
  visitor=a.app.test_client()
  upload='/api/admin/attachments'
  headers={'X-CSRF-Token':'secret'}
  self.assertEqual(visitor.post(upload).status_code,401)
  with admin.session_transaction() as s:s['admin']=True;s['csrf']='secret'
  self.assertEqual(admin.post(upload).status_code,403)
  files=[]
  payloads=[('Программа.exe',b'MZ example'),('Source.zip',b'PK example')]
  for name,content in payloads:
   response=admin.post(upload,data={'file':(io.BytesIO(content),name)},headers=headers)
   self.assertEqual(response.status_code,201)
   self.assertEqual(response.json['name'],name)
   files.append(response.json)
  p=a.project('with-files',a.t('Проект','Project'),a.t('Раздел','Category'),a.t('Описание','Summary'),'',published=False)
  p['attachments']=files
  save=lambda:admin.post('/api/admin/projects',json=p,headers=headers)
  saved=save()
  self.assertEqual(saved.status_code,200)
  p['id']=saved.json['id']
  paths=['/downloads/with-files/'+item['id'] for item in files]
  self.assertIn(files[0]['name'],admin.get(f'/ru/preview/{p["id"]}').text)
  self.assertEqual(visitor.get(paths[0]).status_code,404)
  p['published']=True
  self.assertEqual(save().status_code,200)
  self.assertIn('/ru/project/with-files',visitor.get('/ru/').text)
  for lang in ('ru','en'):
   page=visitor.get(f'/{lang}/project/with-files').text
   for path in paths:self.assertIn(path,page)
  for path,(_,content) in zip(paths,payloads):
   with visitor.get(path) as response:
    self.assertEqual(response.status_code,200)
    self.assertEqual(response.data,content)
    self.assertEqual(response.mimetype,'application/octet-stream')
    self.assertTrue(response.headers['Content-Disposition'].startswith('attachment;'))
    self.assertEqual(response.headers['Cache-Control'],'no-store')
  overview='/api/admin/overview'
  self.assertEqual(visitor.get(overview).status_code,401)
  before=admin.get(overview+'?days=30').json
  for method,client,options in (
   ('HEAD',visitor,{}),('GET',visitor,{'headers':{'Range':'bytes=0-1'}}),('GET',admin,{})):
   with client.open(paths[0],method=method,**options) as response:
    self.assertIn(response.status_code,(200,206))
  self.assertEqual(admin.get(overview+'?days=30').json,before)
  self.assertEqual(before['totals']['publication'],2)
  self.assertEqual({file['name'] for file in before['files']}, {name for name,_ in payloads})
  self.assertEqual(admin.get(overview+'?days=90').status_code,400)
  page=admin.get('/admin').text
  for section in ('overview','posts','blocks','settings'):
   self.assertIn(f'data-section="{section}"',page)
  self.assertEqual(visitor.get(paths[0].replace('with-files','tophit')).status_code,404)
  p['attachments']=files[1:]
  self.assertEqual(save().status_code,200)
  self.assertEqual(visitor.get(paths[0]).status_code,404)
  p['published']=False
  self.assertEqual(save().status_code,200)
  self.assertEqual(visitor.get(paths[1]).status_code,404)
if __name__=='__main__':unittest.main(verbosity=2)
