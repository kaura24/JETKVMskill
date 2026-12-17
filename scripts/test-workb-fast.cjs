const assert=require('node:assert/strict'),{create,encode}=require('./workb-fast.cjs');
(async()=>{assert.equal(encode('가나다'),'rkskek');assert.throws(()=>encode('가\n'));
for(const mode of ['ok','chat','note','pointer','duplicate','typing','receipt','wrongTitle','notice','uncertain','claim']){
 const req={mode:['chat','note'].includes(mode)?mode:'both',id:'test',approved:true,recipient:'가나',chat:'라마',note:'가나다'};
 let frame=0,checked=false;const counts={},claims=[];
 const run=create({points:new Proxy({},{get:()=>[10,10]}),ready:async()=>true,align:async()=>{},call:async()=>{},claim:async(_,k)=>{claims.push(k);return mode!=='claim'},read:async stage=>{
 const i=counts[stage]=(counts[stage]||0)+1;
 const value={employee:req.recipient,message:req.chat,title:req.note,recipient:req.recipient,body:req.note}[stage];
 if(stage==='confirm')checked=true;
 return {stage,workb:true,layout:true,blocked:false,frame:++frame,target:stage,hit:true,unique:mode!=='pointer',focus:stage,korean:true,value:i===(stage==='message'?2:4)&&mode!=='typing'?value:'',recipient:req.recipient,count:mode==='duplicate'?2:1,personal:true,newOutgoing:mode!=='receipt',sent:true,body:stage==='chatSent'?req.chat:req.note,title:mode==='wrongTitle'?'':req.note,attachments:0,selected:true,standardNotice:mode!=='notice',privacyChecked:true,checked,linked:true,successDialog:mode!=='uncertain'};
 }});const result=await run(req);assert.equal(result.phase==='done',['ok','chat','note'].includes(mode),JSON.stringify(result));assert.equal(claims.includes('note'),['ok','uncertain','note'].includes(mode));if(mode==='note')assert.deepEqual(claims,['note']);if(mode==='chat')assert.deepEqual(claims,['chat']);if(['ok','chat','note'].includes(mode)||mode==='uncertain')await assert.rejects(run(req));}
 console.log('PASS: 11 flow scenarios + Korean mapping and invalid input');})();
