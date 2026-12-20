// WeatherNova 3D — all data comes from live APIs (see README). No simulated values.
const $=s=>document.querySelector(s), C=window.Cesium;
const TTL=15*60e3, N=9, B={w:68,s:6,e:98,n:37}, mem=new Map();
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
async function jget(url,ttl=TTL){
  const k='wn:'+url,m=mem.get(k); if(m&&Date.now()-m.t<ttl)return m.d;
  try{const s=JSON.parse(localStorage.getItem(k)); if(s&&Date.now()-s.t<ttl){mem.set(k,s);return s.d}}catch{}
  const r=await fetch(url); if(!r.ok)throw new Error('HTTP '+r.status+' from '+new URL(url).hostname);
  const e={t:Date.now(),d:await r.json()}; mem.set(k,e);
  try{localStorage.setItem(k,JSON.stringify(e))}catch{try{Object.keys(localStorage).filter(x=>x.startsWith('wn:')).forEach(x=>localStorage.removeItem(x))}catch{}}
  return e.d;
}
const WMO={0:['☀️','Clear'],1:['🌤️','Mostly clear'],2:['⛅','Partly cloudy'],3:['☁️','Overcast'],45:['🌫️','Fog'],48:['🌫️','Rime fog'],51:['🌦️','Light drizzle'],53:['🌦️','Drizzle'],55:['🌧️','Heavy drizzle'],61:['🌧️','Light rain'],63:['🌧️','Rain'],65:['🌧️','Heavy rain'],66:['🌧️','Freezing rain'],67:['🌧️','Freezing rain'],71:['🌨️','Light snow'],73:['🌨️','Snow'],75:['❄️','Heavy snow'],77:['🌨️','Snow grains'],80:['🌦️','Showers'],81:['🌧️','Heavy showers'],82:['⛈️','Violent showers'],85:['🌨️','Snow showers'],86:['🌨️','Snow showers'],95:['⛈️','Thunderstorm'],96:['⛈️','Thunderstorm, hail'],99:['⛈️','Severe thunderstorm']};
const wmo=c=>WMO[c]||['❔','Unknown'], dirN=d=>['N','NE','E','SE','S','SW','W','NW'][Math.round(d/45)%8];
const LAYERS=[
 {id:'radar',label:'Rain radar'},
 {id:'rain',label:'Rain forecast',key:'precipitation',unit:'mm/h',stops:[[0,[59,130,246,0]],[.1,[59,130,246,.55]],[1,[34,211,238,.7]],[5,[250,204,21,.8]],[20,[239,68,68,.9]]]},
 {id:'cloud',label:'Clouds',key:'cloud_cover',unit:'%',stops:[[0,[255,255,255,0]],[100,[235,245,255,.8]]]},
 {id:'temp',label:'Temperature',key:'temperature_2m',unit:'°C',stops:[[-10,[147,51,234,.6]],[0,[59,130,246,.6]],[15,[34,211,238,.6]],[25,[250,204,21,.6]],[35,[249,115,22,.65]],[45,[220,38,38,.7]]]},
 {id:'wind',label:'Wind',key:'wind_speed_10m',unit:'km/h',stops:[[0,[34,211,238,.15]],[20,[34,211,238,.4]],[40,[250,204,21,.5]],[70,[239,68,68,.6]]]},
 {id:'sun',label:'Sunshine',key:'shortwave_radiation',unit:'W/m² (solar)',stops:[[0,[10,20,60,.45]],[200,[250,204,21,.25]],[500,[253,224,71,.45]],[900,[255,237,100,.65]]]},
 {id:'aqi',label:'AQI',key:'us_aqi',unit:'US AQI',stops:[[0,[34,197,94,.5]],[50,[34,197,94,.55]],[100,[250,204,21,.6]],[150,[249,115,22,.65]],[200,[239,68,68,.7]],[300,[127,29,29,.75]]]},
 {id:'none',label:'Off'}];
