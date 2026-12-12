const $=id=>document.getElementById(id),term=$("term");
const A="abcdefghijklmnopqrstuvwxyz";
function lcAt(len,i){let s="";for(let k=0;k<len;k++){s=A[i%26]+s;i=Math.floor(i/26)}return s}
let cfg={hook:"",proxies:""};
try{cfg=Object.assign(cfg,JSON.parse(localStorage.getItem("zyx")||"{}"))}catch(e){}
$("hook").value=cfg.hook;$("proxies").value=cfg.proxies;
$("save").onclick=()=>{cfg={hook:$("hook").value.trim(),proxies:$("proxies").value};try{localStorage.setItem("zyx",JSON.stringify(cfg))}catch(e){}log("[SYS] settings saved","w")};

function log(t,c){const d=document.createElement("div");if(c)d.className=c;d.textContent=t;term.appendChild(d);while(term.childNodes.length>1500)term.removeChild(term.firstChild);term.scrollTop=term.scrollHeight}
$("clear").onclick=()=>term.innerHTML="";

async function sendHook(text){const u=$("hook").value.trim();if(!u)return false;
 try{await fetch(u,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({content:text})});return true}catch(e){log("[WEBHOOK ERROR] "+e.message,"b");return false}}
$("testhook").onclick=async()=>{if(!$("hook").value.trim())return log("[SYS] no webhook set","w");log(await sendHook("Zyx Gen webhook test")?"[SYS] webhook test sent":"[SYS] webhook test failed","w")};

// proxies
let proxies=[],pi=0;
function loadProxies(){proxies=$("proxies").value.split("\n").map(s=>s.trim()).filter(Boolean).map(p=>({p,until:0,bad:0}))}
function wrap(p,url){if(!p)return url;return p.includes("{url}")?p.replace("{url}",encodeURIComponent(url)):p+url}
function pick(){if(!proxies.length)return null;const now=Date.now();
 for(let i=0;i<proxies.length;i++){const x=proxies[pi++%proxies.length];if(x.until<=now)return x}return null}

// sources
function makeGen(srcs,order){
 const pools=[];
 for(const s of srcs){
  if(s[0]==="l"&&/^l\d$/.test(s)){const n=+s[1],tot=26**n;pools.push({n:tot,at:i=>lcAt(n,i)})}
  else{let arr=s==="custom"?W($("custom").value.toLowerCase()):LISTS[s];arr=[...new Set(arr)];pools.push({n:arr.length,at:i=>arr[i]})}
 }
 const pos=pools.map(()=>0);let r=0;const seen=new Set();
 return()=>{for(let tries=0;tries<pools.length*50;tries++){
   const pi2=r++%pools.length,p=pools[pi2];if(!p.n)continue;
   let i;if(order==="rand")i=Math.floor(Math.random()*p.n);else{if(pos[pi2]>=p.n)continue;i=pos[pi2]++}
   const v=p.at(i);if(!seen.has(v)){seen.add(v);return v}}
  return null}}
const valid=(m,n)=>m==="invite"?/^[a-z0-9-]{2,32}$/.test(n):/^[a-z0-9_.]{2,32}$/.test(n)&&!n.includes("..");

let running=false,st={ok:0,taken:0,err:0,rl:0,done:0};
function stats(){$("stats").textContent=`checked ${st.done} | available ${st.ok} | taken ${st.taken} | rate-limited ${st.rl} | errors ${st.err} | relays ${proxies.length||"direct"}`}
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
let directUntil=0;

async function check(mode,name){
 for(let attempt=0;attempt<4&&running;attempt++){
  const px=pick();
  if(proxies.length&&!px){await sleep(1000);continue}
  if(!proxies.length&&Date.now()<directUntil)await sleep(directUntil-Date.now());
  try{
   const res=await fetch("/api/check",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({mode,name,proxy:px&&px.p})});
   const raw=await res.text();let j;
   try{j=JSON.parse(raw)}catch(e){throw new Error(`backend returned HTTP ${res.status}, not JSON (is /api/check deployed?)`)}
   if(j.status===429){st.rl++;const ra=j.retry_after||5;
     if(px){px.until=Date.now()+ra*1000}else{directUntil=Date.now()+ra*1000;log(`[RATE LIMIT] waiting ${ra}s (load proxies to rotate)`,"w")}
     continue}
   if(typeof j.available==="boolean")return j.available;
   throw new Error(j.error||"unknown")
  }catch(e){if(px){px.bad++;px.until=Date.now()+(px.bad>2?600000:30000)}st.err++;
   if(attempt===3||!proxies.length){log(`[ERROR] ${name}: ${e.message}`,"b");return null}}
 }return null}

$("loadp").onclick=async()=>{log("[SYS] fetching public proxies...","w");
 try{const j=await(await fetch("/api/proxies")).json();$("proxies").value=j.proxies.join("\n");loadProxies();log(`[SYS] loaded ${j.count} proxies (free proxies are flaky, dead ones auto-cooldown)`,"w")}catch(e){log("[ERROR] could not load proxies","b")}};

$("start").onclick=async()=>{
 const srcs=[...document.querySelectorAll(".src:checked")].map(x=>x.value);
 if(!srcs.length)return log("[SYS] select at least one list","w");
 loadProxies();const mode=$("mode").value,gen=makeGen(srcs,$("order").value);
 try{const pr=await fetch("/api/check");const pj=await pr.json();if(!pj.ok)throw 0}catch(e){return log("[FATAL] backend /api/check not found. Deploy the whole folder (api/ must sit next to index.html) and set Vercel Root Directory to the project root, not a subfolder.","b")}
 st={ok:0,taken:0,err:0,rl:0,done:0};running=true;$("start").disabled=true;$("stop").disabled=false;
 log(`[SYS] started | mode=${mode} | lists=${srcs.join(",")} | ${proxies.length?proxies.length+" relays":"direct (no proxies)"}`,"w");
 let consecErr=0;
 while(running){
  const n=gen();if(n===null){log("[SYS] lists exhausted","w");break}
  if(!valid(mode,n))continue;
  const r=await check(mode,n);st.done++;
  if(r===true){st.ok++;consecErr=0;const label=mode==="invite"?"discord.gg/"+n:n;log(`[AVAILABLE] ${label}`,"ok");
   if($("hook").value.trim()){await sendHook(`[AVAILABLE] ${label}`)}}
  else if(r===false){st.taken++;consecErr=0;log(`[TAKEN] ${n}`,"no")}
  else if(++consecErr>=(proxies.length?60:8)){log("[SYS] too many consecutive errors, stopping","b");break}
  stats();await sleep(+$("delay").value||0);
 }
 running=false;$("start").disabled=false;$("stop").disabled=true;log("[SYS] stopped","w");stats()};
$("stop").onclick=()=>running=false;
log("zyx gen ready. pick lists, choose a mode, hit start.");
