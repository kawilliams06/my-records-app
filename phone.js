// Everything that lives on the phone: saved items, original files, the private key, and the line to the assistant.
(()=>{
const NAME='my-health-records',MODEL='claude-opus-5-6',IOS=/iPhone|iPad|iPod/.test(navigator.userAgent)||/Macintosh/.test(navigator.userAgent)&&navigator.maxTouchPoints>1;
let dbp=null;
const openDB=()=>dbp??=new Promise((ok,no)=>{const r=indexedDB.open(NAME,1);r.onupgradeneeded=()=>{for(const s of['docs','files','keep'])r.result.createObjectStore(s)};r.onsuccess=()=>{const d=r.result;d.onversionchange=()=>{d.close();dbp=null};d.onclose=()=>{dbp=null};ok(d)};r.onerror=()=>{dbp=null;no(r.error)}});
// says "saved" only after the phone has finished writing. A dropped connection to storage is reopened once
const tx=async(store,mode,f,again)=>{try{const d=await openDB();return await new Promise((ok,no)=>{const t=d.transaction(store,mode,{durability:'strict'}),q=f(t.objectStore(store));t.oncomplete=()=>ok(q?.result);t.onabort=()=>no(t.error||q?.error||Error('abort'))})}catch(e){if(e?.name==='QuotaExceededError')throw{code:'quota_exceeded'};if(!again&&/InvalidState|Unknown/.test(e?.name||'')){dbp=null;return tx(store,mode,f,1)}throw e}};
const get=(s,k)=>tx(s,'readonly',o=>o.get(k)),set=(s,k,v)=>tx(s,'readwrite',o=>o.put(v,k)),del=(s,k)=>tx(s,'readwrite',o=>o.delete(k)),clear=s=>tx(s,'readwrite',o=>o.clear());

/* ---- saved items ---- */
const docs=new Map();let subs=[],timer,bc=null;try{bc=new BroadcastChannel(NAME)}catch{}
const load=async()=>{const[k,v]=[await tx('docs','readonly',o=>o.getAllKeys()),await tx('docs','readonly',o=>o.getAll())];if(k.length!==v.length)return load();docs.clear();k.forEach((id,i)=>docs.set(id,v[i]))};
const fire=()=>{clearTimeout(timer);timer=setTimeout(()=>{const s={docs:[...docs].map(([id,b])=>({id,data:()=>structuredClone(b)})),metadata:{fromCache:false}};subs.forEach(f=>f(s))},5)};
if(bc)bc.onmessage=()=>load().then(fire,()=>{});
const col={doc:id=>({async set(b){await set('docs',id,b);docs.set(id,b);bc?.postMessage(1);fire()},async delete(){await del('docs',id);docs.delete(id);bc?.postMessage(1);fire()}}),onSnapshot(f,no){subs.push(f);load().then(fire,no)}};

/* ---- original files ---- */
const files={async upload(b,{type}){const id='f'+crypto.randomUUID();await set('files',id,{type,buf:await b.arrayBuffer()});return{id}},async get(id){const f=await get('files',id);return f?new Blob([f.buf],{type:f.type}):null},delete:id=>del('files',id),clear:()=>clear('files')};
const save=async({filename,data,type='application/json'})=>{const f=new File([data],filename,{type});if(IOS&&navigator.canShare?.({files:[f]}))try{await navigator.share({files:[f]});return}catch(e){throw{code:e?.name==='AbortError'?'cancelled':'share_failed'}}const a=document.createElement('a'),u=URL.createObjectURL(f);a.href=u;a.download=filename;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),60000)};
const lib=(u,g)=>window[g]?Promise.resolve(window[g]):new Promise((ok,no)=>{const s=document.createElement('script');s.src=u;s.onload=()=>window[g]?ok(window[g]):no({code:'offline'});s.onerror=()=>{s.remove();no({code:'offline'})};document.head.append(s)});

