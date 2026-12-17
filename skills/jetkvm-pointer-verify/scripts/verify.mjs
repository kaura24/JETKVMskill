// Offline evidence checker. Nothing here sends input or contacts a device.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const object = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const label = v => typeof v === 'string' && v.trim().length > 0;
const int = Number.isSafeInteger;
const later = (a, b) => int(a) && int(b) && a > b && b >= 0;
const all = (obj, ...fields) => fields.every(f => obj?.[f] === true);
const ALLOWED = ['found', 'none', 'denied', 'error'];
const ROUTES = ['magnifier', 'enter', 'row'];
const numericCode = s => typeof s === 'string' && /^(?:\d{7}|\d{2}-\d{2}-\d{3})$/.test(s) ? s.replaceAll('-','') : null;
const EVENTS = ['point', 'click', 'focus', 'value', 'icon', 'submit', 'result'];
const stop = failed => ({ next: 'stop', failed });

function pointer(p, video, after, target) {
  if (!object(p) || p.target !== target || p.space !== 'source' || !all(p, 'tracked', 'clear')) return false;
  if (!['hand', 'arrow', 'ibeam'].includes(p.kind) || (target !== 'search' && p.kind === 'ibeam')) return false;
  if (!later(p.moved, after) || !later(p.frame, p.moved)) return false;
  if (!Array.isArray(p.rect) || p.rect.length !== 4) return false;
  const [l,t,r,b] = p.rect;
  return [l,t,r,b,p.x,p.y].every(int) && l >= 0 && t >= 0 && r <= video.width && b <= video.height &&
    l + 3 <= p.x && p.x < r - 3 && t + 3 <= p.y && p.y < b - 3;
}

function click(c, frame) {
  return object(c) && c.dx === 0 && c.dy === 0 && c.button === 'left' && c.released === true &&
    later(c.down, frame) && later(c.up, c.down);
}

// Presence of a later event with missing earlier evidence is never a replay request.
export function check(e) {
  if (!object(e) || !object(e.bus) || !object(e.video)) return stop('schema');
  const { bus, video, route, want } = e;
  if (!ROUTES.includes(route) || e.requested !== true || !label(want)) return stop('intent');
  if (!label(bus.expected) || bus.expected !== bus.device || bus.local !== true) return stop('lan');
  if (!['mcp','web-rpc'].includes(bus.path) || !all(bus,'authenticated','uncontested')) return stop('session');
  const required = bus.path === 'mcp' ? ['call_method','relMouseReport','type_text'] : ['relMouseReport','keyboardReport'];
  if (bus.path === 'mcp' && route === 'enter') required.push('press_key');
  if (!Array.isArray(bus.methods) || !required.every(m => bus.methods.includes(m))) return stop('methods');
  if (!all(bus,'configured','relative','keyboard','ok')) return stop('usb');
  if (!all(video,'physical','sameEpoch','app') || !later(video.frame, video.previous) ||
      ![video.width,video.height].every(n => int(n) && n > 0)) return stop('video');
  const sequence = EVENTS.flatMap(k => k !== 'icon' ? [k] : route === 'enter' ? [] : [route === 'row' ? 'row' : 'icon']);
  if ((route !== 'magnifier' && 'icon' in e) || (route !== 'row' && 'row' in e)) return stop('mixed-route');
  if (route === 'row' && (!label(e.title) || numericCode(want) !== want)) return stop('row-intent');
  const gap = sequence.findIndex(k => !(k in e));
  if (gap >= 0 && sequence.slice(gap + 1).some(k => k in e)) return stop('gap');
  if (!('point' in e)) return {next:'locate-field'};
  const opening = e.point?.target === 'search-menu';
  if (!pointer(e.point,video,video.frame,opening ? 'search-menu' : 'search')) return stop('pointer');
  if (!('click' in e)) return {next:'click-field'};
  if (!click(e.click,e.point.frame)) return stop('button');
  if (!('focus' in e)) return {next:'observe-focus'};
  if (!object(e.focus) || !later(e.focus.frame,e.click.up) || e.focus.field !== 'search' ||
      !all(e.focus,'caret','empty')) return stop('focus');
  if (!('value' in e)) return {next:'type'};
  if (!object(e.value) || !later(e.value.typed,e.focus.frame) || !later(e.value.frame,e.value.typed) ||
      e.value.field !== 'search' || e.value.seen !== want) return stop('value');
  let anchor = e.value.frame;
  if (route === 'magnifier') {
    if (!('icon' in e)) return {next:'locate-icon'};
    if (!pointer(e.icon,video,anchor,'magnifier') || e.icon.seen !== want) return stop('icon');
    anchor = e.icon.frame;
  } else if (route === 'row') {
    if (!('row' in e)) return {next:'locate-row'};
    const row=e.row;
    if (!pointer(row,video,anchor,'row') || !all(row,'unique','highlighted') || row.seen !== want ||
        row.title !== e.title || !(row.code === want.slice(-3) || numericCode(row.code) === want)) return stop('row');
    anchor = row.frame;
  } else if (e.value.focused !== true) return stop('lost-focus');
  if (!('submit' in e)) return {next:route === 'magnifier' ? 'click-icon' : route === 'row' ? 'click-row' : 'press-enter'};
  if (!object(e.submit) || e.submit.via !== route || e.submit.count !== 1) return stop('route');
  if (route !== 'enter') {
    if (!click(e.submit,anchor) || 'key' in e.submit) return stop('pointer-click');
  } else if (e.submit.key !== 'enter' || !later(e.submit.down,anchor) || !later(e.submit.up,e.submit.down) ||
             e.submit.released !== true || 'button' in e.submit) return stop('enter');
  if (!('result' in e)) return {next:'observe-result'};
  if (!object(e.result) || !later(e.result.frame,e.submit.up) || e.result.linked !== true ||
      !ALLOWED.includes(e.result.outcome)) return stop('result');
  if (route === 'row' && e.result.outcome === 'found') {
    if (e.result.active !== true || e.result.title !== e.title || numericCode(e.result.code) !== want) return stop('screen');
    return {next:'opened'};
  }
  return {next:e.result.outcome};
}

