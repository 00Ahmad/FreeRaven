// Builds feature-graph.html: interactive force graph of features (tree edges) + dependency links.
import fs from 'node:fs';
const m = JSON.parse(fs.readFileSync('feature-map.json','utf8'));
const deps = JSON.parse(fs.readFileSync('graph-deps.json','utf8')).deps;
const nodes=[], edges=[], ids=new Set();
nodes.push({id:'root',name:m.title||'FreeRaven',kind:'root',files:0,qa:0});
(function walk(list,parent){for(const n of list){nodes.push({id:n.id,name:n.name,kind:n.kind,summary:n.summary||'',entry:n.entry||'',files:(n.files||[]).length,qa:(n.qa||[]).length,parent});ids.add(n.id);edges.push({s:parent,t:n.id,type:'tree'});if(n.children)walk(n.children,n.id);}})(m.areas,'root');
for(const [a,o] of Object.entries(deps))for(const [b,c] of Object.entries(o))if(ids.has(a)&&ids.has(b)&&c>=25)edges.push({s:a,t:b,type:'dep',w:c});
const data=JSON.stringify({nodes,edges});
const html=`<!doctype html><meta charset=utf-8><title>FreeRaven feature graph</title>
<style>html,body{margin:0;height:100%;background:#0f1117;color:#e6e6e6;font:13px system-ui;overflow:hidden}canvas{display:block}
#p{position:absolute;top:12px;right:12px;width:300px;background:#1a1d27;border:1px solid #333;border-radius:8px;padding:12px;max-height:80vh;overflow:auto}
#s{position:absolute;top:12px;left:12px;padding:6px 10px;border-radius:6px;border:1px solid #333;background:#1a1d27;color:#eee;width:200px}
#l{position:absolute;bottom:12px;left:12px;color:#999}</style>
<input id=s placeholder="Search feature…"><div id=p>Click a node. Drag to move, scroll to zoom, drag background to pan.</div>
<div id=l>Grey lines = feature tree · Orange lines = strong code dependencies (≥25 links)</div><canvas id=c></canvas>
<script>
const D=${data};const N=D.nodes,byId=Object.fromEntries(N.map(n=>[n.id,n]));
const E=D.edges.map(e=>({...e,a:byId[e.s],b:byId[e.t]}));
const cv=document.getElementById('c'),x=cv.getContext('2d');let W,H;function rs(){W=cv.width=innerWidth;H=cv.height=innerHeight}rs();onresize=rs;
N.forEach((n,i)=>{const r=Math.random()*300,t=Math.random()*6.28;n.x=W/2+r*Math.cos(t);n.y=H/2+r*Math.sin(t);n.vx=n.vy=0;n.r=n.kind=='root'?14:n.kind=='area'?9:6});
const col={root:'#fff',area:'#4da3ff',feature:'#7ee08a'};let sel=null,q='',k=1,ox=0,oy=0,drag=null,pan=null,alpha=1;
function step(){for(const a of N)for(const b of N)if(a<b){let dx=a.x-b.x,dy=a.y-b.y,d=dx*dx+dy*dy+.1,f=900/d,s=Math.sqrt(d);a.vx+=dx/s*f;a.vy+=dy/s*f;b.vx-=dx/s*f;b.vy-=dy/s*f}
for(const e of E){let dx=e.b.x-e.a.x,dy=e.b.y-e.a.y,d=Math.sqrt(dx*dx+dy*dy)+.1,L=e.type=='tree'?60:200,f=(d-L)*(e.type=='tree'?.02:.002);e.a.vx+=dx/d*f;e.a.vy+=dy/d*f;e.b.vx-=dx/d*f;e.b.vy-=dy/d*f}
for(const n of N){n.vx+=(W/2-n.x)*.0015;n.vy+=(H/2-n.y)*.0015;if(n!==drag){n.x+=n.vx*alpha;n.y+=n.vy*alpha}n.vx*=.8;n.vy*=.8}alpha=Math.max(.05,alpha*.995)}
function draw(){step();x.setTransform(1,0,0,1,0,0);x.clearRect(0,0,W,H);x.setTransform(k,0,0,k,ox,oy);
const hl=sel&&new Set([sel.id,...E.filter(e=>e.a==sel||e.b==sel).flatMap(e=>[e.s,e.t])]);
for(const e of E){x.strokeStyle=e.type=='tree'?'#444':'rgba(255,150,40,'+(hl?.5:.25)+')';x.lineWidth=e.type=='tree'?1:Math.min(3,.5+e.w/300);x.globalAlpha=hl&&!(hl.has(e.s)&&hl.has(e.t))?.1:1;x.beginPath();x.moveTo(e.a.x,e.a.y);x.lineTo(e.b.x,e.b.y);x.stroke()}
for(const n of N){const m=q&&n.name.toLowerCase().includes(q);x.globalAlpha=(hl&&!hl.has(n.id))||(q&&!m)?.2:1;x.fillStyle=col[n.kind]||col.feature;x.beginPath();x.arc(n.x,n.y,n.r+(m?3:0),0,6.28);x.fill();if(n==sel){x.strokeStyle='#fff';x.lineWidth=2;x.stroke()}
if(k>.7||n.kind!='feature'||m){x.fillStyle='#ddd';x.font='11px system-ui';x.fillText(n.name,n.x+n.r+3,n.y+4)}}x.globalAlpha=1;requestAnimationFrame(draw)}draw();
const w=(e)=>[(e.clientX-ox)/k,(e.clientY-oy)/k];const hit=e=>{const[p,q2]=w(e);return N.find(n=>Math.hypot(n.x-p,n.y-q2)<n.r+4)};
cv.onmousedown=e=>{const n=hit(e);if(n){drag=n;sel=n;show(n)}else pan=[e.clientX-ox,e.clientY-oy]};
onmousemove=e=>{if(drag){[drag.x,drag.y]=w(e);alpha=.5}else if(pan){ox=e.clientX-pan[0];oy=e.clientY-pan[1]}};onmouseup=()=>{drag=pan=null};
cv.onwheel=e=>{e.preventDefault();const f=e.deltaY<0?1.1:.9;ox=e.clientX-(e.clientX-ox)*f;oy=e.clientY-(e.clientY-oy)*f;k*=f};
document.getElementById('s').oninput=e=>q=e.target.value.toLowerCase();
function show(n){const o=E.filter(e=>e.type=='dep'&&e.a==n).sort((a,b)=>b.w-a.w).map(e=>e.b.name+' ('+e.w+')'),i=E.filter(e=>e.type=='dep'&&e.b==n).sort((a,b)=>b.w-a.w).map(e=>e.a.name+' ('+e.w+')');
document.getElementById('p').innerHTML='<b>'+n.name+'</b><br><i>'+n.kind+'</i><p>'+(n.summary||'')+'</p><p>Where: '+(n.entry||'-')+'</p><p>'+n.files+' files · '+n.qa+' QA checks</p><b>Depends on</b><br>'+(o.join('<br>')||'-')+'<br><br><b>Used by</b><br>'+(i.join('<br>')||'-')}
</script>`;
fs.writeFileSync('feature-graph.html',html);console.log(nodes.length,'nodes',edges.length,'edges');
