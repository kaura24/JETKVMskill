'use strict';
const assert=require('node:assert/strict');
const build=require('./fast-search.cjs'), makeAlign=require('./align.cjs');
const rect=[210,100,260,125], number='0012345';
const params={number,screen:'sample',mode:'original',button:{label:'Search',rect},rect,route:'query'};
let passed=0;
async function run(change={},request={},outcome='found',fail=false){
  let clicks=0,typed=0,frame=0,t=0;
  const reader=async()=>({frame:++frame,screen:'sample',field:'search',mode:'original',focused:true,clear:true,
    label:'Search',enabled:true,hit:true,text:typed?number:request.previous||'',selectedAll:true,
    linked:true,outcome:'found',active:true,resultCode:'00-12-345',title:'Example',
    row:{unique:true,title:'Example',code:'345',rect,highlighted:true},...change});
  const fn=build({read:reader,ready:async()=>true,now:()=>t,delay:ms=>t+=ms,sendKey:async()=>{},
    type:async n=>{assert.equal(n,number);typed++},aligner:{matches:async()=>true,clickOnce:async(r,verify)=>{assert.equal(await verify(),true);clicks++;return {submitted:true}}}});
  const q={...params,...request};
  if(fail){await assert.rejects(fn(q));assert.equal(clicks,0)}else{assert.equal((await fn(q)).outcome,outcome);assert.equal(clicks,1)}
  assert.ok(typed<=1);await assert.rejects(fn(q));passed++;
}
async function main(){
  await run();await run({}, {route:'magnifier'});await run({}, {route:'row',title:'Example'},'opened');await run({}, {previous:'0000000'});
  for(const outcome of ['denied','none','error'])await run({outcome},{},outcome);
  for(const x of [{linked:false},{busy:true},{resultCode:'12345'},{active:false}])await run(x,{},'unverified');
  for(const x of [{screen:'other'},{text:'12345'},{mode:'modified'},{focused:false},{frame:1},{enabled:false},{hit:false},{label:'Delete'},{clear:false},{field:'detail'}])await run(x,{},null,true);
  await run({selectedAll:false},{previous:'0000000'},null,true);await run({row:{unique:false}},{route:'row',title:'Example'},null,true);
  await run({},{rect:[12,10,40,20]},null,true);
  const tx=[],groups=[{x:193,y:112,dark:1,count:90},{x:231,y:111,dark:80,count:91}];
  const page={locator:()=>({evaluate:async(_fn,data)=>data.op==='after'?groups:undefined})};
  const a=makeAlign({page,width:400,height:300,ready:async()=>true,report:async(x,y,b)=>{tx.push([x,y,b]);if(b)throw Error('lost reply')}});
  await assert.rejects(a.clickOnce(rect,async()=>false),/unverified/);assert.ok(tx.every(t=>t[2]===0));passed++;
  await assert.rejects(a.clickOnce(rect,async()=>true),/lost reply/);assert.deepEqual(tx.slice(-2),[[0,0,1],[0,0,0]]);passed++;
  groups.push({x:180,y:191,dark:80,count:90});await assert.rejects(a.align(rect),/ambiguous/);passed++;
  console.log(`PASS: ${passed} fast-path, template intent and button safety cases`);
}
main().catch(e=>{console.error(e);process.exitCode=1});
