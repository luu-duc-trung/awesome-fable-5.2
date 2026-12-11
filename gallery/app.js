'use strict';
const $ = id => document.getElementById(id);
const node = (tag, cls, value) => {const el=document.createElement(tag); if(cls)el.className=cls; if(value!=null)el.textContent=value; return el;};
const cats={'游戏':'Game','3D 场景':'Thế giới 3D','网页与工具':'Web & công cụ','视频与动画（附源码）':'Hoạt hình','video-only':'Video demo'};
const themes={arcade:['Arcade · Xanh neon','#15161a','#272a32','#e5fa88'],paper:['Paper · Kem ấm','#f3eee4','#fffbf4','#913c2b'],ocean:['Ocean · Xanh biển','#0d1924','#203748','#79ebe2'],plum:['Plum · Tím hồng','#21182b','#3b2d49','#ffc0e6'],mono:['Mono · Đen trắng','#101010','#353535','#f3f3f3']};
const sorts=['popular','new','old','az','za','creator'];
const get=(key,def)=>{try{return JSON.parse(localStorage.getItem('fable.'+key))??def}catch{return def}};
const set=(key,val)=>{try{localStorage.setItem('fable.'+key,JSON.stringify(val))}catch{}};
const themeStart=get('theme','arcade'), sortStart=get('sort','popular'), savedStart=get('saved',[]);
const state={cat:'',search:'',sort:sorts.includes(sortStart)?sortStart:'popular',layout:get('layout','grid')==='list'?'list':'grid',theme:Object.hasOwn(themes,themeStart)?themeStart:'arcade',live:get('live',false)===true,savedOnly:false,limit:24};
let all=[], entries=new Map(), active=null, sourceFocus=null;
const saved=new Set(Array.isArray(savedStart)?savedStart.filter(Number.isInteger):[]);
const compare=new Intl.Collator(['vi','en'],{numeric:true,sensitivity:'base'}).compare;
const num=new Intl.NumberFormat('vi-VN');
const norm=s=>String(s??'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d');
const url=s=>{try{const u=new URL(s);return ['https:','http:'].includes(u.protocol)?u.href:null;}catch{return null}};
const gif=x=>/^assets\/gifs\/\d+\.gif$/.test(x.preview||'')?'./'+x.preview:null;
const thumb=x=>gif(x)?.replace('assets/gifs/','thumb/').replace(/\.gif$/,'.webp')||'./assets/no-preview.svg';
const action=(label,cls,d,key)=>{const b=node('button',cls,label);b.type='button';if(d)b.dataset[d]=key;return b};
const link=(label,href,cls)=>{const safe=url(href);if(!safe)return null; const a=node('a',cls,label);a.href=safe;a.target='_blank';a.rel='noopener noreferrer';return a};
const img=(src,alt='')=>{const i=node('img');i.src=src;i.alt=alt;i.decoding='async';i.addEventListener('error',()=>{if(!i.src.endsWith('/no-preview.svg'))i.src='./assets/no-preview.svg'},{once:true});return i};
function styles(){
 document.documentElement.dataset.theme=state.theme;
 $('grid').classList.toggle('list',state.layout==='list');
 $('sort').value=state.sort;$('live-only').checked=state.live;
 document.querySelectorAll('[data-layout]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.layout===state.layout));
 $('themes').querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.themePick===state.theme));
}
for (const [id,[name,...colors]] of Object.entries(themes)){
 const t=action(name,'theme','themePick',id), sw=node('span','swatches');sw.setAttribute('aria-hidden','true');
 for(const color of colors){const i=node('i');i.style.background=color;sw.append(i)}
 t.prepend(sw);$('themes').append(t);
}
function categories(){
 $('categories').replaceChildren();
 for(const [id,name] of [['','Tất cả'],...Object.entries(cats)]){
  const b=action(name,'cat','category',id);b.setAttribute('aria-pressed',state.cat===id);
  b.append(node('b','',num.format(id?all.filter(a=>a.section===id).length:all.length)));$('categories').append(b);
 }
}
function favControl(x,cls='fav'){
 const yes=saved.has(x.id), b=action(cls==='fav'?(yes?'♥':'♡'):(yes?'♥ Đã lưu':'♡ Lưu dự án'),cls,'favorite',x.id);
 b.setAttribute('aria-pressed',yes);b.setAttribute('aria-label',yes?'Bỏ lưu '+x.title:'Lưu '+x.title);return b;
}
function makeCard(x){
 const box=node('article','card'), p=action(null,'card-target','view',x.id), cover=node('span','cover');
 const image=img(thumb(x));image.loading='lazy';
 cover.append(image,node('span',x.live?'flag live':'flag',x.live?'● TRẢI NGHIỆM':'▶ VIDEO'));
 const c=node('span','card-text');c.append(node('span','card-cat',cats[x.section]||'Khác'),node('strong','',x.title),node('span','card-desc',x.description||''));
 const m=node('span','card-bottom');m.append(node('span','',x.author?'@'+x.author:'Cộng đồng Fable'),node('span','',(x.likes?'♡ '+num.format(x.likes)+' · ':'')+'↗'));c.append(m);p.append(cover,c);box.append(p,favControl(x));return box
}
function matches(){
 const tokens=norm(state.search).trim().split(/\s+/).filter(Boolean);
 const hit=all.filter(x=>(!state.cat||x.section===state.cat)&&(!state.live||x.live)&&(!state.savedOnly||saved.has(x.id))&&tokens.every(t=>x.search.includes(t)));
 const pop=(a,b)=>(b.likes||0)-(a.likes||0)||b.id-a.id;
 const methods={popular:pop,new:(a,b)=>compare(b.added||'',a.added||'')||b.id-a.id,old:(a,b)=>compare(a.added||'',b.added||'')||a.id-b.id,az:(a,b)=>compare(a.title,b.title)||a.id-b.id,za:(a,b)=>compare(b.title,a.title)||a.id-b.id,creator:(a,b)=>compare(a.author||'~',b.author||'~')||compare(a.title,b.title)};
 return hit.sort(methods[state.sort])
}
function render(){
 const hits=matches(), total=hits.length, n=Math.min(total,state.limit);
 $('grid').replaceChildren(...hits.slice(0,n).map(makeCard));
 $('result').textContent=total?'Hiển thị '+num.format(n)+' / '+num.format(total)+(state.savedOnly?' mục đã lưu':' dự án'):'Không có dự án phù hợp.';
 $('empty').hidden=total>0;
 if(!total){$('empty').replaceChildren(node('p','',state.savedOnly&&!saved.size?'Bấm trái tim trên một dự án để lưu vào đây.':'Thử từ khóa ngắn hơn hoặc bỏ bộ lọc.'),action('Xóa bộ lọc','secondary','reset','1'));}
 $('more').hidden=n>=total;
 $('saved-count').textContent=saved.size?String(saved.size):'';
 $('saved').setAttribute('aria-pressed',state.savedOnly);
 $('categories').querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.category===state.cat));
}
function showDetail(x,focus=true){
 if(!x)return; active=x.id;
 const body=$('detail-body'), media=node('div','detail-media'), info=node('div','detail-info');
 const pic=img(thumb(x),'Ảnh xem trước '+x.title);media.append(pic);
 const moving=gif(x), video=(x.videos||[]).map(v=>url(v.url)).find(Boolean);
 const extra=node('div','detail-links');
 if(moving)extra.append(action('Phát ảnh động','secondary','animate',x.id));
 if(video)extra.append(action('Phát video','secondary','video',x.id));
 const details=node('div','detail-actions');
 const primary=link(x.live?'Mở trải nghiệm ↗':'Xem video gốc ↗',x.live||x.post||video,'primary');if(primary)details.append(primary);
 details.append(favControl(x,'secondary'),action('Sao chép link','secondary','share',x.id));
 const shareStatus=node('span');shareStatus.id='share-status';shareStatus.setAttribute('role','status');extra.append(shareStatus);
 if(x.live&&x.post){const a=link('Bài đăng của tác giả ↗',x.post);if(a)extra.append(a)}
 for(const raw of (x.extra_links||[])){
  if(typeof raw!=='string')continue;const m=raw.match(/https?:\/\/\S+$/);if(!m)continue;const a=link(raw.slice(0,m.index).trim()||'Link bổ sung ↗',m[0]);if(a)extra.append(a);
 }
 const title=node('h2','',x.title);title.id='detail-title';$('detail').setAttribute('aria-labelledby','detail-title');
 const desc=node('p','description',x.description||'Danh mục nguồn chưa có mô tả cho dự án này.');if(x.description)desc.lang='en';
 const by=node('p','byline',[x.author?'@'+x.author:'',x.added?'Thêm '+x.added:'',x.likes?'♡ '+num.format(x.likes):''].filter(Boolean).join(' · '));
 info.append(node('p','eyebrow',(cats[x.section]||'Dự án')+' / '+(x.live?'MỞ TRỰC TIẾP':'VIDEO DEMO')),title,by,desc,details,extra);
 body.replaceChildren(media,info);
 if(!$('detail').open){ if(focus)sourceFocus=document.activeElement; $('detail').showModal(); }
}
function loadHash(){
 const m=location.hash.match(/^#work-(\d+)$/);if(m&&entries.has(Number(m[1]))){if(Number(m[1])!==active||!$('detail').open)showDetail(entries.get(Number(m[1])),false);}
 else if($('detail').open)$('detail').close();
}
function refresh(){state.limit=24;render()}
function openItem(id){const x=entries.get(Number(id));if(!x)return;history.pushState(null,'','#work-'+x.id);showDetail(x);}
styles();
$('preferences').addEventListener('click',()=>$('prefs').showModal());
$('saved').addEventListener('click',()=>{state.savedOnly=!state.savedOnly;if(state.savedOnly){state.cat='';state.search='';$('search').value='';state.live=false;styles()}refresh();$('catalog').scrollIntoView()});
$('search').addEventListener('input',e=>{state.search=e.target.value;refresh()});
$('sort').addEventListener('change',e=>{state.sort=e.target.value;set('sort',state.sort);refresh()});
$('live-only').addEventListener('change',e=>{state.live=e.target.checked;set('live',state.live);refresh()});
$('more').addEventListener('click',()=>{const first=state.limit;state.limit+=24;render();$('grid').children[first]?.querySelector('button')?.focus()});
window.addEventListener('hashchange',loadHash);
for(const id of ['detail','prefs'])$(id).addEventListener('click',e=>{if(e.target===$(id))$(id).close()});
$('detail').addEventListener('close',()=>{active=null;$('detail-body').replaceChildren();if(/^#work-\d+$/.test(location.hash))history.replaceState(null,'',location.pathname+location.search);if(sourceFocus?.isConnected)sourceFocus.focus();sourceFocus=null});
document.addEventListener('keydown',e=>{if(e.key==='/'&&!document.querySelector('dialog[open]')&&!/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)){e.preventDefault();$('search').focus()}});
document.addEventListener('click',async e=>{
 const b=e.target.closest('button');if(!b)return;const d=b.dataset;
 if(d.close)$(d.close).close();
 else if(d.view)openItem(d.view);
 else if(d.category!==undefined){state.cat=d.category;refresh();Array.from($('categories').children).find(c=>c.dataset.category===d.category)?.focus()}
 else if(d.layout){state.layout=d.layout;set('layout',state.layout);styles()}
 else if(d.themePick){state.theme=d.themePick;set('theme',state.theme);styles()}
 else if(d.reset){state.cat='';state.search='';state.savedOnly=false;state.live=false;$('search').value='';set('live',false);styles();refresh();$('search').focus()}
 else if(d.favorite){const x=entries.get(Number(d.favorite));if(!x)return; saved.has(x.id)?saved.delete(x.id):saved.add(x.id);set('saved',Array.from(saved));const modal=$('detail').open;if(modal){const replacement=favControl(x,'secondary');$('detail').querySelector('[data-favorite]').replaceWith(replacement);replacement.focus();}render();if(!modal){const next=$('grid').querySelector('[data-favorite="'+x.id+'"]');(next||$('saved')).focus()}}
 else if(d.animate){const x=entries.get(Number(d.animate));const media=$('detail').querySelector('.detail-media');media.replaceChildren(img(gif(x),'Ảnh động '+x.title));b.textContent='Ảnh động đang phát';b.disabled=true}
 else if(d.video){const x=entries.get(Number(d.video));const src=(x.videos||[]).map(v=>url(v.url)).find(Boolean);if(!src)return;const video=node('video');video.src=src;video.controls=true;video.playsInline=true;video.preload='metadata';$('detail').querySelector('.detail-media').replaceChildren(video);video.play().catch(()=>{});video.focus()}
 else if(d.share){try{await navigator.clipboard.writeText(location.origin+location.pathname+'#work-'+d.share);$('share-status').textContent='Đã sao chép.'}catch{$('share-status').textContent='Bạn có thể sao chép link trên thanh địa chỉ.'}}
});
fetch('./works.json').then(r=>{if(!r.ok)throw Error('Catalog unavailable');return r.json()}).then(rows=>{
 all=rows.filter(x=>Number.isInteger(x.id)&&typeof x.title==='string').map(x=>({...x,live:url(x.url),search:norm([x.title,x.description,x.author,cats[x.section]].join(' '))}));
 entries=new Map(all.map(x=>[x.id,x]));
 $('catalog-stats').textContent=num.format(all.filter(x=>x.live).length)+' mở trực tiếp · '+num.format(all.filter(x=>!x.live).length)+' video demo';
 categories();render();loadHash();
}).catch(()=>{$('result').textContent='Không tải được danh mục. Hãy thử tải lại trang.';$('empty').hidden=false;$('empty').textContent='Nếu mở từ mã nguồn, hãy dùng máy chủ HTTP, không mở trực tiếp tệp index.html.'});
