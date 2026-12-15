'use strict';
// Point this at the generated Standalone.html from the archived build.
// Serve both pages to the same isolated WebView origin. No real profile or inputs.
const { chromium } = require(process.env.PW || 'playwright-core');
const assert = require('node:assert/strict');
const fs = require('node:fs');
(async () => {
  const b = await chromium.launch({headless:true, args:['--disable-gpu','--disable-background-networking']});
  try {
    const t=await b.newPage({viewport:{width:1320,height:870}});
    t.setDefaultTimeout(3000);
    let html=fs.readFileSync(process.argv[2],'utf8');
    assert(html.includes('"version":"1.1.0"'));
    await t.route('https://fret-desk.invalid/', route=>route.fulfill({contentType:'text/html',body:html}));
    await t.addInitScript(()=>{
      window.chrome ??= {};
      window.chrome.webview={
        addEventListener:(_,fn)=>window.send=data=>fn({data}),
        postMessage:r=>{
          if (r.op==='list') window.send({type:'devices',devices:[{kind:'joy',index:0,name:'USB gamepad'}]});
          if (r.op==='play') throw Error('Unexpected output');
        },
      };
    });
    await t.goto('https://fret-desk.invalid/');
    const click=name=>t.locator('[data-do="'+name+'"]').first().click();
    await click('custom');
    await t.fill('#newName','Keep these frets');
    await t.selectOption('#newSource','joy');
    await t.selectOption('#newMode','guitar');
    await click('create');
    const bind=t.locator('[data-do=bind]');
    const previous=await bind.allTextContents();
    for (const index of [0,1]){
      await bind.nth(index).click();
      const choices=await t.locator('#newBinding option').evaluateAll(options=>options.map(o=>o.value));
      await t.selectOption('#newBinding',choices[14+index]);
      await t.click('#replaceBind');
      await t.click('#saveBind');
    }
    const values=await bind.allTextContents();
    for (const i of [0,1]) assert.notEqual(values[i],previous[i]);
    const stored=()=>t.evaluate(()=>localStorage.getItem('FretDesk.Standalone.v1'));
    const saved=await stored();
    assert(saved.includes('Keep these frets'));
    html=fs.readFileSync('Windows/Standalone.html','utf8');
    await t.reload();
    await t.waitForSelector('[data-do=updates]');
    assert.match(await t.locator('.profile.selected').innerText(),/Keep these frets/);
    assert.deepEqual(await bind.allTextContents(),values);
    await t.evaluate(()=>window.send({type:'updates',mode:'notify',state:'available',version:'1.2.1'}));
    assert.match(await t.locator('#updatesButton').innerText(),/Update available/);
    await click('updates');
    assert.equal(await t.inputValue('#updateMode'),'notify');
    assert.equal(await stored(),saved);
    console.log('PASS archived 1.1.0 user profile and two manual changes preserved in 1.2.0. Update available without automatic download.');
  } finally { await b.close(); }
})().catch(e=>{console.error(e);process.exitCode=1;});
