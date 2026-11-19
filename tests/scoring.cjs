const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const html=fs.readFileSync('index.html','utf8');
const src=[...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)].map(x=>x[1]).filter(Boolean)[0];
const ctx={document:{getElementById(){return {innerHTML:''}},title:''},localStorage:{getItem(){return null}},window:{addEventListener(){} }};
vm.createContext(ctx);vm.runInContext(src,ctx);
const q=vm.runInContext('QUESTIONS',ctx),axes=['EI','SN','TF','JP'];
const baseline=JSON.parse(fs.readFileSync('tests/scoring-baseline.json','utf8'));
assert.equal(q.length,80);assert.equal(q.filter(x=>x.kind==='scale').length,72);
assert.equal(new Set(q.map(x=>x.q)).size,80);
q.forEach((x,i)=>assert.deepEqual(JSON.parse(JSON.stringify({axis:x.axis,kind:x.kind,pol:x.pol,chapter:x.chapter,...(x.options?{letters:x.options.map(y=>y[1])}:{})})),baseline[i]));
for(const axis of axes)assert.equal(q.filter(x=>x.axis===axis).length,20);
for(let i=0;i<10;i++)assert.equal(q.filter(x=>x.chapter===i).length,8);
function calc(answers){ctx.answers=answers;return JSON.parse(vm.runInContext('state.answers=answers;JSON.stringify(calcScores())',ctx));}
function oldCalc(answers){const sums=Object.fromEntries(axes.map(a=>[a,0])),scenario={...sums};baseline.forEach((x,i)=>{if(answers[i]===null)return;const v=x.kind==='scale'?(x.pol===x.axis[0]?1:-1)*answers[i]:answers[i]===x.axis[0]?2:-2;sums[x.axis]+=v;if(x.kind==='challenge')scenario[x.axis]+=v;});return {sums,scenario,type:axes.map(a=>sums[a]>0?a[0]:sums[a]<0?a[1]:scenario[a]>=0?a[0]:a[1]).join('')};}
function verify(a){const actual=calc(a),expected=oldCalc(a);assert.equal(actual.type,expected.type);assert.deepEqual(actual.sums,expected.sums);assert.deepEqual(actual.scenario,expected.scenario);}
q.forEach((x,i)=>{for(const value of x.kind==='scale'?[-2,-1,0,1,2]:x.options.map(y=>y[1])){const a=Array(80).fill(null);a[i]=value;verify(a);}});
for(let mask=0;mask<16;mask++){const target=axes.map((a,i)=>a[(mask>>i)&1]).join('');const answers=q.map(x=>{const t=target[axes.indexOf(x.axis)];return x.kind==='scale'?(x.pol===t?2:-2):t;});const result=calc(answers);assert.equal(result.type,target);Object.values(result.sums).forEach(v=>assert.equal(Math.abs(v),40));}
let seed=418;function random(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/2**32;}
for(let i=0;i<2000;i++)verify(q.map(x=>x.kind==='scale'?Math.floor(random()*5)-2:x.axis[Math.floor(random()*2)]));
const neutral=q.map(x=>x.kind==='scale'?0:x.axis[0]);assert.equal(calc(neutral).type,'ESTJ');
for(const axis of axes){const a=q.map(x=>x.kind==='scale'?0:x.axis[0]);const challenges=q.map((x,i)=>[x,i]).filter(([x])=>x.axis===axis&&x.kind==='challenge');a[challenges[1][1]]=axis[1];assert.equal(calc(a).sums[axis],0);assert.equal(calc(a).type[axes.indexOf(axis)],axis[0]);
a[challenges[0][1]]=axis[1];const scale=q.findIndex(x=>x.axis===axis&&x.kind==='scale');a[scale]=q[scale].pol===axis[0]?2:-2;const second=q.findIndex((x,i)=>i!==scale&&x.axis===axis&&x.kind==='scale');a[second]=q[second].pol===axis[0]?2:-2;assert.equal(calc(a).sums[axis],0);assert.equal(calc(a).type[axes.indexOf(axis)],axis[1]);}
assert.ok(!html.includes('function pageTeacher('));assert.ok(!html.includes('mbti_character_v3_80'));
console.log('PASS: 80 rewritten items; unchanged per-item mapping, 16 extreme types, 2000 answer sets, all scale/choice values and tie rules.');