const ramp=st=>v=>{if(v<=st[0][0])return st[0][1];for(let i=1;i<st.length;i++)if(v<=st[i][0]){const a=st[i-1],b=st[i],f=(v-a[0])/(b[0]-a[0]);return a[1].map((x,j)=>x+(b[1][j]-x)*f)}return st.at(-1)[1]};
let viewer,active='cloud',cur=null,tok=0,layerObj=null,radarWarned=false,sT;
const hour=()=>+$('#tl').value;
function status(m,ms=0){const s=$('#status');s.textContent=m;clearTimeout(sT);if(ms)sT=setTimeout(()=>s.textContent='',ms)}
function loading(on,m){$('#loader').classList.toggle('off',!on);if(m)$('#loadmsg').textContent=m}

// ---------- Globe ----------
function initGlobe(){
  C.Ion.defaultAccessToken='';
  const weak=(navigator.deviceMemory&&navigator.deviceMemory<=2)||navigator.hardwareConcurrency<=2;
  try{
    viewer=new C.Viewer('globe',{baseLayer:new C.ImageryLayer(new C.UrlTemplateImageryProvider({url:'https://tile.openstreetmap.org/{z}/{x}/{y}.png',maximumLevel:18,credit:'© OpenStreetMap contributors'}),{brightness:.75,saturation:.7}),
      baseLayerPicker:false,geocoder:false,homeButton:false,sceneModePicker:false,navigationHelpButton:false,animation:false,timeline:false,fullscreenButton:false,infoBox:false,selectionIndicator:false,
      sceneMode:weak?C.SceneMode.SCENE2D:C.SceneMode.SCENE3D,requestRenderMode:true,maximumRenderTimeChange:Infinity,msaaSamples:1});
  }catch(e){$('#globe').innerHTML='<p style="padding:140px 20px">The map needs WebGL, which this browser does not support. Search still works: weather appears in the panel below.</p>';viewer=null;return}
  viewer.resolutionScale=Math.min(devicePixelRatio||1,1.5);
  viewer.scene.globe.baseColor=C.Color.fromCssColorString('#06132e');
  viewer.scene.globe.enableLighting=false;viewer.scene.skyAtmosphere.show=true;
  $('#mode').textContent=weak?'3D':'2D';
  new C.ScreenSpaceEventHandler(viewer.scene.canvas).setInputAction(c=>{
    const p=viewer.camera.pickEllipsoid(c.position,viewer.scene.globe.ellipsoid);if(!p)return;
    const g=C.Cartographic.fromCartesian(p);pick(C.Math.toDegrees(g.latitude),C.Math.toDegrees(g.longitude));
  },C.ScreenSpaceEventType.LEFT_CLICK);
  goHome(0);
}
function goHome(d=2){if(viewer)viewer.camera.flyTo({destination:C.Rectangle.fromDegrees(66,5,99,38),duration:d})}

// ---------- Layers ----------
async function grid(kind){
  const la=[],lo=[];for(let i=0;i<N;i++)for(let j=0;j<N;j++){la.push((B.s+(B.n-B.s)*i/(N-1)).toFixed(2));lo.push((B.w+(B.e-B.w)*j/(N-1)).toFixed(2))}
  const q=`latitude=${la}&longitude=${lo}&forecast_hours=48&timezone=GMT`;
  const d=await jget(kind==='aq'?`https://air-quality-api.open-meteo.com/v1/air-quality?${q}&hourly=us_aqi`:`https://api.open-meteo.com/v1/forecast?${q}&hourly=temperature_2m,precipitation,cloud_cover,wind_speed_10m,wind_direction_10m,shortwave_radiation`);
  return Array.isArray(d)?d:[d];
}
function samp(v,fx,fy){const x0=Math.min(Math.floor(fx),N-2),y0=Math.min(Math.floor(fy),N-2),tx=fx-x0,ty=fy-y0,g=(i,j)=>v[j*N+i];
  const a=g(x0,y0),b=g(x0+1,y0),c=g(x0,y0+1),d=g(x0+1,y0+1);if([a,b,c,d].some(z=>z==null))return NaN;
  return a*(1-tx)*(1-ty)+b*tx*(1-ty)+c*(1-tx)*ty+d*tx*ty}
