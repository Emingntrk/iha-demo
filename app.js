(() => {
  'use strict';

  const $ = id => document.getElementById(id);
  const scene = $('scene');
  const chart = $('chart');
  const ctx = scene.getContext('2d');
  const graph = chart.getContext('2d');
  const presets = [...document.querySelectorAll('[data-preset]')];
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const count = 5;
  const state = {playing: !reduced, time: 0, speed: 1, preset: 'vee', yaw: .68, pitch: .67, selected: 0};
  const clipDuration = 8;
  let task = null;
  const auto = {enabled:true,time:0,stage:-1,percent:-1,finished:false};
  const storyDuration=38;
  // Screen-space storyboard poses for the visual demo.
  const poses=[[0,400,318,0],[3,400,318,28],[8,210,226,28],[11,210,226,28],
    [17,397,128,28],[20,397,128,28],[26,590,228,28],[29,590,228,28],
    [35,400,318,28],[38,400,318,0]];
  const storyStages=[
    [0,0,'Üsten kalkış'],[3,1,'QR 1 noktasına geçiş'],[8,1,'QR 1 okunuyor'],[9,1,'Görsel kayıt gösteriliyor'],
    [11,2,'QR 2 noktasına geçiş'],[17,2,'QR 2 okunuyor'],[18,2,'Alan görüntüsü gösteriliyor'],
    [20,3,'QR 3 noktasına geçiş'],[26,3,'QR 3 okunuyor'],[27,3,'Özet kaydı gösteriliyor'],
    [29,4,'Üsse dönüş'],[35,4,'Üste iniş'],[38,5,'Gösterim tamamlandı']
  ];
  const checkpoints = [{id:'A',x:-35,z:-25},{id:'B',x:32,z:-24},{id:'C',x:28,z:35}];
  const manual = {enabled:false,unit:0,x:-45,z:38,step:0,charge:0,keys:new Set(),touch:new Set()};
  const qrImages = {};
  let width = 0, height = 0, last = 0, uiTick = 0, points = [], drag = null;

  function prepareCodes() {
    for (const [id,rows] of Object.entries(window.SWARM_QR || {})) {
      const image = document.createElement('canvas'); image.width = image.height = 29*4;
      const paint = image.getContext('2d'); paint.fillStyle = '#ffffff'; paint.fillRect(0,0,image.width,image.height);
      paint.fillStyle = '#10202b';
      rows.forEach((row,y) => [...row].forEach((bit,x) => { if (bit === '1') paint.fillRect((x+4)*4,(y+4)*4,4,4); }));
      qrImages[id] = image;
    }
  }

  function storyPose(t) {
    let i=0; while(i<poses.length-2 && t>poses[i+1][0]) i++;
    const a=poses[i], b=poses[i+1], raw=Math.max(0,Math.min(1,(t-a[0])/(b[0]-a[0])));
    const e=raw*raw*(3-2*raw);
    return [1,2,3].map(n=>a[n]+(b[n]-a[n])*e);
  }

  function drawStory() {
    if (!width || !height) return;
    ctx.save(); ctx.scale(width/800,height/400);
    const sky=ctx.createLinearGradient(0,0,0,400);
    sky.addColorStop(0,'#091624'); sky.addColorStop(.55,'#12303e'); sky.addColorStop(1,'#091722');
    ctx.fillStyle=sky; ctx.fillRect(0,0,800,400);
    for(let i=0;i<55;i++){
      ctx.fillStyle='#7ab8c640'; ctx.fillRect((i*137+19)%800,(i*43+7)%155,1.3,1.3);
    }
    const top={x:400,y:62},right={x:770,y:230},bottom={x:400,y:394},left={x:30,y:230};
    polygon([top,right,bottom,left],'#102c37','#387681');
    const mix=(a,b,t)=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t});
    for(let i=1;i<24;i++){
      const t=i/24, col=i%4===0?'#47818c90':'#34717a55';
      line(mix(left,top,t),mix(bottom,right,t),col);
      line(mix(top,right,t),mix(left,bottom,t),col);
    }
    const stations=[{id:'1',x:210,y:226,key:'A'},{id:'2',x:397,y:128,key:'B'},{id:'3',x:590,y:228,key:'C'}];
    let stage=storyStages[0];
    for(const item of storyStages) if(auto.time>=item[0]) stage=item;
    for(const p of stations){
      const active=stage[1]===Number(p.id), done=stage[1]>Number(p.id);
      ctx.save(); ctx.translate(p.x,p.y); ctx.transform(1,.36,-1,.36,0,0);
      ctx.fillStyle='#e8b86c';ctx.fillRect(-23,-23,46,46);
      if(qrImages[p.key])ctx.drawImage(qrImages[p.key],-21,-21,42,42);
      ctx.restore();
      ctx.save();ctx.font='700 11px Consolas, monospace';ctx.textAlign='center';
      ctx.fillStyle=done?'#53e1d2':active?'#ffd48b':'#b9d0dc';ctx.fillText(`QR ${p.id}${done?' ✓':''}`,p.x,p.y+25);ctx.restore();
      if(active && stage[0]!==3 && stage[0]!==11 && stage[0]!==20){
        ctx.strokeStyle='#e8b86c99';ctx.beginPath();ctx.ellipse(p.x,p.y,30,12,0,0,Math.PI*2);ctx.stroke();
      }
    }
    const taskArt={9:stations[0],18:stations[1],27:stations[2]};
    if(taskArt[stage[0]]){
      const p=taskArt[stage[0]], pulse=(auto.time%1.5)/1.5;
      ctx.save();ctx.strokeStyle='#53e1d2';ctx.fillStyle='#53e1d21a';ctx.lineWidth=2;
      if(stage[0]===18){
        polygon([{x:p.x,y:p.y-19},{x:p.x+47,y:p.y},{x:p.x,y:p.y+20},{x:p.x-47,y:p.y}],'#53e1d22b','#53e1d2');
      }else{
        ctx.globalAlpha=1-pulse;ctx.beginPath();ctx.ellipse(p.x,p.y,22+35*pulse,9+13*pulse,0,0,Math.PI*2);ctx.stroke();ctx.globalAlpha=1;
      }
      ctx.font='700 10px Consolas, monospace';ctx.textAlign='center';ctx.fillStyle='#a7f2e5';
      ctx.fillText(stage[0]===9?'KAYIT':stage[0]===18?'GÖRÜNTÜ':'ÖZET ✓',p.x,p.y-48);ctx.restore();
    }
    ctx.save();ctx.translate(400,318);ctx.fillStyle='#1c4648';ctx.strokeStyle='#56c5ba';
    ctx.beginPath();ctx.ellipse(0,0,43,17,0,0,Math.PI*2);ctx.fill();ctx.stroke();
    ctx.fillStyle='#a7f2e5';ctx.font='700 11px Consolas, monospace';ctx.textAlign='center';ctx.fillText('BASE',0,4);ctx.restore();
    const [cx,cy,lift]=storyPose(auto.time);
    const offsets=[[0,-10],[-20,-1],[20,-1],[-10,11],[10,11]];
    for(let i=0;i<offsets.length;i++){
      const [dx,dy]=offsets[i], x=cx+dx,y=cy+dy;
      ctx.fillStyle='#06141e99';ctx.beginPath();ctx.ellipse(x,y,7,3,0,0,Math.PI*2);ctx.fill();
      if(lift>1){ctx.setLineDash([3,3]);line({x,y},{x,y:y-lift},'#67d9cb70');ctx.setLineDash([]);}
      ctx.save();ctx.translate(x,y-lift);ctx.shadowColor='#53e1d2';ctx.shadowBlur=12;ctx.fillStyle='#75ebd9';
      ctx.beginPath();ctx.moveTo(0,-8);ctx.lineTo(9,3);ctx.lineTo(3,2);ctx.lineTo(0,6);ctx.lineTo(-3,2);ctx.lineTo(-9,3);ctx.closePath();ctx.fill();ctx.restore();
    }
    ctx.restore();
  }

  function updateStory() {
    let stage=0;
    for(let i=0;i<storyStages.length;i++) if(auto.time>=storyStages[i][0]) stage=i;
    const changed=stage!==auto.stage;
    if(changed){
      auto.stage=stage;
      $('auto-stage').textContent=storyStages[stage][2];
      if(stage>0)log(storyStages[stage][2]);
    }
    const percent=Math.round(auto.time/storyDuration*100);
    if(!changed && percent===auto.percent)return;
    auto.percent=percent;
    $('auto-percent').textContent=`%${percent}`;
    $('auto-progress').setAttribute('aria-valuenow',String(percent));
    $('auto-progress').firstElementChild.style.width=`${percent}%`;
    const current=storyStages[stage][1];
    document.querySelectorAll('#auto-stages li').forEach((el,i)=>{
      el.classList.toggle('current',i===current); el.classList.toggle('done',i<current);
    });
  }

  function startStory() {
    if(manual.enabled)setManual(false);
    task=null; $('task-status').textContent='Klip bekleniyor';
    auto.enabled=true;auto.time=0;auto.stage=-1;auto.percent=-1;auto.finished=false;
    state.time=0;state.playing=true;updateStory();render();
  }

  function drawCodes() {
    for (const [i,code] of checkpoints.entries()) {
      const r=10, a=project(code.x-r,0,code.z-r), b=project(code.x+r,0,code.z-r), c=project(code.x-r,0,code.z+r);
      const active=manual.enabled && manual.step===i, done=manual.step>i;
      ctx.save();
      if (active || done) {
        ctx.strokeStyle=done?'#53e1d2':'#e8b86c'; ctx.lineWidth=2;
        polygon([a,b,project(code.x+r,0,code.z+r),c],null,ctx.strokeStyle);
      }
      if (qrImages[code.id]) {
        ctx.transform(b.x-a.x,b.y-a.y,c.x-a.x,c.y-a.y,a.x,a.y);
        ctx.drawImage(qrImages[code.id],0,0,1,1);
      }
      ctx.restore();
      const label=project(code.x,0,code.z+r+5);
      ctx.save(); ctx.font='700 11px Consolas, monospace'; ctx.textAlign='center';
      ctx.fillStyle=done?'#53e1d2':active?'#e8b86c':'#b7cbd8'; ctx.fillText(`QR ${code.id}${done?' ✓':''}`,label.x,label.y); ctx.restore();
    }
  }

  function updateManual(dt) {
    const pressed = key => manual.keys.has(key) || manual.touch.has(key);
    const side=Number(pressed('d'))-Number(pressed('a'));
    const depth=Number(pressed('s'))-Number(pressed('w'));
    const length=Math.hypot(side,depth);
    if (length) {
      const c=Math.cos(state.yaw), s=Math.sin(state.yaw), step=34*dt/length;
      manual.x=Math.max(-70,Math.min(70,manual.x+(side*c+depth*s)*step));
      manual.z=Math.max(-70,Math.min(70,manual.z+(-side*s+depth*c)*step));
    }
    const target=checkpoints[manual.step];
    if (target) {
      const near=Math.hypot(manual.x-target.x,manual.z-target.z)<9;
      manual.charge=near?Math.min(1,manual.charge+dt/0.8):0;
      if (manual.charge>=1) {
        log(`QR ${target.id} okundu`); manual.step++; manual.charge=0;
        if (manual.step===checkpoints.length) log('Tüm sanal görevler tamamlandı');
        updateManualUI();
      }
    }
  }

  function updateManualUI() {
    const current=checkpoints[manual.step];
    const percent=manual.step===checkpoints.length?100:Math.floor((manual.step+manual.charge)/checkpoints.length*100);
    const objective=current?`Görev ${manual.step+1}/3 · ${current.id} işaretini tara`:'3/3 · Görevler tamamlandı';
    if ($('manual-objective').textContent!==objective) $('manual-objective').textContent=objective;
    $('manual-read').textContent=!current?'Tarama tamamlandı':manual.charge>0?`QR okunuyor · %${Math.round(manual.charge*100)}`:'Tarama bekleniyor';
    $('manual-progress').setAttribute('aria-valuenow',String(percent));
    $('manual-progress').firstElementChild.style.width=`${percent}%`;
    $('manual-toggle').setAttribute('aria-pressed',String(manual.enabled));
    $('manual-toggle').textContent=manual.enabled?'Klavye modunu kapat':'Klavye modunu aç';
    $('scene-hint').textContent=manual.enabled?'WASD · QR noktasına yaklaş':'Görüşü döndürmek için sürükle';
    document.querySelector('.direction-pad').hidden=!manual.enabled;
    scene.parentElement.classList.toggle('manual-on',manual.enabled);
  }

  function setManual(enabled) {
    manual.enabled=enabled; manual.keys.clear(); manual.touch.clear(); manual.charge=0;
    if (enabled) {
      stopStory();
      task=null; $('task-status').textContent='Klip bekleniyor';
      manual.unit=Number($('manual-unit').value); state.selected=manual.unit; state.playing=true;
      scene.focus({preventScroll:true});
      scene.scrollIntoView({behavior:reduced?'auto':'smooth',block:'center'});
    }
    updateManualUI();
  }

  function stopStory() {
    if(!auto.enabled)return;
    auto.enabled=false;
    $('auto-stage').textContent='Gösterim beklemede';
    $('auto-percent').textContent='%0';
    $('auto-progress').setAttribute('aria-valuenow','0');
    $('auto-progress').firstElementChild.style.width='0%';
    $('scene-hint').textContent='Görüşü döndürmek için sürükle';
    document.querySelectorAll('#auto-stages li').forEach(el=>{el.classList.remove('current','done');});
  }

  function fit(canvas, context) {
    const rect = canvas.getBoundingClientRect();
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.round(rect.width * ratio));
    canvas.height = Math.max(1, Math.round(rect.height * ratio));
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    return {w: rect.width, h: rect.height};
  }

  function resize() {
    const size = fit(scene, ctx);
    width = size.w; height = size.h;
    fit(chart, graph);
    render();
  }

  function project(x, y, z) {
    const c = Math.cos(state.yaw), s = Math.sin(state.yaw);
    const side = x * c - z * s;
    const depth = x * s + z * c;
    const perspective = 1 / (1 - depth / 490);
    const scale = Math.min(width / 190, height / 132);
    return {x: width * .5 + side * scale * perspective,
      y: height * .60 + (depth * Math.sin(state.pitch) - y * Math.cos(state.pitch)) * scale * perspective,
      depth, scale: scale * perspective};
  }

  function line(a, b, color, lineWidth = 1) {
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y);
    ctx.strokeStyle = color; ctx.lineWidth = lineWidth; ctx.stroke();
  }

  function polygon(vertices, fill, stroke) {
    ctx.beginPath();
    vertices.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y));
    ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.stroke(); }
  }

  function drawGround() {
    const bg = ctx.createLinearGradient(0, 0, 0, height);
    bg.addColorStop(0, '#0a1726'); bg.addColorStop(.55, '#102738'); bg.addColorStop(1, '#0a1926');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, width, height);
    const glow = ctx.createRadialGradient(width * .5, height * .55, 0, width * .5, height * .55, width * .5);
    glow.addColorStop(0, '#1c65704d'); glow.addColorStop(1, '#10263800');
    ctx.fillStyle = glow; ctx.fillRect(0, 0, width, height);
    for (let i = 0; i < 65; i++) {
      const x = ((i * 137.31 + 21) % 997) / 997 * width;
      const y = ((i * 79.7 + 12) % 331) / 331 * height * .55;
      ctx.fillStyle = `rgba(135,188,207,${.12 + (i % 4) * .035})`;
      ctx.fillRect(x, y, 1.2, 1.2);
    }
    const edge = 85;
    polygon([project(-edge,0,-edge), project(edge,0,-edge), project(edge,0,edge), project(-edge,0,edge)], '#102b36a0', '#34717a80');
    for (let v = -80; v <= 80; v += 8) {
      const major = v % 24 === 0;
      const color = major ? '#45838c85' : '#34717a60';
      line(project(v,0,-edge), project(v,0,edge), color);
      line(project(-edge,0,v), project(edge,0,v), color);
    }
    line(project(-edge,0,0), project(edge,0,0), '#55c6c4a0', 1.4);
    line(project(0,0,-edge), project(0,0,edge), '#55c6c4a0', 1.4);
  }

  function visualPosition(i, t) {
    let x, z;
    if (state.preset === 'ring') {
      const angle = i / count * Math.PI * 2 + t * .055;
      x = Math.cos(angle) * 34; z = Math.sin(angle) * 34;
    } else if (state.preset === 'line') {
      x = (i - (count - 1) / 2) * 8; z = 0;
    } else {
      const row = Math.ceil(i / 2);
      x = i === 0 ? 0 : (i % 2 ? -1 : 1) * row * 8;
      z = i === 0 ? -25 : -25 + row * 9;
    }
    return {x: x + Math.sin(t * .28) * 4, z: z + Math.cos(t * .22) * 3,
      y: 15 + Math.sin(t * .8 + i * .57) * 1.4};
  }

  function marker(p, index) {
    const r = Math.max(5, p.scale * 2.3);
    const selected = index === (manual.enabled ? manual.unit : state.selected);
    ctx.save(); ctx.translate(p.x, p.y);
    ctx.shadowBlur = selected ? 18 : 10; ctx.shadowColor = '#4ce6d2';
    ctx.fillStyle = selected ? '#b0fff0' : '#63daca';
    ctx.beginPath(); ctx.moveTo(0,-r); ctx.lineTo(r*.48,-r*.12);
    ctx.lineTo(r*1.25,r*.35); ctx.lineTo(r*.35,r*.33); ctx.lineTo(0,r*.8);
    ctx.lineTo(-r*.35,r*.33); ctx.lineTo(-r*1.25,r*.35); ctx.lineTo(-r*.48,-r*.12); ctx.closePath(); ctx.fill();
    ctx.shadowBlur = 0; ctx.fillStyle = '#e7fff7'; ctx.fillRect(-1, -r*.52, 2, r*.55);
    if (selected) {
      const label = `S-${String(index + 1).padStart(2,'0')}`;
      ctx.font = '600 10px Consolas, monospace';
      const tw = ctx.measureText(label).width;
      ctx.fillStyle = '#0b2029ed'; ctx.fillRect(-tw/2-5, -r-21, tw+10, 16);
      ctx.strokeStyle = '#4ca99e'; ctx.strokeRect(-tw/2-5, -r-21, tw+10, 16);
      ctx.fillStyle = '#a4f7e5'; ctx.textAlign = 'center'; ctx.fillText(label, 0, -r-10);
    }
    ctx.restore();
  }

  function stationViews() {
    return [project(-48,0,0),project(48,0,0)];
  }

  function drawStations(stations) {
    stations.forEach((p,i) => {
      ctx.save(); ctx.translate(p.x,p.y);
      ctx.strokeStyle = '#e8b86c'; ctx.fillStyle = '#e8b86c22';
      ctx.beginPath(); ctx.ellipse(0,0,13,6,0,0,Math.PI*2); ctx.fill(); ctx.stroke();
      ctx.font = '600 10px Consolas, monospace'; ctx.textAlign = 'center';
      ctx.fillStyle = '#e8b86c'; ctx.fillText(i ? 'B' : 'A',0,4); ctx.restore();
    });
  }

  function clipView(progress, stations, direction) {
    const [a,b] = direction === 'ab' ? stations : [...stations].reverse();
    const t = progress * progress * (3 - 2 * progress);
    const ground = {x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t};
    const depth = a.depth+(b.depth-a.depth)*t;
    const scale = a.scale+(b.scale-a.scale)*t;
    return {ground,screen:{x:ground.x,y:ground.y-15*scale*.8,depth,scale}};
  }

  function drawScene() {
    if (!width || !height) return;
    if (auto.enabled) { drawStory(); return; }
    ctx.clearRect(0,0,width,height); drawGround(); drawCodes();
    const stations = stationViews();
    if (task) drawStations(stations);
    points = Array.from({length:count}, (_, i) => {
      const pos = visualPosition(i, state.time);
      if (manual.enabled && i===manual.unit) {
        return {i,pos,screen:project(manual.x,15,manual.z),ground:project(manual.x,0,manual.z)};
      }
      if (task && i === task.unit) return {i,pos,...clipView(Math.min(1,task.elapsed/clipDuration),stations,task.clip)};
      return {i, pos, screen: project(pos.x,pos.y,pos.z), ground: project(pos.x,0,pos.z)};
    }).sort((a,b) => a.screen.depth - b.screen.depth);
    for (const p of points) {
      ctx.save(); ctx.translate(p.ground.x, p.ground.y);
      ctx.fillStyle = '#06141e99'; ctx.beginPath(); ctx.ellipse(0,0,Math.max(5,p.screen.scale*3),Math.max(2,p.screen.scale*1.15),0,0,Math.PI*2); ctx.fill(); ctx.restore();
      ctx.setLineDash([3,4]); line(p.ground,p.screen,'#67d9cb60'); ctx.setLineDash([]);
    }
    for (const p of points) marker(p.screen,p.i);
  }

  function signal(t) { return 84 + Math.sin(t * .62) * 2.4 + Math.sin(t * 1.37) * .7; }

  function drawChart() {
    const rect = chart.getBoundingClientRect(), w = rect.width, h = rect.height;
    if (!w || !h) return;
    graph.clearRect(0,0,w,h);
    const left = 34, right = w - 8, top = 12, bottom = h - 20;
    graph.font = '10px Consolas, monospace'; graph.textAlign = 'right';
    for (let i = 0; i < 4; i++) {
      const y = top + (bottom-top) * i / 3;
      graph.strokeStyle = '#294156'; graph.beginPath(); graph.moveTo(left,y); graph.lineTo(right,y); graph.stroke();
      graph.fillStyle = '#8ba6b6'; graph.fillText(String(auto.enabled?90-i*30:90-i*4),left-6,y+3);
    }
    const coords = Array.from({length:100}, (_,i) => {
      const t = state.time - (99-i) * .12;
      const value=auto.enabled?storyPose(Math.max(0,Math.min(storyDuration,t)))[2]*3:signal(t);
      return {x:left+(right-left)*i/99,y:bottom-(auto.enabled?value/90:(value-78)/12)*(bottom-top)};
    });
    const fill = graph.createLinearGradient(0,top,0,bottom);
    fill.addColorStop(0,'#53e1d24a'); fill.addColorStop(1,'#53e1d200');
    graph.beginPath(); graph.moveTo(left,bottom); coords.forEach(p => graph.lineTo(p.x,p.y)); graph.lineTo(right,bottom); graph.closePath(); graph.fillStyle = fill; graph.fill();
    graph.beginPath(); coords.forEach((p,i) => i ? graph.lineTo(p.x,p.y) : graph.moveTo(p.x,p.y));
    graph.strokeStyle = '#53e1d2'; graph.lineWidth = 2; graph.stroke(); graph.lineWidth = 1;
    graph.fillStyle = '#8ba6b6'; graph.textAlign = 'left'; graph.fillText('−12 sn',left,h-4);
    graph.textAlign = 'right'; graph.fillText('Şimdi',right,h-4);
  }

  function clock(t) {
    const seconds = Math.floor(t);
    return `${String(Math.floor(seconds / 60)).padStart(2,'0')}:${String(seconds % 60).padStart(2,'0')}`;
  }

  function log(message) {
    const item = document.createElement('li'), time = document.createElement('time');
    time.textContent = clock(state.time); item.append(time, document.createTextNode(message));
    $('events').prepend(item);
    while ($('events').children.length > 4) $('events').lastElementChild.remove();
  }

  function updateUI() {
    const altitude=auto.enabled?storyPose(auto.time)[2]*3:signal(state.time);
    const moving=auto.enabled && ((auto.time>3&&auto.time<8)||(auto.time>11&&auto.time<17)||(auto.time>20&&auto.time<26)||(auto.time>29&&auto.time<35));
    const speed=auto.enabled?(moving?12.4:0):12.4+Math.sin(state.time*.45)*.4;
    $('altitude').innerHTML = `${altitude.toFixed(0)} <small>m</small>`;
    $('velocity').innerHTML = `${speed.toFixed(1)} <small>m/s</small>`;
    $('elapsed').textContent = clock(state.time);
    $('play-state').classList.toggle('paused', !state.playing);
    $('play-state').innerHTML = `<i></i> ${state.playing ? 'Oynatılıyor' : 'Duraklatıldı'}`;
    $('toggle').innerHTML = state.playing ? 'Ⅱ <span>Duraklat</span>' : '▶ <span>Oynat</span>';
    $('scene-label').textContent = auto.enabled ? `AUTO / ${count}` : `${({vee:'V',line:'LINE',ring:'RING'})[state.preset]} / ${count}`;
    scene.parentElement.classList.toggle('auto-on',auto.enabled);
    if (auto.enabled) $('scene-hint').textContent='Otomatik görev gösterimi';
    const percent = task ? Math.round(Math.min(1,task.elapsed/clipDuration)*100) : 0;
    $('task-progress').setAttribute('aria-valuenow',String(percent));
    $('task-progress').firstElementChild.style.width = `${percent}%`;
  }

  function render() { drawScene(); drawChart(); updateUI(); }
  function frame(now) {
    if (!last) last = now;
    const dt = Math.min((now-last)/1000,.05); last = now;
    if (state.playing && !document.hidden) {
      state.time += dt * state.speed;
      if (auto.enabled) {
        auto.time=Math.min(storyDuration,auto.time+dt*state.speed);
        updateStory();
        if(auto.time>=storyDuration){auto.finished=true;state.playing=false;updateUI();}
      }
      if (manual.enabled) updateManual(dt);
      if (task && !task.complete) {
        task.elapsed = Math.min(clipDuration,task.elapsed+dt*state.speed);
        if (task.elapsed >= clipDuration) {
          task.complete = true;
          $('task-status').textContent = 'Klip tamamlandı';
          log(`S-${String(task.unit+1).padStart(2,'0')} görev klibi tamamlandı`);
        }
      }
    }
    drawScene();
    if (now-uiTick > 250) { drawChart(); updateUI(); if (manual.enabled) updateManualUI(); uiTick = now; }
    requestAnimationFrame(frame);
  }

  $('toggle').addEventListener('click', () => {
    if(auto.enabled && auto.finished){startStory();log('Otomatik gösterim yeniden başlatıldı');return;}
    state.playing = !state.playing;
    if (task && !task.complete) $('task-status').textContent = state.playing ? 'Klip oynatılıyor' : 'Klip duraklatıldı';
    updateUI(); log(state.playing ? 'Oynatma başlatıldı' : 'Sahne duraklatıldı');
  });
  $('restart').addEventListener('click', () => {
    if(auto.enabled){startStory();log('Otomatik gösterim yeniden başlatıldı');return;}
    state.time = 0; state.playing = true;
    if (task) { task.elapsed = 0; task.complete = false; $('task-status').textContent = 'Klip oynatılıyor'; }
    render(); log('Sahne baştan başlatıldı');
  });
  $('speed').addEventListener('change', e => { state.speed = Number(e.target.value); log(`Oynatma hızı ${state.speed}×`); });
  presets.forEach(button => button.addEventListener('click', () => {
    stopStory();
    state.preset = button.dataset.preset;
    presets.forEach(b => b.setAttribute('aria-pressed', String(b === button)));
    render(); log(`${button.textContent.trim()} seçildi`);
  }));
  $('reset-view').addEventListener('click', () => { state.yaw = .68; state.pitch = .67; drawScene(); log('Görüş sıfırlandı'); });
  for (let i=0;i<count;i++) {
    const option = document.createElement('option');
    option.value = String(i); option.textContent = `S-${String(i+1).padStart(2,'0')}`;
    $('task-unit').append(option);
    const manualOption=document.createElement('option');
    manualOption.value=String(i); manualOption.textContent=option.textContent; $('manual-unit').append(manualOption);
  }
  $('manual-toggle').addEventListener('click', () => {
    setManual(!manual.enabled); log(manual.enabled?'Klavye modu açıldı':'Klavye modu kapatıldı'); render();
  });
  $('auto-replay').addEventListener('click', () => {startStory();log('Otomatik gösterim başlatıldı');});
  $('manual-unit').addEventListener('change', e => {
    manual.unit=Number(e.target.value); state.selected=manual.unit; manual.charge=0; drawScene(); updateManualUI();
  });
  $('manual-reset').addEventListener('click', () => {
    manual.x=-45; manual.z=38; manual.step=0; manual.charge=0; manual.keys.clear(); manual.touch.clear();
    updateManualUI(); drawScene(); log('QR görevleri sıfırlandı');
  });
  const keyMap={w:'w',a:'a',s:'s',d:'d',arrowup:'w',arrowleft:'a',arrowdown:'s',arrowright:'d'};
  window.addEventListener('keydown', e => {
    const key=keyMap[e.key.toLowerCase()];
    if (!manual.enabled || !key || ['INPUT','SELECT','TEXTAREA'].includes(e.target?.tagName) || e.target?.isContentEditable) return;
    e.preventDefault(); manual.keys.add(key);
  });
  window.addEventListener('keyup', e => { const key=keyMap[e.key.toLowerCase()]; if (key) manual.keys.delete(key); });
  window.addEventListener('blur', () => { manual.keys.clear(); manual.touch.clear(); });
  document.querySelectorAll('[data-key]').forEach(button => {
    const key=button.dataset.key;
    button.addEventListener('pointerdown', e => { e.preventDefault(); button.setPointerCapture(e.pointerId); manual.touch.add(key); });
    const release=()=>manual.touch.delete(key);
    button.addEventListener('pointerup',release); button.addEventListener('pointercancel',release); button.addEventListener('lostpointercapture',release);
  });
  $('task-unit').addEventListener('change', e => { state.selected = Number(e.target.value); drawScene(); });
  $('task-start').addEventListener('click', () => {
    if (manual.enabled) setManual(false);
    stopStory();
    state.selected = Number($('task-unit').value);
    task = {unit:state.selected,clip:$('task-clip').value,elapsed:0,complete:false};
    state.playing = true;
    $('task-status').textContent = 'Klip oynatılıyor';
    log(`S-${String(task.unit+1).padStart(2,'0')} görev klibi başlatıldı`); render();
  });
  $('task-clear').addEventListener('click', () => {
    task = null; $('task-status').textContent = 'Klip bekleniyor';
    log('Görev klibi sıfırlandı'); render();
  });
  scene.addEventListener('pointerdown', e => {
    if(auto.enabled)return;
    drag = {x:e.clientX,y:e.clientY,startX:e.clientX,startY:e.clientY};
    scene.setPointerCapture(e.pointerId); scene.classList.add('dragging');
  });
  scene.addEventListener('pointermove', e => {
    if (!drag) return;
    state.yaw += (e.clientX-drag.x)*.008;
    state.pitch = Math.max(.35,Math.min(1.15,state.pitch+(e.clientY-drag.y)*.005));
    drag.x = e.clientX; drag.y = e.clientY; drawScene();
  });
  function endDrag(e) {
    if (!drag) return;
    if (e.type === 'pointerup' && Math.hypot(e.clientX-drag.startX,e.clientY-drag.startY)<5) {
      const rect = scene.getBoundingClientRect();
      const x = e.clientX-rect.left, y = e.clientY-rect.top;
      const nearest = [...points].sort((a,b) => Math.hypot(a.screen.x-x,a.screen.y-y)-Math.hypot(b.screen.x-x,b.screen.y-y))[0];
      if (nearest && Math.hypot(nearest.screen.x-x,nearest.screen.y-y)<24) {
        state.selected = nearest.i; $('task-unit').value = String(nearest.i);
        if (manual.enabled) { manual.unit=nearest.i; $('manual-unit').value=String(nearest.i); manual.charge=0; updateManualUI(); }
        log(`S-${String(nearest.i+1).padStart(2,'0')} seçildi`); drawScene();
      }
    }
    drag = null; scene.classList.remove('dragging');
  }
  scene.addEventListener('pointerup',endDrag); scene.addEventListener('pointercancel',endDrag);
  prepareCodes(); updateManualUI(); updateStory();
  log('Sanal sahne hazır'); log('Otomatik gösterim yüklendi');
  window.addEventListener('resize',resize); resize(); requestAnimationFrame(frame);
})();
