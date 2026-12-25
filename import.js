const jpg=async c=>new Uint8Array(await (await new Promise(ok=>c.toBlob(ok,'image/jpeg',.9))).arrayBuffer());
function canvas(w,h){const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,w,h);return [c,x]}
async function addPage(pdf,c){const p=pdf.addPage([595,595*c.height/c.width]);p.drawImage(await pdf.embedJpg(await jpg(c)),{x:0,y:0,width:p.getWidth(),height:p.getHeight()})}
async function fromImage(f,pdf){
  const img=await createImageBitmap(f),s=Math.min(1,2000/Math.max(img.width,img.height));
  const [c,x]=canvas(img.width*s,img.height*s);x.drawImage(img,0,0,c.width,c.height);await addPage(pdf,c);
}
async function fromDocx(f,pdf){
  const {value}=await mammoth.convertToHtml({arrayBuffer:await f.arrayBuffer()});
  const blocks=new DOMParser().parseFromString(value,'text/html').querySelectorAll('h1,h2,h3,h4,h5,h6,p,li,tr');
  const W=1190,H=1684,M=100,pages=[];let c,x,y=H,list;
  const flush=async()=>{if(c)await addPage(pdf,c)};
  for(const el of blocks){
    if(el.matches('p')&&el.closest('li,tr'))continue;
    const head=el.tagName[0]==='H',size=head?44-4*Math.min(+el.tagName[1],3):26;
    const text=(el.tagName==='LI'?'• ':'')+(el.tagName==='TR'?[...el.cells].map(t=>t.textContent).join('  |  '):el.textContent).trim();
    let cx=M,started=false;
    for(const word of text.match(/\S+/g)||[]){
      if(x)x.font=(head?'bold ':'')+size+'px sans-serif';
      let width=x?x.measureText(word).width:0;
      if(!started||cx+width>W-M){
        y+=size*1.5;cx=M;started=true;
        if(y>H-M){await flush();[c,x]=canvas(W,H);list=[];pages.push(list);y=M+size}
        x.font=(head?'bold ':'')+size+'px sans-serif';width=x.measureText(word).width;
      }
      x.fillStyle='#111';x.fillText(word,cx,y);
      list.push({s:word,x:cx/W,y:(y-size*.85)/H,w:width/W,h:size*1.1/H});
      cx+=width+x.measureText(' ').width;
    }
    y+=size*.6;
  }
  await flush();
  if(!pages.length)throw new Error('empty');
  return pages;
}
async function addFile(f){
  const id=f.name+f.size;
  const old=await new Promise(ok=>{const r=store('readonly').get(id);r.onsuccess=()=>ok(r.result)});
  if(old)return read(old);
  const b={id,name:f.name,file:f,page:1,marks:[],used:Date.now()};
  try{
    if(!/\.pdf$/i.test(f.name)&&f.type!=='application/pdf'){
      const pdf=await PDFLib.PDFDocument.create();
      if(/\.docx$/i.test(f.name))b.words=await fromDocx(f,pdf);
      else await fromImage(f,pdf);
      b.file=new Blob([await pdf.save()],{type:'application/pdf'});
    }
  }catch(e){return alert('Could not open this file. PDF, DOCX and images work.')}
  await read(b);
}
document.getElementById('file').onchange=e=>{const f=e.target.files[0];if(f)addFile(f);e.target.value=''};
let busy=false;
async function checkIncoming(){
  if(!window.Capacitor?.isNativePlatform()||busy)return;
  if(!db)return setTimeout(checkIncoming,200);
  busy=true;
  try{
    const call=(m,o)=>Capacitor.nativePromise('Filesystem',m,{directory:'CACHE',...o});
    for(const item of (await call('readdir',{path:'incoming'})).files){
      if(item.name.endsWith('.part'))continue;
      const path='incoming/'+item.name,{data}=await call('readFile',{path});
      const blob=await (await fetch('data:application/octet-stream;base64,'+data)).blob();
      await call('deleteFile',{path});
      await addFile(new File([blob],item.name));
    }
  }catch(e){}
  busy=false;
}
document.addEventListener('visibilitychange',()=>{if(!document.hidden)checkIncoming()});
checkIncoming();