async function paint(L,data,h){
  const S=256,cv=document.createElement('canvas');cv.width=cv.height=S;const x=cv.getContext('2d'),im=x.createImageData(S,S),col=ramp(L.stops);
  const f=k=>data.map(p=>p.hourly[k][h]);let u,v,val;
  if(L.id==='wind'){const sp=f('wind_speed_10m'),dr=f('wind_direction_10m');u=sp.map((s,i)=>s==null||dr[i]==null?null:-s*Math.sin(dr[i]*Math.PI/180));v=sp.map((s,i)=>s==null||dr[i]==null?null:-s*Math.cos(dr[i]*Math.PI/180))}else val=f(L.key);
  const at=(px,py)=>{const fx=px/(S-1)*(N-1),fy=(1-py/(S-1))*(N-1);return L.id==='wind'?[samp(u,fx,fy),samp(v,fx,fy)]:samp(val,fx,fy)};
  for(let py=0;py<S;py++)for(let px=0;px<S;px++){let s=at(px,py);if(L.id==='wind')s=Math.hypot(...s);if(isNaN(s))continue;const c=col(s),o=(py*S+px)*4;im.data.set([c[0],c[1],c[2],c[3]*255],o)}
  x.putImageData(im,0,0);
  if(L.id==='wind'){x.strokeStyle='rgba(255,255,255,.9)';x.lineWidth=1.3;for(let py=12;py<S;py+=24)for(let px=12;px<S;px+=24){const [a,b]=at(px,py);if(isNaN(a))continue;const s=Math.hypot(a,b),l=6+Math.min(s,60)*.22,ux=a/(s||1),uy=-b/(s||1),x1=px-ux*l/2,y1=py-uy*l/2,x2=px+ux*l/2,y2=py+uy*l/2,an=Math.atan2(uy,ux);
    x.beginPath();x.moveTo(x1,y1);x.lineTo(x2,y2);x.lineTo(x2-4*Math.cos(an-.5),y2-4*Math.sin(an-.5));x.moveTo(x2,y2);x.lineTo(x2-4*Math.cos(an+.5),y2-4*Math.sin(an+.5));x.stroke()}}
  return C.SingleTileImageryProvider.fromUrl(cv.toDataURL(),{rectangle:C.Rectangle.fromDegrees(B.w,B.s,B.e,B.n)});
}
async function radar(){
  const m=await jget('https://api.rainviewer.com/public/weather-maps.json',5*60e3),f=m.radar?.past?.at(-1);
  if(!f)throw new Error('the provider returned no radar frames');
  const p=new C.UrlTemplateImageryProvider({url:`${m.host}${f.path}/256/{z}/{x}/{y}/2/1_1.png`,maximumLevel:7,credit:'RainViewer'});
  p.errorEvent.addEventListener(()=>{if(!radarWarned){radarWarned=true;status('⚠ Some radar tiles failed to load (coverage or provider limit). Missing areas are not "no rain".')}});
  radarWarned=false;return [p,`Observed radar, frame from ${new Date(f.time*1000).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'})}. Blank areas can mean no rain or no radar coverage.`];
}
function legend(id){
  const L=LAYERS.find(l=>l.id===id),el=$('#legend');el.hidden=false;
  if(id==='none'){el.hidden=true;return}
  if(id==='radar'){el.innerHTML='<b>Rain radar</b> (observed)<div class="bar" style="background:linear-gradient(90deg,#9bd0ff,#2f7fe8,#0b3fa8,#ffd83a,#ff6a1f,#d11)"></div><div class="sc"><span>Light</span><span>Heavy</span></div>';return}
  const mn=L.stops[0][0],mx=L.stops.at(-1)[0],g=L.stops.map(s=>`rgba(${s[1].slice(0,3).map(Math.round)},${Math.max(s[1][3],.5)}) ${(s[0]-mn)/(mx-mn)*100}%`).join();
  el.innerHTML=`<b>${L.label}</b> (${id==='aqi'?'forecast':'forecast'}, ${esc(L.unit)})<div class="bar" style="background:linear-gradient(90deg,${g})"></div><div class="sc"><span>${mn}</span><span>${mx}${id==='rain'?'+':''}</span></div>`;
}
async function setLayer(id){
  const t=++tok;active=id;document.querySelectorAll('#layers button').forEach(b=>b.classList.toggle('on',b.dataset.id===id));legend(id);
  if(!viewer)return;let prov=null,note='';const L=LAYERS.find(l=>l.id===id);
  try{
    if(id!=='none')status('Loading '+L.label+'…');
    if(id==='radar')[prov,note]=await radar();
    else if(id!=='none'){prov=await paint(L,await grid(id==='aqi'?'aq':'wx'),hour());note=hour()?'Forecast (prediction), not observation.':'Model forecast for the current hour, not an observation.'}
    if(t!==tok)return;
    const old=layerObj;layerObj=prov?viewer.imageryLayers.addImageryProvider(prov):null;if(old)viewer.imageryLayers.remove(old);
    viewer.scene.requestRender();status(note,6000);
  }catch(e){if(t===tok)status(`⚠ ${L.label} is unavailable: ${e.message}. No data is shown instead of guessing.`)}
}
function hrLabel(h){return new Date(Math.floor(Date.now()/36e5)*36e5+h*36e5).toLocaleString([],{weekday:'short',hour:'numeric'})}
let dT;$('#tl').addEventListener('input',()=>{$('#tlLabel').textContent=hour()?hrLabel(hour())+' (forecast)':'Now';clearTimeout(dT);dT=setTimeout(()=>{if(!['radar','none'].includes(active))setLayer(active);atTime()},200)});

