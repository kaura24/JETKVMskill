'use strict';
// No transport or credentials are embedded. Supply an authenticated MCP adapter.
function createAligner({page, report, ready, width, height, video='video', timeout=1200}) {
  if (!page || typeof report!=='function' || typeof ready!=='function' || ![width,height].every(n=>Number.isInteger(n)&&n>0)) throw Error('missing session');
  const element=page.locator(video);
  const check=async()=>{ if(await ready()!==true) throw Error('session or control changed'); };
  const valid=rect=>Array.isArray(rect)&&rect.length===4&&rect.every(Number.isInteger)&&rect[0]>=0&&rect[1]>=0&&rect[2]<=width&&rect[3]<=height&&rect[2]-rect[0]>=9&&rect[3]-rect[1]>=9;
  // Sample only live HDMI frames. Keep raw data inside this page for one move.
  const observe=(op,data={})=>element.evaluate(async(v,{op,w,h,timeout,data})=>{
    const live=()=>v.isConnected && v.videoWidth===w && v.videoHeight===h && v.readyState>=2 && !v.paused;
    const frame=()=>v.getVideoPlaybackQuality().totalVideoFrames;
    if(!live())throw Error('inactive or resized video');
    const get=(x=0,y=0,width=w,height=h)=>{
      const c=document.createElement('canvas'); c.width=width;c.height=height;
      const ctx=c.getContext('2d',{willReadFrequently:true});ctx.drawImage(v,x,y,width,height,0,0,width,height);
      return ctx.getImageData(0,0,width,height).data;
    };
    if(op==='patch'){
      const [x,y,r,b]=data.rect, a=get(x,y,r-x,b-y);
      // Binary text silhouette + background colour signature, never send the image.
      let fg='',ink=0,base=[0,0,0],n=0;
      for(let i=0;i<a.length;i+=4){const white=a[i]+a[i+1]+a[i+2]>465;fg+=white?'1':'0';if(white)ink++;else{n++;for(let j=0;j<3;j++)base[j]+=a[i+j]}}
      return {fg,ink,base:base.map(ch=>Math.round(ch/Math.max(1,n)))};
    }
    const slot=Symbol.for('jetkvm-pointer-verify.motion');
    if(op==='drop'){delete v[slot];return;}
    if(op==='before'){v[slot]={a:get(),frame:frame(),stream:v.srcObject};return;}
    const prev=v[slot];delete v[slot];if(!prev||prev.stream!==v.srcObject)throw Error('stream changed');
    const start=performance.now(), f=frame();
    while(frame()<f+data.frames&&performance.now()-start<timeout)await new Promise(r=>setTimeout(r,12));
    if(!live()||v.srcObject!==prev.stream||frame()<f+data.frames||frame()<=prev.frame)throw Error('no fresh frames');
    const b=get(),a=prev.a,groups=[];let changed=0;
    for(let y=0;y<h;y++) for(let x=0;x<w;x++){
      const i=4*(y*w+x)+1,delta=b[i]-a[i]; if(Math.abs(delta)<66)continue;
      if(++changed>12000||groups.length>160)throw Error('scene changed');
      let p=groups.find(g=>x>=g.x-3&&x<=g.r+3&&y<=g.b+3);
      if(!p){p={x,y,r:x,b:y,count:0,dark:0};groups.push(p)}
      p.x=Math.min(p.x,x);p.r=Math.max(p.r,x);p.b=y;p.count++;if(delta<0)p.dark++;
    }
    return groups.filter(p=>p.r-p.x>=6&&p.r-p.x<=26&&p.b-p.y>=11&&p.b-p.y<=31&&p.count>=46&&p.count<=395);
  },{op,w:width,h:height,timeout,data});
  let busy=false;
  async function move(dx,dy,frames=7){
    if(![dx,dy].every(d=>Number.isInteger(d)&&Math.abs(d)<=127)||!(dx||dy)||!Number.isInteger(frames)||frames<2||frames>30)throw Error('unsafe motion');
    if(busy)throw Error('motion in progress');busy=true;
    try{
      await check();await observe('before');
      await report(dx,dy,0);
      const groups=await observe('after',{frames});
      return groups;
    }finally{busy=false;await observe('drop').catch(()=>{});}
  }
  // A coloured button must match both a previously read label and its fill.
  async function learnButton(rect,label){
    if(!valid(rect)||!label?.trim()||(rect[2]-rect[0])*(rect[3]-rect[1])>12000)throw Error('invalid patch');
    const s=await observe('patch',{rect});
    if(s.ink<18||s.ink>s.fg.length*0.48)throw Error('label not visible');
    return {rect:[...rect],label,...s};
  }
  async function matches(reference,label){
    if(!reference||reference.label!==label||!valid(reference.rect))return false;
    const s=await observe('patch',{rect:reference.rect});
    if(s.base.some((v,i)=>Math.abs(v-reference.base[i])>15))return false;
    let same=0;for(let i=0;i<s.fg.length;i++)if(reference.fg[i]==='1'&&s.fg[i]==='1')same++;
    return 2*same/(reference.ink+s.ink)>=0.86;
  }
  async function align(rect,{maxMoves=10,gain=2.45,frames=7}={}){
    if(!valid(rect)||!Number.isInteger(maxMoves)||maxMoves<2||maxMoves>18||!Number.isFinite(gain)||gain<0.5||gain>5)throw Error('invalid geometry');
    const [l,t,r,b]=rect,cx=(l+r)/2,cy=(t+b)/2;
    let p,dx=24,dy=-1;const started=Date.now();
    for(let i=1;i<=maxMoves;i++){
      const groups=await move(dx,dy,frames);
      const candidates=groups.filter(q=>q.dark>=40&&q.dark/q.count>0.41);
      if(candidates.length!==1)throw Error('pointer ambiguous: re-anchor without clicking');
      const q=candidates[0];
      if(p){const ex=q.x-p.x,ey=q.y-p.y;
        if(ex*dx+ey*dy<=0||Math.hypot(ex-dx*gain,ey-dy*gain)>Math.max(20,Math.hypot(dx,dy)*1.3))throw Error('unexpected pointer movement');
      }else if(!groups.some(g=>g.dark<g.count/2&&g.x<q.x-7&&Math.abs(g.y-q.y)<13))throw Error('missing move origin');
      p=q;
      if(p.x>=l+4&&p.x<r-4&&p.y>=t+4&&p.y<b-4)return {x:p.x,y:p.y,moves:i,ms:Date.now()-started};
      const step=d=>Math.max(-116,Math.min(116,Math.round(d/(Math.abs(d)>30?gain:1.6))));
      dx=step(cx-p.x);dy=step(cy-p.y);
    }
    throw Error('alignment budget exhausted');
  }
  // No API call above clicks. Keep pointer proof and consent in this one operation.
  async function clickOnce(rect,validate,options){
    if(typeof validate!=='function')throw Error('missing target verifier');
    const p=await align(rect,options),now=Date.now();
    await check();if(await validate({...p})!==true||Date.now()-now>400)throw Error('stale or unverified target');
    try{await report(0,0,1)}finally{await report(0,0,0)}
    return {...p,submitted:true};
  }
  return {move,align,learnButton,matches,clickOnce};
}
module.exports=createAligner;
