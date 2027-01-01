import assert from 'node:assert/strict';
import { chromium } from 'playwright';

// Uses a local Next server with a disposable customer identity, or a standalone
// local harness of the connected Customer entry. All platform calls are mocked.
const origin = new URL(process.env.FAJI_WEB_TEST_ORIGIN ?? 'http://127.0.0.1:49167');
assert.ok(['127.0.0.1','localhost'].includes(origin.hostname), 'Use a local fixture server');
const browser = await chromium.launch({
  executablePath:process.env.CHROMIUM_PATH ?? '/usr/bin/chromium',
  args:['--no-sandbox'],
});
const postIds = () => submissions.map(entry => entry.id);
let submissions = [], recommendations = [], failNextRecommendation = false;
try {
  const context = await browser.newContext({ viewport:{width:320,height:845} });
  await context.addCookies([{
    name:'better-auth.session_token', value:process.env.FAJI_DISCOVERY_LANGUAGE_SESSION ?? 'fajify-local-fixture', url:origin.origin,
  }]);
  await context.addInitScript(() => localStorage.setItem('fajify.customer.language','fr'));
  const page = await context.newPage();
  page.setDefaultTimeout(Number(process.env.FAJI_DISCOVERY_TEST_TIMEOUT_MS ?? 45_000));
  const errors = [];
  page.on('pageerror',error=>errors.push(error.message));
  await page.route('**/api/platform/**',route=>{
    const path = new URL(route.request().url()).pathname.replace('/api/platform/','');
    if (path==='plans' && route.request().method()==='POST') {
      const id = 'qa-saved-'+(submissions.length+1);
      submissions.push({id,body:route.request().postDataJSON()});
      return route.fulfill({status:201,json:{id}});
    }
    const match = /^plans\/([^/]+)\/recommendations$/.exec(path);
    if (match) {
      const id = match[1];
      recommendations.push(id);
      if (failNextRecommendation) {
        failNextRecommendation = false;
        return route.fulfill({status:503,json:{message:'Fixture suggestions unavailable'}});
      }
      const saved = submissions.find(plan=>plan.id===id);
      assert.ok(saved, 'Recommendations must use an accepted saved ID');
      return route.fulfill({json:{items:[{
        id:'qa-option',availabilityId:'qa-slot',name:'QA merchant experience',
        startsAt:saved.body.startsAfter,totalMinor:'1750000',currency:'NGN',
      }],nextOffset:null}});
    }
    return route.fulfill({json:{items:[],nextOffset:null}});
  });
  const heading = name=>page.getByRole('heading',{name,exact:true});
  const button = name=>page.getByRole('button',{name,exact:typeof name==='string'});
  const submit = ()=>button('Voir mes offres →').click();
  const suggestion = ()=>heading('QA merchant experience').waitFor();
  async function fit() {
    for (const width of [320,390,768,1440]) {
      await page.setViewportSize({width,height:845});
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1), 'Horizontal overflow at '+width);
    }
    await page.setViewportSize({width:320,height:845});
  }
  async function fill(run, day) {
    await page.goto(new URL('/customer?plannerQa='+run+'#planForMe',origin).href,{waitUntil:'domcontentloaded'});
    await heading('Que prévoyez-vous ?').waitFor();
    await button('Sortie entre amis').click(); await button('Continuer').click();
    await button('Augmenter le nombre de participants').click(); await button('Continuer').click();
    await button('Partout à Lagos').click(); await button('Continuer').click();
    await button(/^Moins de ₦20k(?: |$)/).click(); await button('Continuer').click();
    await button(day).click(); await button('Soirée').click(); await button('Continuer').click();
    await button('Détente').click();
  }

  await page.clock.setFixedTime(new Date('2032-04-19T15:15:00Z'));
  failNextRecommendation = true;
  await fill('retry','Aujourd’hui');
  await fit();
  await submit();
  await page.getByRole('alert').filter({hasText:'Fixture suggestions unavailable'}).waitFor();
  assert.deepEqual(postIds(),['qa-saved-1']);
  assert.deepEqual(recommendations,['qa-saved-1']);
  await heading('Quelle ambiance recherchez-vous ?').waitFor();
  // The moving lower bound for today's in-progress period must not cause a new POST.
  await page.clock.setFixedTime(new Date('2032-04-19T15:15:15Z'));
  await submit();
  await suggestion();
  assert.deepEqual(postIds(),['qa-saved-1']);
  assert.deepEqual(recommendations,['qa-saved-1','qa-saved-1']);
  // Ignore the framework's route announcer outside the application flow.
  assert.equal(await page.locator('.customer-plan-flow').getByRole('alert').count(),0);
  await fit();

  // A successful result clears its retry slot, even if the same wizard is reused.
  await button('Retour').click();
  await heading('Quelle ambiance recherchez-vous ?').waitFor();
  await submit();
  await suggestion();
  assert.deepEqual(postIds(),['qa-saved-1','qa-saved-2']);
  assert.equal(recommendations.at(-1),'qa-saved-2');

  submissions=[]; recommendations=[]; failNextRecommendation=true;
  await fill('edit','Demain');
  await submit();
  await page.getByRole('alert').filter({hasText:'Fixture suggestions unavailable'}).waitFor();
  await button('Romantique').click();
  await submit();
  await suggestion();
  assert.deepEqual(postIds(),['qa-saved-1','qa-saved-2']);
  assert.deepEqual(recommendations,['qa-saved-1','qa-saved-2']);
  assert.deepEqual(submissions[1].body.attributes,['Chill','Romantic']);

  submissions=[]; recommendations=[];
  await fill('clean','Demain');
  await submit();
  await suggestion();
  assert.deepEqual(postIds(),['qa-saved-1']);
  assert.deepEqual(recommendations,['qa-saved-1']);
  assert.deepEqual(submissions[0].body,{
    occasion:'Friends Hangout',guests:2,budgetMinor:'2000000',currency:'NGN',
    startsAfter:'2032-04-20T15:00:00.000Z',startsBefore:'2032-04-20T20:00:00.000Z',
    categories:['service','package','event'],attributes:['Chill'],
  });
  await fit();
  assert.deepEqual(errors,[]);
  console.log('PASS Plan for Me: 503 retry one save/two GETs with the same ID; success clears, changed answers create a new draft; clean canonical submission; no overflow at 320/390/768/1440px.');
} finally {
  await browser.close();
}