// ---------- Search ----------
async function geocode(q){
  let r=[];try{const d=await jget(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=8&language=en&countryCode=IN`,864e5);r=(d.results||[]).map(x=>({name:x.name,sub:[x.admin2,x.admin1].filter(Boolean).join(', '),lat:x.latitude,lon:x.longitude}))}catch{}
  if(!r.length){try{const d=await jget(`https://nominatim.openstreetmap.org/search?format=jsonv2&countrycodes=in&limit=6&addressdetails=1&q=${encodeURIComponent(q)}`,864e5);r=d.map(x=>({name:x.name||x.display_name.split(',')[0],sub:[x.address.state_district||x.address.county,x.address.state].filter(Boolean).join(', '),lat:+x.lat,lon:+x.lon}))}catch{}}
  return r;
}
async function search(q){
  q=q.trim();if(q.length<2)return[];
  if(/^\d{6}$/.test(q)){
    const d=await jget('https://api.postalpincode.in/pincode/'+q,864e5);const po=d[0]?.PostOffice;
    if(!po?.length)throw new Error('PIN code not found');
    for(const o of [po[0].Name,po[0].District]){const r=await geocode(o);const m=r.filter(x=>x.sub.includes(po[0].State));if(m.length||r.length)return (m.length?m:r).map(x=>({...x,sub:`PIN ${q} · ${x.sub}`}))}
    throw new Error('PIN found but the place could not be located');
  }
  return geocode(q);
}
let sgT;$('#q').addEventListener('input',e=>{clearTimeout(sgT);const q=e.target.value,ul=$('#sugg');if(q.trim().length<2){ul.innerHTML='';return}
  sgT=setTimeout(async()=>{try{const r=await search(q);ul.innerHTML=r.length?'':'<li>No match. Try a nearby town or the PIN code.</li>';r.forEach(x=>{const li=document.createElement('li');li.innerHTML=`${esc(x.name)}<br><small>${esc(x.sub)}</small>`;li.onclick=()=>{ul.innerHTML='';$('#q').value=x.name;select(x.lat,x.lon,x.name+(x.sub?', '+x.sub:''))};ul.append(li)})}catch(err){ul.innerHTML=`<li>${esc(err.message)}</li>`}},350)});
$('#searchForm').addEventListener('submit',e=>{e.preventDefault();$('#sugg').firstElementChild?.click()});
document.addEventListener('click',e=>{if(!e.target.closest('#searchForm'))$('#sugg').innerHTML=''});
$('#gps').onclick=()=>{
  if(!navigator.geolocation)return status('⚠ This browser has no geolocation support. Use search instead.',6000);
  status('Finding your location…');
  navigator.geolocation.getCurrentPosition(p=>{status('');select(p.coords.latitude,p.coords.longitude,null)},
    e=>status(e.code===1?'⚠ Location permission denied. Allow it in browser site settings, or use search.':e.code===3?'⚠ Location request timed out. Try again outdoors or use search.':'⚠ Location unavailable on this device.',8000),{enableHighAccuracy:false,timeout:10000,maximumAge:6e5});
};
$('#home').onclick=goHome;
$('#mode').onclick=()=>{if(!viewer)return;const d=viewer.scene.mode===C.SceneMode.SCENE3D;d?viewer.scene.morphTo2D(1):viewer.scene.morphTo3D(1);$('#mode').textContent=d?'3D':'2D'};
$('#grab').onclick=()=>$('#sheet').classList.toggle('min');

// ---------- Selection + dashboard ----------
async function pick(lat,lon){let n=null;try{const d=await jget(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=14&lat=${lat}&lon=${lon}`,864e5),a=d.address||{};n=[a.village||a.town||a.city||a.suburb||a.hamlet,a.state_district||a.county,a.state].filter(Boolean).join(', ')||null}catch{}select(lat,lon,n,true)}
async function select(lat,lon,name,noFly){
  name=name||`${lat.toFixed(3)}°, ${lon.toFixed(3)}°`;$('#sheet').classList.remove('min');
  $('#dash').innerHTML='<p class="hint">Loading weather for '+esc(name)+'…</p>';
  if(viewer){viewer.entities.removeAll();viewer.entities.add({position:C.Cartesian3.fromDegrees(lon,lat),point:{pixelSize:13,color:C.Color.fromCssColorString('#22d3ee'),outlineColor:C.Color.WHITE,outlineWidth:2,disableDepthTestDistance:Infinity}});
    if(!noFly)viewer.camera.flyTo({destination:C.Cartesian3.fromDegrees(lon,lat,viewer.scene.mode===C.SceneMode.SCENE3D?250000:150000),duration:2});viewer.scene.requestRender()}
  try{
    const w=await jget(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,weather_code,cloud_cover,pressure_msl,wind_speed_10m,wind_direction_10m&hourly=temperature_2m,precipitation_probability,precipitation,weather_code,uv_index,visibility&daily=weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,precipitation_sum,precipitation_probability_max,uv_index_max&timezone=auto&forecast_days=7&wind_speed_unit=kmh`,TTL/3);
    let aq=null;try{aq=await jget(`https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat}&longitude=${lon}&current=us_aqi,pm2_5&timezone=auto`,TTL)}catch{}
    cur={name,w,aq};render();
  }catch(e){$('#dash').innerHTML=`<p class="hint">⚠ Could not load weather for ${esc(name)}: ${esc(e.message)}. Check your connection and tap the place again.</p>`}
}
const aqiTxt=v=>v==null?'Not available here':`${Math.round(v)} · ${v<=50?'Good':v<=100?'Moderate':v<=150?'Unhealthy (sensitive)':v<=200?'Unhealthy':v<=300?'Very unhealthy':'Hazardous'}`;
function i0(){const t=cur.w.hourly.time,c=cur.w.current.time.slice(0,13),i=t.findIndex(x=>x>=c);return i<0?0:i}
function render(){
  const {name,w,aq}=cur,c=w.current,h=w.hourly,d=w.daily,i=i0(),I=wmo(c.weather_code),k=a=>a==null?'—':a;
  const hrs=[...Array(24).keys()].map(n=>i+n).filter(n=>n<h.time.length);
  $('#dash').innerHTML=`<h2>${esc(name)}</h2>
  <div class="big"><span class="i">${I[0]}</span><span class="t">${Math.round(c.temperature_2m)}°</span><span>${I[1]}<br><small>Feels like ${Math.round(c.apparent_temperature)}° · H ${Math.round(d.temperature_2m_max[0])}° L ${Math.round(d.temperature_2m_min[0])}°</small></span></div>
  <div class="grid">
   <div><small>Humidity</small>${c.relative_humidity_2m}%</div><div><small>Wind</small>${Math.round(c.wind_speed_10m)} km/h ${dirN(c.wind_direction_10m)}</div>
   <div><small>Rain chance (this hour)</small>${k(h.precipitation_probability[i])}%</div><div><small>Rainfall now / today</small>${c.precipitation} / ${d.precipitation_sum[0]} mm</div>
   <div><small>Cloud cover</small>${c.cloud_cover}%</div><div><small>UV index (now / max)</small>${k(h.uv_index[i]?.toFixed?.(1))} / ${k(d.uv_index_max[0])}</div>
   <div><small>Visibility</small>${h.visibility[i]==null?'—':(h.visibility[i]/1000).toFixed(1)+' km'}</div><div><small>Pressure</small>${Math.round(c.pressure_msl)} hPa</div>
   <div><small>Sunrise</small>🌅 ${d.sunrise[0].slice(11)}</div><div><small>Sunset</small>🌇 ${d.sunset[0].slice(11)}</div>
   <div style="grid-column:1/3"><small>Air quality (US AQI${aq?.current?.pm2_5!=null?', PM2.5 '+aq.current.pm2_5+' µg/m³':''})</small>${aqiTxt(aq?.current?.us_aqi)}</div></div>
  <div class="glass2" id="atTime"></div>
  <h3>Next 24 hours <span class="pred">forecast · prediction</span></h3>
  <div class="hourly">${hrs.map(n=>`<div>${h.time[n].slice(11,16)}<br>${wmo(h.weather_code[n])[0]}<br><b>${Math.round(h.temperature_2m[n])}°</b><br>💧${k(h.precipitation_probability[n])}%</div>`).join('')}</div>
  <h3>Temperature °C (24 h)</h3><canvas class="ch" id="c1"></canvas><h3>Rain probability % (24 h)</h3><canvas class="ch" id="c2"></canvas>
  <h3>Next 7 days <span class="pred">forecast · prediction</span></h3>
  <div class="daily">${d.time.map((t,n)=>`<div>${new Date(t+'T12:00').toLocaleDateString([],{weekday:'short'})}<br>${wmo(d.weather_code[n])[0]}<br><b>${Math.round(d.temperature_2m_max[n])}°</b>/${Math.round(d.temperature_2m_min[n])}°<br>💧${k(d.precipitation_probability_max[n])}%</div>`).join('')}</div>`;
  const lb=hrs.map(n=>h.time[n].slice(11,16));
  chart($('#c1'),hrs.map(n=>h.temperature_2m[n]),lb,'#22d3ee',false,'°');chart($('#c2'),hrs.map(n=>h.precipitation_probability[n]??0),lb,'#3b82f6',true,'%');atTime();
}
function atTime(){if(!cur||!$('#atTime'))return;const h=cur.w.hourly,n=i0()+hour();if(n>=h.time.length)return;
  $('#atTime').innerHTML=`<small class="pred">Forecast for ${new Date(h.time[n]).toLocaleString([],{weekday:'short',hour:'numeric'})} (prediction)</small><br>${wmo(h.weather_code[n])[0]} ${Math.round(h.temperature_2m[n])}° · rain chance ${h.precipitation_probability[n]??'—'}% · ${h.precipitation[n]} mm`}
function chart(cv,vals,labels,color,bars,unit){
  const r=devicePixelRatio||1,w=cv.clientWidth,H=cv.clientHeight;if(!w||vals.length<2)return;cv.width=w*r;cv.height=H*r;const x=cv.getContext('2d');x.scale(r,r);
  const mx=Math.max(...vals),mn=bars?0:Math.min(...vals),pad=18,rg=(mx-mn)||1,px=n=>pad+(w-2*pad)*n/(vals.length-1),py=v=>H-18-(H-34)*(v-mn)/rg;
  x.strokeStyle=x.fillStyle=color;x.font='10px sans-serif';
  if(bars)vals.forEach((v,n)=>{const bw=(w-2*pad)/vals.length-2;x.globalAlpha=.75;x.fillRect(px(n)-bw/2,py(v),bw,H-18-py(v))});
  else{x.beginPath();vals.forEach((v,n)=>n?x.lineTo(px(n),py(v)):x.moveTo(px(n),py(v)));x.lineWidth=2;x.stroke()}
  x.globalAlpha=1;x.fillStyle='#8fa8cc';[0,Math.floor(vals.length/2),vals.length-1].forEach(n=>x.fillText(labels[n],Math.min(px(n)-10,w-30),H-4));x.fillStyle=color;x.fillText(Math.round(mx)+unit+' max',2,10);
}
addEventListener('resize',()=>cur&&render());

// ---------- Boot ----------
$('#layers').innerHTML=LAYERS.map(l=>`<button data-id="${l.id}">${l.label}</button>`).join('');
$('#layers').onclick=e=>{const b=e.target.closest('button');if(b)setLayer(b.dataset.id)};
initGlobe();loading(false);setLayer(active);
if('serviceWorker' in navigator&&location.protocol.startsWith('http'))navigator.serviceWorker.register('sw.js').catch(()=>{});
