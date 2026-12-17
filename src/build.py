from pathlib import Path
import base64
d=Path(__file__).parent
def read(n):return (d/n).read_text(encoding='utf8')
def data(n):return base64.b64encode((d/n).read_bytes()).decode('ascii')
lib=read('three.min.js')
lib='/* '+read('THREE-LICENSE.txt')+' */\n'+lib
app=read('tour.js').replace('@@MODEL@@',data('home.gz')).replace('@@SKY@@',data('sky.jpg'))
page=read('shell.html').replace('/*THREE*/',lib).replace('/*APP*/',app)
(d.parent/'index.html').write_text(page,encoding='utf8')
print('Offline build',len(page))