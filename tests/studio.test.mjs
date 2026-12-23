import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

function studio(reduced = false) {
  const gradient = {addColorStop(){}};
  const context = new Proxy({createLinearGradient:()=>gradient,createRadialGradient:()=>gradient,
    measureText:text=>({width:text.length*6}),setTransform(){}}, {
    get:(obj,key)=>key in obj ? obj[key] : ()=>{}, set:(obj,key,value)=>(obj[key]=value,true)
  });
  function element(id) {
    const handlers = {};
    return {id, dataset:{}, children:[], attributes:{}, innerHTML:'', textContent:'', style:{},
      firstElementChild:{style:{}}, value:id==='task-clip'?'ab':'0',
      classList:{add(){},remove(){},toggle(){}},
      addEventListener(type,fn){handlers[type]=fn;},
      dispatch(type,event={}){handlers[type]?.({type,target:this,...event});},
      setAttribute(key,value){this.attributes[key]=value;},
      getContext(){return context;}, getBoundingClientRect(){return {width:800,height:400,left:0,top:0};},
      setPointerCapture(){}, focus(){}, scrollIntoView(){}, parentElement:{classList:{toggle(){}}}, append(...items){this.children.push(...items);},
      prepend(item){this.children.unshift(item);}, remove(){},
      get lastElementChild(){return {remove:()=>this.children.pop()};}
    };
  }
  const elements = new Map();
  const get = id => {if(!elements.has(id)) elements.set(id,element(id)); return elements.get(id);};
  const presets = ['vee','line','ring'].map(p => {
    const el=element(p); el.dataset.preset=p; el.textContent=p; return el;
  });
  const document = {getElementById:get,querySelectorAll:selector=>selector==='[data-preset]'?presets:[],querySelector:()=>get('direction-pad'),hidden:false,
    createElement:tag=>element(tag),createTextNode:text=>({text})};
  const handlers={};
  const window = {devicePixelRatio:1,matchMedia:()=>({matches:reduced}),addEventListener(type,fn){handlers[type]=fn;}};
  runInNewContext(readFileSync(new URL('../qr-markers.js',import.meta.url),'utf8'),{window});
  let frame;
  runInNewContext(readFileSync(new URL('../app.js',import.meta.url),'utf8'),
    {document,window,requestAnimationFrame:fn=>{frame=fn;}});
  return {get,presets,frame:now=>frame(now),key:(type,key)=>handlers[type]?.({key,target:{tagName:'CANVAS'},preventDefault(){}})};
}

test('playback and preset controls update the studio', () => {
  const {get,presets,frame}=studio();
  assert.match(get('play-state').innerHTML,/Oynatılıyor/);
  get('toggle').dispatch('click');
  assert.match(get('play-state').innerHTML,/Duraklatıldı/);
  presets[2].dispatch('click');
  assert.equal(presets[2].attributes['aria-pressed'],'true');
  assert.equal(presets[0].attributes['aria-pressed'],'false');
  assert.match(get('scene-label').textContent,/RING/);
  get('restart').dispatch('click');
  assert.match(get('play-state').innerHTML,/Oynatılıyor/);
  frame(100); frame(150);
});

test('reduced motion starts paused and speed changes are logged', () => {
  const {get}=studio(true);
  assert.match(get('play-state').innerHTML,/Duraklatıldı/);
  get('speed').dispatch('change',{target:{value:'2'}});
  assert.ok(get('events').children.length>=3);
});

test('a visual task clip can be started and cleared', () => {
  const {get,frame}=studio();
  get('task-unit').value='3';
  get('task-start').dispatch('click');
  assert.equal(get('task-status').textContent,'Klip oynatılıyor');
  frame(100); frame(150);
  get('task-clear').dispatch('click');
  assert.equal(get('task-status').textContent,'Klip bekleniyor');
  assert.equal(get('task-progress').attributes['aria-valuenow'],'0');
});

test('keyboard mode advances a simulated QR task after a dwell', () => {
  const {get,frame,key}=studio();
  get('manual-toggle').dispatch('click');
  key('keydown','w'); key('keydown','d');
  for(let t=100;t<=2000;t+=50) frame(t);
  key('keyup','w'); key('keyup','d');
  for(let t=2050;t<=3000;t+=50) frame(t);
  assert.match(get('manual-objective').textContent,/Görev 2\/3/);
  get('manual-reset').dispatch('click');
  assert.match(get('manual-objective').textContent,/Görev 1\/3/);
});

test('automatic storyboard completes and can replay', () => {
  const {get,frame}=studio();
  assert.equal(get('scene-label').textContent,'AUTO / 5');
  frame(100);
  for(let t=150;t<=40000;t+=50) frame(t);
  assert.equal(get('auto-stage').textContent,'Gösterim tamamlandı');
  assert.equal(get('auto-progress').attributes['aria-valuenow'],'100');
  assert.match(get('play-state').innerHTML,/Duraklatıldı/);
  get('auto-replay').dispatch('click');
  assert.equal(get('auto-stage').textContent,'Üsten kalkış');
  assert.equal(get('auto-progress').attributes['aria-valuenow'],'0');
});
