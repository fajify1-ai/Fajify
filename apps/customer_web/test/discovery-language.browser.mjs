import assert from 'node:assert/strict';
import { chromium } from 'playwright';

// Playwright intercepts marketplace requests in this test. Never run against a live site.
const origin = process.env.FAJI_WEB_TEST_ORIGIN ?? 'http://127.0.0.1:49167';
assert.ok(['127.0.0.1','localhost'].includes(new URL(origin).hostname));
const browser = await chromium.launch({ executablePath:process.env.CHROMIUM_PATH ?? '/usr/bin/chromium',args:['--no-sandbox']});
const branch = {id:'fixture-branch',name:'Eko Pepper Room',businessName:'Fixture Kitchen',category:'restaurant',city:'Lagos',address:'Test Avenue',rating:'0',reviewCount:0,latitude:6.454,longitude:3.394,summary:'Merchant description in English',timezone:'Africa/Lagos',hours:[],media:[]};
const offering = {id:'fixture-offering',category:'service',name:'Eko Pepper Menu',description:'Merchant offering remains as authored',priceMinor:'1250000',menuCategory:'Chef’s Picks'};
const plan = {id:'fixture-plan',category:'package',name:'Eko Shared Menu',description:'Shared meal from our own menu',groupTotalMinor:'2400000',currency:'NGN',minGuests:2,maxGuests:6,businessName:branch.businessName,branchName:branch.name};
try {
  let payload, browseParams;
  const errors=[];
  const localeRows=[
    ['en','Recommended for you','How it works'],
    ['pcm','Wetin we pick for you','How e dey work'],
    ['yo','Àwọn ìmọ̀ràn fún ọ','Bí ó ṣe ń ṣiṣẹ́'],
    ['ig','Ihe anyị họọrọ maka gị','Otu o si arụ ọrụ'],
    ['ha','Shawarwari gare ka','Yadda yake aiki'],
    ['fr','Recommandé pour vous','Comment ça marche'],
  ];
  const context = await browser.newContext({viewport:{width:390,height:845}});
  await context.addInitScript(() => {
    if (!localStorage.getItem('fajify.customer.language')) localStorage.setItem('fajify.customer.language','en');
  });
  const page = await context.newPage(); page.setDefaultTimeout(Number(process.env.FAJI_DISCOVERY_TEST_TIMEOUT_MS ?? 120_000));
  page.on('pageerror',error=>{ errors.push(error.message); console.error(error.message); });
  await page.route('**/api/platform/**',route=>{
    const url=new URL(route.request().url());
    const path=url.pathname.replace('/api/platform/','');
    const rows=(items)=>route.fulfill({json:{items,nextCursor:null,nextOffset:null}});
    if(path==='discovery/venues') return rows([branch]);
    if(path==='discovery/categories') return rows([{id:'restaurant',name:'Restaurant'}]);
    if(path==='discovery/venues/'+branch.id) return route.fulfill({json:branch});
    if(path==='discovery/offerings') return rows([offering]);
    if(path==='discovery/plans'){browseParams=url.searchParams;return rows([plan]);}
    if(path==='plans'&&route.request().method()==='POST'){payload=route.request().postDataJSON();return route.fulfill({json:{id:'fixture-plan'}});}
    return rows([]);
  });
  async function choose(code){
    await page.evaluate(value=>{
      localStorage.setItem('fajify.customer.language',value);
      window.dispatchEvent(new Event('fajify:customer-language'));
    },code);
  }
  await page.goto(origin+'/');
  await page.getByRole('heading',{name:/We simplify the planning/}).waitFor();
  for (const [code,,how] of localeRows){
    await choose(code);
    await page.getByRole('button',{name:code==='en'?'Toggle menu':({pcm:'Open or close menu',yo:'Ṣí tàbí pa àkójọ',ig:'Mepee ma ọ bụ mechie menu',ha:'Buɗe ko rufe menu',fr:'Ouvrir ou fermer le menu'})[code]}).click();
    await page.getByRole('link',{name:how,exact:true}).filter({visible:true}).waitFor();
    await page.getByRole('button',{name:code==='en'?'Toggle menu':({pcm:'Open or close menu',yo:'Ṣí tàbí pa àkójọ',ig:'Mepee ma ọ bụ mechie menu',ha:'Buɗe ko rufe menu',fr:'Ouvrir ou fermer le menu'})[code]}).click();
  }
  await page.getByText(branch.name,{exact:true}).first().waitFor();
  await context.addCookies([{name:'better-auth.session_token',value:process.env.FAJI_DISCOVERY_LANGUAGE_SESSION ?? 'fajify-local-fixture',url:origin}]);
  await page.goto(origin+'/customer#home');
  for(const [code,heading] of localeRows){
    await choose(code);
    await page.getByRole('heading',{name:heading,exact:true}).waitFor();
    await page.getByRole('heading',{name:branch.name,exact:true}).waitFor();
  }
  const button=name=>page.getByRole('button',{name,exact:true}).filter({visible:true});
  const heading=name=>page.getByRole('heading',{name,exact:true});
  async function responsive(){
    for(const width of [320,390,768,1440]){
      await page.setViewportSize({width,height:845});
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1), 'Horizontal overflow at '+width+' on '+page.url());
    }
    await page.setViewportSize({width:390,height:845});
  }
  await responsive();
  await button('Carte').click();
  await button('Ouvrir la carte interactive').waitFor();
  await page.getByRole('link',{name:'Voir le repère sur Google Maps ↗',exact:true}).waitFor();
  await button('Liste').click();
  await button('Voir le lieu : '+branch.name+', '+branch.businessName).click();
  await heading(branch.name).waitFor();
  await heading('Activités disponibles').waitFor();
  await page.getByText(offering.name,{exact:true}).waitFor();
  await page.getByText(offering.description,{exact:true}).waitFor();
  await page.getByRole('button',{name:'Chef’s Picks',exact:true}).waitFor();
  await responsive();
  await button('Retour à la découverte').click();
  await page.locator('.customer-planning summary').click();
  await button('Voir les offres').click();
  await heading('Voir les offres').waitFor();
  await page.getByRole('heading',{name:plan.name,exact:true}).waitFor();
  const budgetResponse=page.waitForResponse(response=>response.url().includes('maxBudgetMinor=5000000'));
  await button('Moins de ₦50k').click();
  await budgetResponse;
  assert.equal(browseParams.get('maxBudgetMinor'),'5000000');
  await responsive();
  await button('Besoin d’idées ? Planifier pour moi').click();
  await heading('Que prévoyez-vous ?').waitFor();
  await button('Sortie entre amis').click();
  await button('Continuer').click();
  await button('Augmenter le nombre de participants').click();
  await button('Continuer').click();
  await button('Partout à Lagos').click();
  await button('Continuer').click();
  await page.getByRole('button',{name:/^Moins de ₦20k(?: |$)/}).click();
  await button('Continuer').click();
  await button('Demain').click();
  await button('Soirée').click();
  await button('Continuer').click();
  await button('Détente').click();
  await button('Voir mes offres →').click();
  await heading('Aucune offre correspondante pour le moment').waitFor();
  assert.ok(payload);
  assert.equal(payload.occasion,'Friends Hangout');
  assert.equal(payload.guests,2);
  assert.equal(payload.budgetMinor,'2000000');
  assert.ok(!Object.hasOwn(payload,'location'));
  assert.deepEqual(payload.attributes,['Chill']);
  assert.equal(payload.currency,'NGN');
  await responsive();
  assert.deepEqual(errors,[]);
  console.log('PASS Guest and Customer discovery in six locales; French venue, Browse plans budget, Plan for me canonical request, and four responsive widths.');
} finally {await browser.close();}
