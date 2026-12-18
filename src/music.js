// Offline music is stored as data, never requested from a network.
const embeddedSong=$('bgmData').textContent.trim();
let musicWanted=!!embeddedSong,backgroundTrack=null,needsGesture=false,songUrl='',songFile=null;
let blankCopy='';
function musicState(){
 const playing=backgroundTrack&&musicWanted;
 const b=$('music');
 b.setAttribute('aria-pressed',String(!!playing));
 b.title=backgroundTrack?(playing?'暂停 BGM':'播放 BGM'):'选择完整主题曲 · 制作离线版';
 b.setAttribute('aria-label',b.title);updateAudioHint()
}
function installTrack(src){
 if(backgroundTrack)backgroundTrack.pause();
 const a=new Audio();a.loop=true;a.volume=.32;a.preload='auto';a.src=src;
 backgroundTrack=a;a.onplay=a.onpause=musicState;
 a.onerror=()=>{if(a===backgroundTrack){musicWanted=false;needsGesture=false;toast('无法读取音频，请选择浏览器支持的歌曲');musicState()}};
 musicState()
}
async function startMusic(){
 const track=backgroundTrack;
 if(!track)return;
 musicWanted=true;needsGesture=false;musicState();
 try{await track.play()}
 catch(e){
  if(track!==backgroundTrack||e.name==='AbortError')return;
  if(!musicWanted)return;
  if(e.name==='NotAllowedError')needsGesture=true;
  else{musicWanted=false;toast('请检查音乐文件格式')}
 }
 musicState()
}
function switchMusic(){
 if(!backgroundTrack){$('jukebox').hidden=!$('jukebox').hidden;return}
 if(!musicWanted)startMusic();else{musicWanted=false;needsGesture=false;backgroundTrack.pause();musicState()}
}
function bindMusic(){
 if(!embeddedSong){
  // Capture the uninitialised document for creating a portable copy, including
  // the scripts and model but no camera state, selected filename or player UI.
  blankCopy='<!doctype html>'+document.documentElement.outerHTML;
 }
 $('music').onclick=switchMusic;
 $('music').oncontextmenu=e=>{e.preventDefault();$('jukebox').hidden=!$('jukebox').hidden};
 $('foldMusic').onclick=()=>{$('jukebox').hidden=true;canvas.focus({preventScroll:true})};
 $('pickSong').onclick=()=>$('trackfile').click();
 $('trackfile').onchange=e=>{
  const f=e.target.files[0];if(!f)return;
  songFile=f;if(songUrl)URL.revokeObjectURL(songUrl);
  songUrl=URL.createObjectURL(f);installTrack(songUrl);startMusic();
  $('songStatus').textContent=f.name;$('embedSong').hidden=false
 };
 $('embedSong').onclick=()=>{
  if(!songFile)return;
  const reader=new FileReader();
  reader.onload=()=>{
   const src=String(reader.result);
   const tag='<script type="text/plain" id="bgmData">';
   const i=blankCopy.indexOf(tag);
   if(i<0){toast('无法创建副本');return}
   const j=i+tag.length;
   const blob=new Blob([blankCopy.slice(0,j),src,blankCopy.slice(j)],{type:'text/html;charset=utf-8'});
   const link=document.createElement('a');
   link.href=URL.createObjectURL(blob);link.download='野比家漫游_含音乐.html';link.click();
   setTimeout(()=>URL.revokeObjectURL(link.href),45000);
   $('jukebox').hidden=true;toast('已生成含音乐的离线网页')
  };
  reader.onerror=()=>toast('音频读取失败，请重新选择');
  reader.readAsDataURL(songFile)
 };
 if(embeddedSong){
  installTrack(embeddedSong);startMusic();
  $('music').oncontextmenu=null
 }else musicState();
 const unlock=e=>{
  if(!musicWanted||!needsGesture||e.target.closest?.('#music,#jukebox'))return;
  startMusic()
 };
 for(const type of ['pointerdown','touchend','keydown','click'])document.addEventListener(type,unlock,true)
}
