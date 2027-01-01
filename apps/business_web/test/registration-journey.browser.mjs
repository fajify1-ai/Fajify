import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const base=process.env.FAJI_REGISTRATION_REVIEW_URL;
if(!base)throw Error('Set FAJI_REGISTRATION_REVIEW_URL to a local, disconnected registration design review.');
const baseURL=new URL(base);
if(!['127.0.0.1','localhost'].includes(baseURL.hostname))throw Error('Run the test against the local review only.');
const screens={
 signup:'Create your business account',code:'Check your email',goals:'What do you want to do?',fees:'Your fees',
 'r-place':'Your place','r-hours':'Opening hours','r-tables':'Tables and seats','r-rules':'Booking rules','r-food':'Food add-ons',
 't-place':'Do you have your own place?','t-venue':'Your place',payout:'Where should we pay you?',verify:'Verify your business',
 'owner-id':'Owner ID',cac:'Business registration',location:'Confirm your location','in-review':"We're checking your details",switch:'Which business?'
};
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox']});
let checks=0;
const page=await browser.newPage();
const errors=[];
page.on('pageerror',e=>errors.push(String(e)));
page.on('request',r=>{if(new URL(r.url()).origin!==baseURL.origin)errors.push('Unexpected external request: '+r.url())});
const query=(screen,theme='dark')=>baseURL.href.replace(/\/$/,'')+'?screen='+screen+'&theme='+theme;
async function open(screen,theme='dark'){await page.goto(query(screen,theme));await page.locator('[data-reg-screen="'+screen+'"]').waitFor();await page.evaluate(()=>document.fonts.ready);}
const heading=screen=>page.locator('[data-reg-screen="'+screen+'"] h1');
const next=()=>page.getByRole('button',{name:'Continue',exact:true}).click();
try{
 for(const theme of ['dark','light'])for(const width of [320,390,768,1363]){
  await page.setViewportSize({width,height:854});
  for(const screen of Object.keys(screens)){
   await open(screen,theme);
   assert.equal(await heading(screen).innerText(),screens[screen],screen);
   const geometry=await page.locator('.reg-journey').evaluate(el=>({body:document.documentElement.scrollWidth,outer:innerWidth,root:el.scrollWidth,rootWidth:el.clientWidth,form:[...el.querySelectorAll('input,select,button')].filter(x=>{let r=x.getBoundingClientRect();return r.width&&r.height}).every(x=>{let r=x.getBoundingClientRect();return r.left>=-1&&r.right<=innerWidth+1})}));
   assert.ok(geometry.body<=width&&geometry.root<=geometry.rootWidth+1&&geometry.form,screen+' '+theme+' '+width+' '+JSON.stringify(geometry));
   if(screen==='r-hours'){
    const time=await page.locator('.reg-time').first().evaluate(el=>{
      const [label,first]=el.children, lr=label.getBoundingClientRect(),sr=first.getBoundingClientRect();
      return {stacked:sr.top>=lr.bottom+3,selects:Array.from(el.querySelectorAll('select')).map(x=>({width:x.getBoundingClientRect().width,appearance:getComputedStyle(x).appearance}))};
    });
    assert.equal(time.stacked,width<=520,'mobile time captions match the reference');
    assert.deepEqual(time.selects.map(x=>Math.round(x.width)),[44,48,52]);
    assert.ok(time.selects.every(x=>x.appearance==='none'),'native arrow cannot clip the selected value');
   }
   if(width===1363){
    const actual=await heading(screen).evaluate(el=>{let c=getComputedStyle(el);return [c.fontSize,c.fontWeight,c.color]});
    assert.equal(actual[0],['signup','code'].includes(screen)?'23px':['r-hours','verify','owner-id','cac','location','switch'].includes(screen)?'20px':'21px',screen);
    assert.equal(actual[1],['signup','code'].includes(screen)?'600':theme==='light'?'600':'700',screen);
    const expectedWidth=['signup','code'].includes(screen)?620:['goals','t-place'].includes(screen)?760:540;
    const wrap=page.locator(['signup','code'].includes(screen)?'.reg-glass':'.reg-wrap');
    assert.equal(Math.round((await wrap.boundingBox()).width),expectedWidth,screen);
   }
   checks++;
  }
 }
 await page.setViewportSize({width:390,height:844});
 await open('signup');
 assert.equal(await page.getByRole('button',{name:'Continue',exact:true}).isEnabled(),false);
 await page.getByRole('button',{name:'Terms and Conditions'}).click();await page.getByRole('dialog').waitFor();await page.getByRole('button',{name:'Back',exact:true}).last().click();
 await page.getByLabel('NIN (National Identification Number)').fill('00000000000');
 await page.getByLabel('Password',{exact:true}).fill('Fictional123!');
 await page.getByRole('checkbox').check();await next();
 await heading('code').waitFor();
 await page.getByLabel('Digit 1').fill('123456');
 await page.getByRole('button',{name:'Confirm'}).click();
 await page.getByRole('button',{name:/Take reservations/}).click();
 await page.getByRole('button',{name:'Restaurant',exact:true}).click();
 await next();assert.match(await page.locator('.reg-fee-rate').innerText(),/30%/);
 await next();await page.getByLabel('Business name').fill('Fictional Bistro');await next();
 await page.getByRole('switch',{name:'Sun open'}).click();await page.getByRole('button',{name:'Save and continue'}).click();
 await page.getByRole('button',{name:'Increase tables'}).click();assert.match(await page.locator('.reg-capacity').innerText(),/20 people/);
 await next();await page.getByRole('button',{name:'3 hours'}).click();await page.getByRole('button',{name:'30 days'}).click();
 await next();await page.getByRole('switch',{name:'Chapman jug'}).click();await page.getByRole('button',{name:'Add food item'}).click();await page.getByLabel('Food name').fill('Fictional item');await page.getByLabel('Price (₦)').fill('2000');await page.getByRole('button',{name:'Add food item'}).click();assert.equal(await page.getByText('Fictional item',{exact:true}).count(),1);
 await next();await next();
 await page.getByRole('button',{name:/Owner ID/}).click();await page.getByLabel('National Identification Number (NIN)',{exact:true}).fill('00000000000');await page.getByLabel('Date of birth').fill('01/01/1990');await page.getByRole('button',{name:/Upload NIN slip/}).click();await page.getByRole('button',{name:/Take a selfie/}).click();await next();
 await heading('cac').waitFor();await page.getByRole('button',{name:'Not yet'}).click();await next();
 await heading('location').waitFor();await page.getByRole('button',{name:/use my location/}).click();await page.getByRole('button',{name:/Take a photo/}).click();await page.getByRole('button',{name:'Submit for review'}).click();
 await heading('in-review').waitFor();checks++;
 // Ticket seller with own premises: immediate venue choice, capacity and payout.
 await open('goals');await page.getByRole('button',{name:/Sell tickets/}).click();await next();assert.match(await page.locator('.reg-fee-rate').innerText(),/8%/);await next();
 await page.getByRole('button',{name:/Yes, I have a place/}).click();await heading('t-venue').waitFor();await next();await heading('payout').waitFor();checks++;
 // Mobile organiser skips the venue page and returns correctly.
 await open('t-place');await page.getByRole('button',{name:/No, it changes/}).click();await heading('payout').waitFor();
 await page.getByRole('button',{name:'Back',exact:true}).click();await heading('t-place').waitFor();checks++;
 assert.deepEqual(errors,[]);
 console.log('PASS: '+checks+' registration UI checks (18 screens × 4 widths × 2 themes, plus 3 complete branch/navigation interactions); no external requests or page errors.');
}finally{await browser.close()}
