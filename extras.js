(()=>{
const css=document.createElement('style');
css.textContent=`.pg{position:relative}.ov{position:absolute;inset:0;pointer-events:none}.ov i{position:absolute;mix-blend-mode:multiply}
body.pen .pg{touch-action:none}button.on{outline:3px solid #f4b400}
body.sepia{--bg:#efe3c8;--card:#f8efd9;--ink:#46331c;--accent:#80572b}body.sepia #pages canvas{filter:sepia(.45)}
body.green{--bg:#dcebd9;--card:#eef7ec;--ink:#1d3b1d;--accent:#356b35}body.green #pages canvas{filter:sepia(.3) hue-rotate(50deg)}
select,input{font:inherit;padding:8px;border-radius:8px}`;
document.head.append(css);
const head=document.querySelector('#reader header'),cache=new Map();
const add=(tag,text,fn)=>{const e=document.createElement(tag);e.textContent=text;e.onclick=fn;head.append(e);return e};
$('night').remove();
const themes={light:'',night:'night',sepia:'sepia',green:'green'};
const theme=add('select','');Object.keys(themes).forEach(t=>theme.add(new Option(t+' theme',t)));
const setTheme=t=>{document.body.classList.remove('night','sepia','green');if(themes[t])document.body.classList.add(t);localStorage.theme=theme.value=t};
theme.onchange=()=>setTheme(theme.value);setTheme(localStorage.theme||'light');
let query='';
function words(n){
  const key=book.id+':'+n;
  if(book.words)return Promise.resolve(book.words[n-1]||[]);
  if(!cache.has(key))cache.set(key,(async()=>{
    const p=await doc.getPage(n),vp=p.getViewport({scale:1}),out=[];
    for(const it of (await p.getTextContent()).items){
      const t=pdfjsLib.Util.transform(vp.transform,it.transform),h=Math.hypot(t[2],t[3]),len=it.str.length;
      for(const m of it.str.matchAll(/\S+/g))out.push({s:m[0],x:(t[4]+it.width*m.index/len)/vp.width,y:(t[5]-h*.85)/vp.height,w:it.width*m[0].length/len/vp.width,h:h*1.1/vp.height});
    }
    return out;
  })());
  return cache.get(key);
}
async function paint(d,temp){
  const n=+d.dataset.n,w=await words(n);
  if(!d.firstChild)return;
  let ov=d.querySelector('.ov');if(!ov){ov=document.createElement('div');ov.className='ov';d.append(ov)}
  ov.textContent='';
  const box=(k,c)=>{const r=w[k],i=document.createElement('i');Object.assign(i.style,{left:r.x*100+'%',top:r.y*100+'%',width:r.w*100+'%',height:r.h*100+'%',background:c});ov.append(i)};
  const list=[...((book.hl||{})[n]||[])];if(temp)list.push(temp);
  for(const h of list)for(let k=h.a;k<=h.b;k++)box(k,h.c);
  if(query)w.forEach((r,k)=>{if(query.split(/\s+/).some(q=>r.s.toLowerCase().includes(q)))box(k,'#ff9d5c')});
}
const oldDraw=draw;
draw=async d=>{await oldDraw(d);if(d.firstChild)paint(d)};
const repaint=()=>{for(const d of $('pages').children)if(d.firstChild)paint(d)};

const pen=add('button','Highlight',()=>{pen.classList.toggle('on');document.body.classList.toggle('pen')});
const color=add('select','');[['Yellow','#ffe866'],['Green','#a5f08c'],['Pink','#ffb0d0'],['Blue','#a8d8ff']].forEach(c=>color.add(new Option(...c)));
let drag;
async function hit(e,d){
  const r=d.getBoundingClientRect(),x=(e.clientX-r.left)/r.width,y=(e.clientY-r.top)/r.height;
  return (await words(+d.dataset.n)).findIndex(w=>x>=w.x-.01&&x<=w.x+w.w+.01&&y>=w.y&&y<=w.y+w.h);
}
const pages=$('pages');
pages.onpointerdown=async e=>{
  const d=e.target.closest('.pg');if(!d||!document.body.classList.contains('pen'))return;
  const now=drag={d,up:false};const k=await hit(e,d);
  if(k<0){drag=null;return}
  now.from=now.to=k;if(now.up)finish(now);else paint(d,range(now));
};
const range=g=>({a:Math.min(g.from,g.to),b:Math.max(g.from,g.to),c:color.value});
pages.onpointermove=async e=>{const g=drag;if(!g||g.from===undefined)return;const k=await hit(e,g.d);if(k>=0&&drag===g){g.to=k;paint(g.d,range(g))}};
function finish(g){
  const n=g.d.dataset.n,h=range(g);book.hl=book.hl||{};const list=book.hl[n]=book.hl[n]||[];
  const old=list.findIndex(o=>h.a===h.b&&h.a>=o.a&&h.a<=o.b);
  old>=0?list.splice(old,1):list.push(h);
  save();paint(g.d);drag=null;
}
pages.onpointerup=pages.onpointercancel=()=>{if(!drag)return;drag.up=true;if(drag.from!==undefined)finish(drag)};

const find=add('input','');find.type='search';find.placeholder='Search, then press Enter';
find.onkeydown=async e=>{
  if(e.key!=='Enter')return;
  query=find.value.trim().toLowerCase();repaint();if(!query)return;
  for(let i=0;i<doc.numPages;i++){
    const n=(page+i)%doc.numPages+1;
    if((await words(n)).map(w=>w.s).join(' ').toLowerCase().includes(query)){go(n);find.blur();return}
  }
  alert('Not found. Scanned pages have no searchable text.');
};

async function share(bytes,name){
  const file=new File([bytes],name,{type:name.endsWith('pdf')?'application/pdf':'image/png'});
  if(window.Capacitor?.isNativePlatform()){
    const data=await new Promise(ok=>{const r=new FileReader();r.onload=()=>ok(r.result.split(',')[1]);r.readAsDataURL(file)});
    const {uri}=await Capacitor.nativePromise('Filesystem','writeFile',{path:name,data,directory:'CACHE'});
    await Capacitor.nativePromise('Share','share',{files:[uri]}).catch(()=>{});
  }else{const a=document.createElement('a');a.href=URL.createObjectURL(file);a.download=name;a.click()}
}
const base=()=>book.name.replace(/\.pdf$/i,'').replace(/[^\w-]+/g,'_')||'document';
add('button','Extract pages',async()=>{
  const text=prompt('Pages for the new PDF, for example 1,3,5-8',page);if(!text)return;
  const ids=[];
  for(const part of text.split(',')){
    const m=part.trim().match(/^(\d+)(?:\s*-\s*(\d+))?$/),a=m&&+m[1],b=m&&+(m[2]||m[1]);
    if(!m||a<1||b<a||b>doc.numPages)return alert('Check this part: '+part);
    for(let n=a;n<=b;n++)ids.push(n-1);
  }
  try{
    const src=await PDFLib.PDFDocument.load(await book.file.arrayBuffer()),out=await PDFLib.PDFDocument.create();
    (await out.copyPages(src,ids)).forEach(p=>out.addPage(p));
    await share(await out.save(),base()+'_pages.pdf');
  }catch(e){alert('Could not extract. The PDF may be protected.')}
});
async function render(n){
  const p=await doc.getPage(n),v=p.getViewport({scale:2}),c=document.createElement('canvas');
  c.width=v.width;c.height=v.height;await p.render({canvasContext:c.getContext('2d'),viewport:v}).promise;return c;
}
const png=c=>new Promise(ok=>c.toBlob(ok,'image/png'));
add('button','Share page image',async()=>{const n=page;await share(await png(await render(n)),base()+'_page'+n+'.png')});
function lines(w){
  const out=[];
  w.forEach((r,k)=>{const l=out[out.length-1];
    if(l&&Math.abs(r.y-l.y)<r.h/2){const x=Math.min(l.x,r.x);l.w=Math.max(l.x+l.w,r.x+r.w)-x;l.x=x;l.to=k}else out.push({...r,from:k,to:k})});
  return out;
}
async function heading(n,at){
  const hs=(await words(n)).map(w=>w.h).sort((a,b)=>a-b),body=hs[hs.length>>1];
  for(let p=n;p>0&&p>n-20;p--){
    const found=lines(await words(p)).filter(l=>l.h>body*1.15&&(p<n||l.from<=at)).pop();
    if(found)return {page:p,line:found};
  }
}
add('button','Highlights PDF',async()=>{
  const nums=Object.keys(book.hl||{}).filter(n=>book.hl[n].length).map(Number).sort((a,b)=>a-b);
  if(!nums.length)return alert('Highlight some text first.');
  const out=await PDFLib.PDFDocument.create(),font=await out.embedFont(PDFLib.StandardFonts.Helvetica),pics=new Map();
  let sheet,y=0,last='';
  const room=h=>{if(y-h<40){sheet=out.addPage([595,842]);y=802}y-=h};
  const crop=async(n,l,max)=>{
    if(!pics.has(n))pics.set(n,await render(n));
    const c=pics.get(n),cut=document.createElement('canvas');
    cut.width=Math.max(1,l.w*c.width);cut.height=Math.max(1,l.h*c.height);
    cut.getContext('2d').drawImage(c,l.x*c.width,l.y*c.height,cut.width,cut.height,0,0,cut.width,cut.height);
    const img=await out.embedPng(await (await png(cut)).arrayBuffer()),s=Math.min(max,515/cut.width);
    room(cut.height*s+4);sheet.drawImage(img,{x:40,y,width:cut.width*s,height:cut.height*s});
  };
  for(const n of nums)for(const h of [...book.hl[n]].sort((a,b)=>a.a-b.a)){
    const head=await heading(n,h.a),key=head?head.page+':'+head.line.from:'';
    if(head&&key!==last){y-=14;await crop(head.page,head.line,.65);last=key}
    room(16);sheet.drawText('Page '+n,{x:40,y:y+3,size:9,font,color:PDFLib.rgb(.55,.55,.55)});
    const part=(await words(n)).slice(h.a,h.b+1);
    for(const l of lines(part))await crop(n,l,.5);
    y-=10;
  }
  await share(await out.save(),base()+'_notes.pdf');
});
addEventListener('popstate',()=>{query='';find.value=''});
})();
