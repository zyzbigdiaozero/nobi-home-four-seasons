from pathlib import Path
import base64, argparse, mimetypes, re
d=Path(__file__).parent
def read(n):return (d/n).read_text(encoding='utf8')
def data(n):return base64.b64encode((d/n).read_bytes()).decode('ascii')
lib=read('three.min.js')
lib='/* '+read('THREE-LICENSE.txt')+' */\n'+lib
app=read('tour.js').replace('/*WEATHER*/',read('weather.js')).replace('/*STORM*/',read('storm.js')).replace('/*MUSIC*/',read('music.js')).replace('/*WINDOWS*/',read('windows.js')).replace('/*CUPBOARD*/',read('cupboard.js')).replace('@@MODEL@@',data('home.gz')).replace('@@SKY@@',data('sky.jpg'))
parser=argparse.ArgumentParser()
parser.add_argument('--music',type=Path,help='Local song to embed in the offline page')
args=parser.parse_args()
target=d.parent/'index.html'
song=''
if args.music:
 mime=mimetypes.guess_type(args.music.name)[0] or 'audio/mpeg'
 if not re.fullmatch('audio/[a-z0-9.+-]+',mime): raise ValueError('Use an audio file')
 song='data:'+mime+';base64,'+base64.b64encode(args.music.read_bytes()).decode('ascii')
elif target.exists():
 existing=re.search(r'id="bgmData">(data:audio/[^<]+)<',target.read_text(encoding='utf8'))
 if existing: song=existing.group(1)
page=read('shell.html').replace('@@SONG@@',song).replace('/*THREE*/',lib).replace('/*APP*/',app)
(d.parent/'index.html').write_text(page,encoding='utf8')
print('Offline build',len(page))