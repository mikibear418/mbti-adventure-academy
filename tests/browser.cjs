const fs=require('node:fs'),http=require('node:http'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=process.cwd(),out=path.join(root,'test-results');fs.mkdirSync(out,{recursive:true});
const types=['ISTJ','ISFJ','INFJ','INTJ','ISTP','ISFP','INFP','INTP','ESTP','ESFP','ENFP','ENTP','ESTJ','ESFJ','ENFJ','ENTJ'];
const server=http.createServer((req,res)=>{let p=path.resolve(root,'.'+decodeURIComponent(req.url.split('?')[0]));if(p===root)p=path.join(root,'index.html');if(!p.startsWith(root+path.sep)){res.writeHead(403).end();return;}fs.readFile(p,(err,b)=>{if(err){res.writeHead(404).end();return;}res.setHeader('Content-Type',({'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.webp':'image/webp','.png':'image/png'})[path.extname(p)]||'application/octet-stream');res.end(b);});});
async function main(){
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const base=process.env.TEST_URL||'http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({headless:true,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{})});
 const context=await browser.newContext({acceptDownloads:true,viewport:{width:375,height:812}});
 const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.dismiss());page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());});
 async function shot(options){for(let attempt=0;attempt<3;attempt++){try{return await page.screenshot({...options,animations:'disabled'});}catch(e){if(attempt===2)throw e;await page.waitForTimeout(200);}}}
 async function fit(label){const dims=await page.evaluate(()=>({w:innerWidth,scroll:document.documentElement.scrollWidth,buttons:[...document.querySelectorAll('.answer-scale button,.answer-scenario button,.quiz-controls button')].map(b=>{const r=b.getBoundingClientRect();return {left:r.left,right:r.right,h:r.height};})}));assert.ok(dims.scroll<=dims.w+1,label+' page overflows '+JSON.stringify(dims));for(const b of dims.buttons){assert.ok(b.left>=0&&b.right<=dims.w+1,label+' button overflows');assert.ok(b.h>=44,label+' touch target too small');}}
 try{
 await page.goto(base);await page.waitForFunction(()=>document.body.dataset.studentView==='home');
 assert.equal(await page.getByText('教師指南',{exact:true}).count(),0);
 assert.equal(await page.locator('.teacher,.archive-grid').count(),0);
 await fit('home');await page.evaluate(()=>scrollTo(0,0));await shot({path:path.join(out,'mobile-home.png'),fullPage:true});
 await page.getByRole('button',{name:'開始 80 題性格探索'}).click();
 assert.equal(await page.getByRole('button',{name:'下一題 →'}).isDisabled(),true);
 await page.getByRole('button',{name:'5 很像我',exact:true}).click();
 await page.getByRole('button',{name:'下一題 →'}).click();
 await page.getByRole('button',{name:'← 上一題'}).click();
 assert.equal(await page.locator('.answer-scale .picked').innerText(),'5\n很像我');
 await page.reload();await page.getByRole('button',{name:'開始 80 題性格探索'}).click();
 assert.match(await page.locator('.progress-top').innerText(),/2 \/ 80/);
 for(const width of [320,375,390,768,1280]){
   await page.setViewportSize({width,height:900});
   await page.evaluate(()=>{state.answers=Array(80).fill(null);state.index=0;setView('quiz');});
   for(let i=0;i<80;i++){
     await fit(width+' question '+(i+1));
     if(width===375&&(i===0||i===1))await shot({path:path.join(out,i===0?'mobile-scale.png':'mobile-choice.png'),fullPage:true});
     const buttons=page.locator('.answer-scale button,.answer-scenario button');
     await buttons.first().click();
     await page.getByRole('button',{name:i===79?'完成任務 ✦':'下一題 →',exact:true}).click();
   }
   await fit(width+' result');assert.equal(await page.locator('.axis-line').count(),4);
   if(width===375)await shot({path:path.join(out,'mobile-result.png'),fullPage:true});
 }
 await page.setViewportSize({width:390,height:844});
 
 for(const type of types){
   await page.evaluate(type=>{const axes=['EI','SN','TF','JP'];state.answers=QUESTIONS.map(q=>{const desired=type[axes.indexOf(q.axis)];return q.kind==='scale'?(q.pol===desired?2:-2):desired;});state.demoType=null;setView('result');},type);
   for(const gender of ['male','female','original']){
     await page.evaluate(g=>window.MBTIGenderCards.setGender(g),gender);
     await page.locator('.result-visual .photo').evaluate(img=>img.decode());
     assert.equal(await page.evaluate(()=>calcScores().type),type);
     const url=await page.locator('.result-visual .photo').getAttribute('src');if(gender!=='original')assert.ok(url.endsWith(type+'-'+gender+'.webp'));
     await fit(type+' '+gender);
   }
 }
 for(const gender of ['male','female','original']){
   await page.evaluate(g=>window.MBTIGenderCards.setGender(g),gender);
   for(const [button,w,h] of [['下載角色卡 PNG',1000,1480],['下載角色卡＋完整結果說明 PNG',1100,2700]]){
     await page.evaluate(()=>{window.reportDots=[];if(!window.arcPatched){window.arcPatched=true;const originalArc=CanvasRenderingContext2D.prototype.arc;CanvasRenderingContext2D.prototype.arc=function(...args){if(args[2]===15)window.reportDots.push(args[0]);return originalArc.apply(this,args);};}});
     const pending=page.waitForEvent('download');
     await page.getByRole('button',{name:button,exact:true}).click();
     const download=await pending;assert.equal(await download.failure(),null);
     const dest=path.join(out,gender+'-'+(w===1000?'card':'report')+'.png');await download.saveAs(dest);
     if(w===1100)assert.deepEqual(await page.evaluate(()=>window.reportDots.slice(-4)),[350,738,350,350],'Report markers must point toward ENTJ preferences');
     const b=fs.readFileSync(dest);assert.equal(b.readUInt32BE(16),w);assert.equal(b.readUInt32BE(20),h);assert.ok(b.length>10000);
   }
 }
 assert.deepEqual(errors,[]);
 console.log('PASS: 80 questions at widths 320/375/390/768/1280, resume/edit, 16 types × 3 artwork choices, 6 PNG downloads, no page errors.');
 }finally{await context.close();await browser.close();server.close();}
}
main().catch(e=>{console.error(e);server.close();process.exitCode=1;});
