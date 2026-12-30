from playwright.sync_api import sync_playwright
import os
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.getenv("CHROMIUM"))
 t=b.new_page(viewport={'width':390,'height':844})
 t.set_default_timeout(3000)
 t.on('pageerror',lambda e:print(e))
 book=dict(id='aa',title='Dom Casmurro',authors=['Machado de Assis'])
 calls=[]
 def stub(r):
  req=r.request
  url=req.url.split('/api/v1/')[-1]
  calls.append((req.method,url))
  if url=='auth/register':d={'emailSent':True}
  elif url=='auth/login':d={'token':'test','user':{'id':'test','username':'lume_test'}}
  elif url.startswith('feed/'):d=[dict(id='bb',source='log',book=book,user={'username':'leitor'},createdAt='2026-01-01',likesCount=0)]
  elif url.startswith('books/search'):d=[book]
  elif url.startswith('users/'):d=[{'bookId':'aa'}]
  elif url=='books/aa':d={'book':book}
  elif url.endswith('comments') and req.method=='GET':d=[]
  else:d=None
  r.fulfill(json={'success':True,'data':d})
 t.route('**/api/v1/**',stub)
 t.goto('http://127.0.0.1:18436')
 def hit(x):t.get_by_text(x,exact=True).first.click()
 def fill(n,v):t.get_by_placeholder(n,exact=True).fill(v)
 hit('Criar conta')
 fill('Nome de usuário','lume_test');fill('E-mail','demo@example.invalid');fill('Senha','mock-test')
 hit('Cadastrar');hit('Reenviar link')
 fill('Link de confirmação','https://example.invalid/?verifyToken=example')
 hit('Confirmar e-mail');fill('Senha','mock-test');hit('Entrar')
 hit('Curtir · 0');hit('Descurtir · 1');hit('Comentários · 0')
 fill('Escreva um comentário','Teste');hit('Enviar comentário')
 t.get_by_text('Teste',exact=True).first.wait_for()
 hit('Busca');fill('Buscar por título','Dom Casmurro');hit('Buscar');hit('＋ Salvar na estante');hit('Lendo')
 t.get_by_text('Salvo em Lendo').wait_for()
 hit('Biblioteca');hit('Alterar status');hit('Lido')
 t.get_by_text('Alterar status').first.wait_for()
 hit('Alterar status');t.on('dialog',lambda d:d.accept());hit('Remover da estante')
 hit('Perfil');hit('Sair da conta')
 t.get_by_text('Entre para continuar lendo',exact=True).wait_for()
 t.wait_for_load_state('networkidle')
 print(calls)
 for pair in [('POST','auth/register'),('POST','auth/email/verify'),('POST','auth/email/verify-request'),('POST','logs/bb/comments'),('DELETE','logs/bb/like'),('DELETE','shelf/aa'),('PUT','shelf/')]:assert pair in calls