/* ---- the assistant ---- */
let key=null;
const client=async k=>{const{Anthropic}=await lib('lib/claude.js','ClaudeSDK');return new Anthropic({apiKey:k,dangerouslyAllowBrowser:true})};
const code=e=>{const A=window.ClaudeSDK?.Anthropic;if(!A||e?.code&&typeof e.code==='string'&&!(e instanceof Error))return e?.code||'offline';if(e instanceof A.APIUserAbortError||e?.name==='AbortError')return'cancelled';if(e instanceof A.APIConnectionError)return'offline';const s=e?.status,t=e?.error?.error?.type||e?.type;if(s===401)return'bad_key';if(s===402||t==='billing_error')return'no_credit';if(s===403)return'not_allowed';if(s===404)return'no_model';if(s===413)return'too_big';if(s===429||t==='rate_limit_error')return'rate_limited';if(s>=500||t==='overloaded_error'||t==='api_error')return'busy';return s===400?'bad_request':'offline'};
const count=async u=>{if(!u)return;const c=((u.input_tokens||0)*4+(u.cache_creation_input_tokens||0)*5+(u.cache_read_input_tokens||0)*.2+(u.output_tokens||0)*20)/1e6+(u.server_tool_use?.web_search_requests||0)*.01;try{await set('keep','spent',(await get('keep','spent')||0)+c)}catch{}};
const pic=async b=>{let m;try{m=await createImageBitmap(b)}catch{throw{code:'image_rejected'}}const s=Math.min(1,2000/Math.max(m.width,m.height)),c=document.createElement('canvas');c.width=Math.max(1,Math.round(m.width*s));c.height=Math.max(1,Math.round(m.height*s));const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(m,0,0,c.width,c.height);m.close();const d=c.toDataURL('image/jpeg',.88);c.width=0;return{type:'image',source:{type:'base64',media_type:'image/jpeg',data:d.slice(d.indexOf(',')+1)}}};
// input is one question, or {system, records, messages} for the chat
const run=async(input,o={})=>{if(!key)throw{code:'no_key'};let text='';try{
const chat=typeof input!=='string',pics=await Promise.all((o.images||[]).map(pic)),messages=chat?[{role:'user',content:[{type:'text',text:input.records,cache_control:{type:'ephemeral'}}]},...input.messages]:[{role:'user',content:[...pics,{type:'text',text:input}]}],c=await client(key);let box;
for(let i=0;;i++){const st=c.beta.messages.stream({model:MODEL,max_tokens:32000,betas:['server-side-fallback-2026-07-01'],fallbacks:'default',output_config:{effort:o.effort||'medium'},...(chat?{system:input.system}:{}),...(o.webSearch?{tools:[{type:'web_search_20260318',name:'web_search',max_uses:5}]}:{}),...(box?{container:box}:{}),messages},{signal:o.signal});
st.on('text',d=>{text+=d;o.onText?.({text,delta:d})});const m=await st.finalMessage();await count(m.usage);box=m.container?.id||box;if(m.stop_reason==='refusal')throw{code:'refused'};if(m.stop_reason==='pause_turn'&&i<5){messages.push({role:'assistant',content:m.content});continue}return{text,truncated:m.stop_reason!=='end_turn'}}
}catch(e){const k=code(e);console.warn('assistant',k,e?.status||'');throw{code:k,text}}};
const json=async(input,o)=>{const r=await run(input,o);if(r.truncated)throw{code:'invalid_json'};const t=r.text,a=t.indexOf('{'),z=t.lastIndexOf('}');for(const s of[t,t.slice(a,z+1),t.slice(t.lastIndexOf('\n{')+1,z+1)])try{const j=JSON.parse(s);if(j&&typeof j==='object')return j}catch{}throw{code:'invalid_json'}};
const ai=Object.assign(run,{json});
window.Phone={IOS,col,files,save,lib,ai,hasKey:()=>!!key,
async start(){await openDB();key=await get('keep','key')||null},
// checks the key with a free request before keeping it
async setKey(k){try{await(await client(k)).models.retrieve(MODEL)}catch(e){throw{code:code(e)}}await set('keep','key',k);key=k},
async dropKey(){await del('keep','key');key=null},
spent:async()=>await get('keep','spent')||0,
async wipe(){for(const s of['files','keep','docs'])await clear(s);docs.clear();key=null;fire()},
persist:()=>navigator.storage?.persist?.().catch(()=>{}),
home:()=>matchMedia('(display-mode: standalone)').matches||navigator.standalone===true};
})();
