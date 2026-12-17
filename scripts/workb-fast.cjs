'use strict';
// Local WorkB profile. No secrets, contacts, message history or screenshots.
// Coordinates are supplied by a locally verified host profile.
function encode(text){
 if(typeof text!=='string'||!text.trim()||text.length>200)throw Error('short Korean text required');
 return [...text].map(c=>{if(c===' ')return c;const n=c.charCodeAt(0)-44032;if(n<0||n>11171)throw Error('unsupported character');return 'rRseEfaqQtTdwWczxvg'[Math.floor(n/588)]+['k','o','i','O','j','p','u','P','h','hk','ho','hl','y','n','nj','np','nl','b','m','ml','l'][Math.floor(n/28)%21]+['','r','R','rt','s','sw','sg','e','f','fr','fa','fq','ft','fx','fv','fg','a','q','qt','t','T','d','w','c','z','x','v','g'][n%28]}).join('');
}
function create({call,read,align,ready,claim,points}){
 let busy=false,last=-1;const used=new Set();
 const ok=(v,k)=>{if(v!==true)throw Error('stop: '+k)};
 async function see(stage){const a=await read(stage,last);ok(a?.stage===stage&&Number.isSafeInteger(a.frame)&&a.frame>last&&a.workb===true&&a.layout===true&&a.blocked===false,stage);last=a.frame;return a}
 const key=async(k,m=0)=>{const send=(x,y)=>call('keyboardReport',{keys:[x,0,0,0,0,0],modifier:y});try{await send(k,m)}finally{await send(0,0)}};
 async function type(field,text){const a=await see(field);ok(a.focus===field&&a.value===''&&a.korean===true,field);for(const c of encode(text))await key(c===' '?44:c.toLowerCase().charCodeAt(0)-93,c===' '||c===c.toLowerCase()?0:2);const b=await see(field);ok(b.value===text&&b.focus===field,'typed value');return b}
 async function click(name,verify=()=>true){const p=await see(name);ok(p.target===name&&verify(p),name);await align(name,[...points[name]]);const a=await see(name);ok(a.hit===true&&a.target===name&&verify(a),name);const button=buttons=>call('relMouseReport',{dx:0,dy:0,buttons});try{await button(1)}finally{await button(0)}}
 return async ({id,recipient,chat,note,title=note,approved,mode})=>{
 ok(!busy&&approved===true&&typeof id==='string'&&id.length>0&&!used.has(id),'approval or duplicate');ok(['chat','note','both'].includes(mode),'explicit mode');
 [recipient,...(mode==='note'?[]:[chat]),...(mode==='chat'?[]:[note,title])].forEach(encode);busy=true;const start=Date.now();let phase='prepare';
 const person=a=>a.recipient===recipient&&a.unique===true&&a.count===1;
 const form=a=>person(a)&&a.title===title&&a.body===note&&a.attachments===0;
 try{
 const p=await see('pointer');ok(p.unique===true&&await ready()===true,'pointer/MCP');
 let chatMs=null;
 if(mode!=='note'){
 await click('employee');await type('employee',recipient);await key(40);await click('chat',person);
 const target=await see('conversation');ok(person(target)&&target.personal===true,'chat recipient');
 const draft=await type('message',chat);ok(person(draft)&&draft.personal===true,'chat draft');
 ok(await claim(id,'chat')===true,'already started');used.add(id);phase='chat-unverified';await key(40);
 const sent=await see('chatSent');ok(person(sent)&&sent.newOutgoing===true&&sent.body===chat&&sent.sent===true,'chat receipt');chatMs=Date.now()-start;phase='chat-sent';
 if(mode==='chat')return {phase:'done',chatMs,totalMs:chatMs};
 }
 await click('notes');await click('compose');await click('title');await type('title',title);await click('recipient');await type('recipient',recipient);
 const match=await see('match');ok(person(match)&&match.selected===true,'recipient');await key(40);
 await click('body',person);await type('body',note);await click('send',form);
 const safe=a=>form(a)&&a.standardNotice===true&&a.privacyChecked===true;
 await click('check',a=>safe(a)&&a.checked===false);
 ok(await claim(id,'note')===true,'note duplicate');used.add(id);phase='note-unverified';await click('confirm',a=>safe(a)&&a.checked===true);
 const result=await see('noteSent');ok(result.linked===true&&result.successDialog===true&&result.sent===true,'note receipt');return {phase:'done',chatMs,totalMs:Date.now()-start};
 }catch(e){return {phase,reason:String(e.message).startsWith('stop:')?e.message:'MCP or reader stopped',totalMs:Date.now()-start}}finally{busy=false}
 };
}
module.exports={create,encode};
