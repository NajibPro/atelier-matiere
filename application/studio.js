const $=id=>document.getElementById(id), edit=$('edit'), compare=$('compare');
const context=edit.getContext('2d',{willReadFrequently:true}), cc=compare.getContext('2d');
let original, mask, reference, result, mode='auto', history=[], demo=true, drawing=false, stamp=0;
const loadImage=url=>new Promise((resolve,reject)=>{const im=new Image();if(url.startsWith("https:"))im.crossOrigin="anonymous";im.onload=()=>resolve(im);im.onerror=()=>reject(Error('Image illisible. Essayez un JPEG ou un PNG.'));im.src=url;});
function message(s){$('status').textContent=s;}
function invalidate(){stamp++;result=null;$('download').removeAttribute('href');show();}
function show(){
 if(!original)return;
 const overlay=new ImageData(new Uint8ClampedArray(original.data),edit.width,edit.height);
 for(let i=0;i<mask.length;i++)if(mask[i]){overlay.data[4*i]=.5*overlay.data[4*i]+110;overlay.data[4*i+1]*=.72;overlay.data[4*i+2]*=.84;}
 context.putImageData(overlay,0,0);cc.putImageData(original,0,0);
 if(result){const x=Math.round(edit.width*Number($('split').value)/100);if(x<edit.width)cc.putImageData(result,0,0,x,0,edit.width-x,edit.height);cc.fillStyle='#fff';cc.fillRect(x,0,2,edit.height);}
 $('selection').textContent=mask.reduce((a,b)=>a+b,0)+' pixels sélectionnés';
 $('save').disabled=!result;
}
async function openScene(url,isDemo){
 const version=++stamp,im=await loadImage(url);if(version!==stamp)return;
 const f=Math.min(1,800/im.width,650/im.height);
 edit.width=compare.width=Math.max(1,Math.round(im.width*f));edit.height=compare.height=Math.max(1,Math.round(im.height*f));
 context.drawImage(im,0,0,edit.width,edit.height);original=context.getImageData(0,0,edit.width,edit.height);
 demo=isDemo;reference=null;mask=new Uint8Array(edit.width*edit.height);history=[];result=null;$('download').removeAttribute('href');
 if(isDemo){const ref=await loadImage(maskURL);if(version!==stamp)return;context.drawImage(ref,0,0);const data=context.getImageData(0,0,edit.width,edit.height).data;reference=mask.map((_,i)=>Number(data[4*i]>127));}
 show();message('Touchez une surface puis ajustez la sélection.');
}
function snapshot(){history.push(mask.slice());if(history.length>8)history.shift();}
function touch(e){
 const r=edit.getBoundingClientRect(),w=edit.width,h=edit.height;
 const x=Math.max(0,Math.min(w-1,Math.floor((e.clientX-r.left)*w/r.width))),y=Math.max(0,Math.min(h-1,Math.floor((e.clientY-r.top)*h/r.height)));
 if(mode==='sam'){segmentSAM(x,y);return;}
 if(mode==='auto'){const part=selectRegion(original.data,w,h,y*w+x,Number($('tol').value));for(let i=0;i<mask.length;i++)mask[i]|=part[i];}
 else {const rad=Number($('radius').value);for(let j=Math.max(0,y-rad);j<=Math.min(h-1,y+rad);j++)for(let i=Math.max(0,x-rad);i<=Math.min(w-1,x+rad);i++)if((i-x)**2+(j-y)**2<=rad**2)mask[j*w+i]=Number(mode==='add');}
 invalidate();
}
edit.onpointerdown=e=>{if(!original)return;edit.setPointerCapture(e.pointerId);snapshot();drawing=true;try{touch(e);}catch(err){drawing=false;message(err.message);}};
edit.onpointermove=e=>{if(drawing&&['add','remove'].includes(mode))touch(e);};edit.onpointerup=edit.onpointercancel=()=>drawing=false;
function setMode(m){mode=m;document.querySelectorAll('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===m)));}
document.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>setMode(b.dataset.mode));setMode('auto');
$('clear').onclick=()=>{snapshot();mask.fill(0);invalidate();};$('undo').onclick=()=>{if(history.length){mask=history.pop();invalidate();}};
$('score').onclick=()=>{try{$('selection').textContent=reference?'IoU par rapport au canapé annoté : '+overlap(mask,reference).toFixed(3):'La photo importée ne possède pas de masque de référence.';}catch(e){message(e.message);}};
function synthesize(){
 const rgb=$('color').value.match(/\w\w/g).map(v=>parseInt(v,16)),m=textures[$('texture').value];
 let seed=(Number($('seed').value)||1)>>>0;
 function random(){seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296;}
 const w=edit.width,h=edit.height,field=new Float32Array(w*h),dst=new Uint8ClampedArray(original.data);
 for(let i=0;i<field.length;i++){let v=(random()+random()+random()+random()-2)*Math.sqrt(3)*m.noise;
  for(let j=0;j<m.weights.length;j++){const [dy,dx]=m.offsets[j];if(i%w>=dx&&Math.floor(i/w)>=dy)v+=m.weights[j]*field[i-dy*w-dx];}field[i]=Math.max(-45,Math.min(45,v));
  if(mask[i]){const k=4*i,lum=(.2126*dst[k]+.7152*dst[k+1]+.0722*dst[k+2])/128;for(let c=0;c<3;c++)dst[k+c]=rgb[c]*(.35+.65*lum)+field[i];}
 }return dst;}
function finish(raw){
 result=new ImageData(composite(original.data,raw,mask),edit.width,edit.height);
 const c=document.createElement('canvas');c.width=edit.width;c.height=edit.height;c.getContext('2d').putImageData(result,0,0);$('download').href=c.toDataURL('image/png');show();
}
$('apply').onclick=()=>{try{if(!mask.some(Boolean))throw Error('Sélectionnez une surface.');finish(synthesize());message('Variante locale prête. Déplacez le curseur.');}catch(e){message(e.message);}};
$('split').oninput=show;
const presets={lecture:{color:'#7b4b32',texture:'Velours',seed:12,label:'Salle de lecture'}};
function applyPreset(p){$('color').value=p.color;$('texture').value=p.texture;$('seed').value=p.seed;
 if(original&&mask.some(Boolean)){try{finish(synthesize());message('Préréglage « '+p.label+' » appliqué.');}catch(e){message(e.message);}}
 else message('Préréglage « '+p.label+' » chargé. Sélectionnez une surface puis touchez à nouveau le bouton.');}
$('preset-lecture').onclick=()=>applyPreset(presets.lecture);
$('demo').onclick=()=>openScene(sceneURL,true);
$('photo').onchange=async e=>{const file=e.target.files[0];if(!file)return;const u=URL.createObjectURL(file);try{await openScene(u,false);}catch(e){message(e.message);}finally{URL.revokeObjectURL(u);}};
function gallery(){const box=$('gallery');box.replaceChildren();let entries=[];try{entries=JSON.parse(localStorage.getItem('atelier-variantes')||'[]');}catch{}for(const item of entries){const a=document.createElement('a');a.href=item;a.download='variante.jpg';const im=new Image();im.src=item;im.alt='Télécharger cette variante';a.append(im);box.append(a);}}
$('save').onclick=()=>{try{const c=document.createElement('canvas');c.width=edit.width;c.height=edit.height;c.getContext('2d').putImageData(result,0,0);const a=JSON.parse(localStorage.getItem('atelier-variantes')||'[]');localStorage.setItem('atelier-variantes',JSON.stringify([c.toDataURL('image/jpeg',.77),...a].slice(0,5)));gallery();message('Variante enregistrée sur cet appareil.');}catch{message('Stockage local indisponible. Utilisez Télécharger le résultat.');}};
$('diffuse').onclick=async()=>{const version=stamp;try{if(!mask.some(Boolean))throw Error('Sélectionnez une surface.');const url=$('server').value.trim();if(!/^https:\/\//.test(url))throw Error('Adresse HTTPS du notebook requise.');
 $('diffuse').disabled=true;message('Génération sur le serveur…');const {Client}=await import('https://cdn.jsdelivr.net/npm/@gradio/client@1.15.0/+esm');
 async function blob(im){const c=document.createElement('canvas');c.width=im.width;c.height=im.height;c.getContext('2d').putImageData(im,0,0);return new Promise(r=>c.toBlob(r));}
 const alpha=new ImageData(edit.width,edit.height);for(let i=0;i<mask.length;i++){alpha.data.fill(mask[i]*255,4*i,4*i+3);alpha.data[4*i+3]=255;}
 const client=await Client.connect(url);const out=await client.predict('/retoucher',[await blob(original),await blob(alpha),$('prompt').value,Number($('seed').value)]);
 const im=await loadImage(out.data[0].url);if(stamp!==version)throw Error('Sélection modifiée. Relancez la génération.');const c=document.createElement('canvas');c.width=edit.width;c.height=edit.height;const ctx=c.getContext('2d');ctx.drawImage(im,0,0,c.width,c.height);finish(ctx.getImageData(0,0,c.width,c.height).data);message('Variante par diffusion prête.');}catch(e){message('Diffusion : '+e.message);}finally{$('diffuse').disabled=false;}};
$('tests').onclick=()=>{const a=new Uint8ClampedArray([10,10,10,255,12,10,10,255,90,90,90,255,10,10,10,255]);const tests=[['Connexité',()=>selectRegion(a,4,1,0,5).join()==='1,1,0,0'],['Composition',()=>composite(a,new Uint8ClampedArray(16).fill(99),[0,1,0,0]).join()==='10,10,10,255,99,99,99,255,90,90,90,255,10,10,10,255'],['IoU',()=>Math.abs(overlap([1,1,0],[0,1,1])-1/3)<1e-9],['Masques vides',()=>overlap([0],[0])===1]];$('report').textContent=tests.map(([n,f])=>{try{return (f()?'OK':'À revoir')+' · '+n;}catch(e){return n+' · '+e.message;}}).join('\n');};
openScene(sceneURL,true).catch(e=>message(e.message));gallery();
if('serviceWorker' in navigator&&/^https?:$/.test(location.protocol))navigator.serviceWorker.register('./sw.js').catch(()=>{});

async function segmentSAM(x,y){
 const version=++stamp;
 try{
  const url=$('server').value.trim();
  if(!url.startsWith('https://'))throw Error('Renseignez d’abord l’adresse Gradio dans Édition libre par diffusion.');
  message('SAM calcule le masque…');
  const {Client}=await import('https://cdn.jsdelivr.net/npm/@gradio/client@1.15.0/+esm');
  const c=document.createElement('canvas');c.width=edit.width;c.height=edit.height;
  const ctx=c.getContext('2d');ctx.putImageData(original,0,0);
  const blob=await new Promise(r=>c.toBlob(r));
  const client=await Client.connect(url);
  const out=await client.predict('/segmenter',[blob,x,y]);
  const im=await loadImage(out.data[0].url);if(version!==stamp)return;
  ctx.drawImage(im,0,0,c.width,c.height);
  const pix=ctx.getImageData(0,0,c.width,c.height).data;
  for(let i=0;i<mask.length;i++)mask[i]|=Number(pix[4*i]>127);
  invalidate();message('Masque SAM reçu. Corrigez ses contours avant la génération.');
 }catch(e){message('SAM : '+e.message);}
}