// Event sequence numbers only. No identifiers or measurements from a live session.
export function example(route='magnifier') {
  if (!ROUTES.includes(route)) throw Error('unknown route');
  const want = '0012345';
  const point = {target:'search',space:'source',tracked:true,clear:true,kind:'ibeam',
    moved:3,frame:4,rect:[50,50,300,100],x:150,y:71};
  const click = {dx:0,dy:0,button:'left',down:5,up:6,released:true};
  return {
    route, requested:true, want,
    bus:{expected:'demo',device:'demo',local:true,path:'mcp',authenticated:true,uncontested:true,
      methods:['call_method','relMouseReport','type_text','press_key'],configured:true,relative:true,keyboard:true,ok:true},
    video:{width:1280,height:720,previous:1,frame:2,physical:true,sameEpoch:true,app:true},
    point, click, focus:{frame:7,field:'search',caret:true,empty:true},
    value:{typed:8,frame:9,field:'search',seen:want,focused:true},
    ...(route === 'row' ? {
      title:'Sample report',point:{...point,target:'search-menu',kind:'hand'},
      row:{...point,kind:'hand',target:'row',rect:[55,110,350,144],x:129,y:124,moved:10,frame:11,
        seen:want,unique:true,highlighted:true,code:'345',title:'Sample report'},
      submit:{...click,via:route,count:1,down:12,up:13}
    } : route === 'magnifier' ? {
      icon:{...point,kind:'hand',target:'magnifier',rect:[305,50,350,100],x:325,moved:10,frame:11,seen:want},
      submit:{...click,via:route,count:1,down:12,up:13}
    } : {submit:{via:route,key:'enter',count:1,down:10,up:11,released:true}}),
    result:route === 'row' ? {frame:14,linked:true,outcome:'found',active:true,code:'00-12-345',title:'Sample report'} :
      {frame:14,linked:true,outcome:'denied'}
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [flag,arg] = process.argv.slice(2);
  if (flag === '--test') {
    const { run } = await import('./counterexamples.mjs');
    run(check,example);
  } else if (flag === '--example' && ROUTES.includes(arg)) {
    console.log(JSON.stringify(example(arg),null,2));
  } else if (!flag) {
    try {
      const verdict = check(JSON.parse(readFileSync(0,'utf8')));
      console.log(JSON.stringify(verdict));
      if (verdict.next === 'stop') process.exitCode = 1;
    } catch {
      console.error('Invalid evidence JSON'); process.exitCode = 2;
    }
  } else {
    console.error('Usage: node scripts/verify.mjs [--test | --example magnifier|enter|row]'); process.exitCode = 2;
  }
}
