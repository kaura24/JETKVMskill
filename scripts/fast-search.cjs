'use strict';
// Single-use state machine. A reader must be provided by the host; no guessing text from colour.
module.exports = function build({aligner, read, sendKey, type, ready, delay, now=Date.now}) {
  const ensure=(ok,reason)=>{if(ok!==true)throw Error(reason)};
  const present=s=>typeof s==='string' && s.trim().length>0;
  const same=(v,q)=>typeof v==='string' && /^\d+(?:-\d+)*$/.test(v) && v.replaceAll('-','')===q;
  let used=false;
  return async ({number,screen,mode,button,rect,route,previous='',title='',timeout=7000})=>{
    ensure(!used,'single use only'); used=true;
    ensure(typeof number==='string'&&/^\d{1,32}$/.test(number)&&present(screen)&&present(mode),'bad request');
    ensure(['row','query','magnifier'].includes(route),'route');
    ensure(route==='row' ? /^\d{7}$/.test(number)&&present(title) : present(button?.label),'target');
    ensure(previous===''||(typeof previous==='string'&&/^\d+$/.test(previous)&&number!==previous),'replacement');
    ensure(Number.isInteger(timeout)&&timeout>=500&&timeout<=30000,'timeout');
    let last=-1;const start=now();
    async function observe(){
      ensure(await ready(),'not in control');
      const s=await read();ensure(Number.isSafeInteger(s?.frame)&&s.frame>last,'stale frame');last=s.frame;
      ensure(s.screen===screen&&s.mode===mode&&s.clear===true&&s.field==='search','context changed');return s;
    }
    let s=await observe();ensure(s.focused,'focus required');
    if(previous){
      ensure(same(s.text,previous),'wrong old value');
      await sendKey('end');await sendKey('shift+home');s=await observe();
      ensure(s.focused===true&&s.selectedAll===true&&same(s.text,previous),'unverified selection');
    } else ensure(s.text==='','not blank');
    await type(number);
    const checkValue=s=>same(s.text,number)&&s.enabled===true;
    const checkRow=s=>s.row?.unique===true&&s.row.title===title&&
      (s.row.code===number.slice(-3)||same(s.row.code,number))&&s.row.highlighted===true&&
      Array.isArray(s.row.rect)&&s.row.rect.length===4&&s.row.rect.every((x,i)=>x===rect[i]);
    s=await observe();ensure(checkValue(s),'input mismatch');
    if(route!=='row'){
      ensure(button.rect.length===4&&button.rect.every((v,i)=>rect[i]===v),'button moved');
      ensure(s.label===button.label&&await aligner.matches(button,s.label),'wrong button text or colour');
    }else ensure(s.row?.unique===true&&s.row.title===title,'ambiguous result');
    const alignment=await aligner.clickOnce(rect,async()=>{
      const a=await observe();return checkValue(a)&&(route==='row'?checkRow(a):a.label===button.label&&a.hit===true);
    });
    // There is deliberately no retry or acknowledgement of side-effecting dialogs here.
    const end=now()+timeout;
    while(now()<end){
      await delay(100);ensure(await ready(),'control changed after submit');const out=await read();
      if(!Number.isSafeInteger(out?.frame)||out.frame<=last)continue;
      last=out.frame;if(out.busy===true)continue;
      if(out.linked!==true)continue;
      if(['none','denied','error'].includes(out.outcome))return {outcome:out.outcome,ms:now()-start,alignment};
      if(out.outcome==='found'&&same(out.resultCode,number)&&out.active===true&&
         (route!=='row'||out.title===title))return {outcome:route==='row'?'opened':'found',ms:now()-start,alignment};
      break;
    }
    return {outcome:'unverified',submitted:true,ms:now()-start,alignment};
  };
};
