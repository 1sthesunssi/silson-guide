import json,sys,os
d=os.path.dirname(os.path.abspath(__file__))+'/src/'
viewer_url=sys.argv[1] if len(sys.argv)>1 else 'VIEWER_URL'
css=open(d+'cards.css').read(); logo=open(d+'logo.txt').read().strip(); js=open(d+'render.js').read()
os.makedirs(d+'../dist',exist_ok=True)
v=open(d+'viewer.tpl.html').read().replace('/*CARDS_CSS*/',css).replace('/*LOGO*/',logo).replace('/*RENDER_JS*/',js)
a=open(d+'app.tpl.html').read().replace('/*CARDS_CSS_JSON*/',json.dumps(css).replace('<','\\u003c')).replace('/*LOGO*/',logo).replace('/*RENDER_JS*/',js).replace('/*VIEWER_URL*/',viewer_url)
open(d+'../dist/viewer.html','w').write(v); open(d+'../dist/app.html','w').write(a.replace('/*SHARED*/','false'))
open(d+'../dist/app-shared.html','w').write(a.replace('/*SHARED*/','true').replace('<head>','<head>\n<meta name="robots" content="noindex">\n<link rel="manifest" href="manifest.webmanifest">\n<meta name="theme-color" content="#16875a">\n<link rel="icon" href="icon-192.png">\n<script>if("serviceWorker"in navigator)addEventListener("load",function(){navigator.serviceWorker.register("sw.js").catch(function(){})})</script>',1))
print(len(v),len(a))
