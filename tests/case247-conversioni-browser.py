from playwright.sync_api import sync_playwright
from pathlib import Path
import os, re
BASE=os.environ.get('CASE247_TEST_BASE','http://127.0.0.1:8765/gestione/')
def go(page,path,qa=True):
    page.goto(BASE+path+('?case247qa=1' if qa else ''),wait_until='domcontentloaded')
    page.locator('#case247-conversioni h2').wait_for()
def metric(page,name):
    return page.locator(f'[data-metric="{name}"] b').inner_text()
with sync_playwright() as p:
    browser=p.chromium.launch(args=['--no-sandbox'],**({'executable_path':os.environ['CHROMIUM']} if os.environ.get('CHROMIUM') else {}))
    ctx=browser.new_context(viewport={'width':1366,'height':900})
    ctx.route('**/*',lambda route:route.continue_() if route.request.url.startswith(BASE.split('/gestione/')[0]) else route.abort())
    dash=ctx.new_page();social=ctx.new_page();crm=ctx.new_page()
    errs=[]
    for page in [dash,social,crm]:page.on('pageerror',lambda error:errs.append(str(error)))
    go(dash,'regia-2-3/');go(social,'ztd-social-growth/');go(crm,'acquisizione-farming/crm/')
    panel=dash.locator('#case247-conversioni')
    for i in range(3):
        panel.locator('[name=title]').fill(f'QA Reel {i+1}')
        panel.locator('[name=zone]').select_option('Condove')
        panel.get_by_role('button',name='Crea Reel',exact=True).click()
        dash.wait_for_function(f"document.querySelector('[data-metric=\"Budget Reel della giornata\"] b').textContent==='{i+1}/3'")
    social.wait_for_function("document.querySelector('[data-metric=\"Budget Reel della giornata\"] b').textContent==='3/3'")
    for _ in range(3):panel.get_by_role('button',name='Segna Prodotto',exact=True).first.click()
    for _ in range(3):panel.get_by_role('button',name='Segna Programmato',exact=True).first.click()
    sp=social.locator('#case247-conversioni')
    rid=sp.locator('[name=reelId] option').nth(1).get_attribute('value')
    for channel in ['Instagram','Facebook','TikTok']:
        sp.locator('[name=reelId]').select_option(rid)
        sp.locator('[name=channel]').select_option(channel)
        sp.locator('[name=landing]').fill('https://josephdigitalstrategist.com/')
        sp.get_by_role('button',name='Crea link UTM').click()
        social.wait_for_timeout(120)
    assert sp.get_by_role('link',name='Link UTM').count()==3
    dist=sp.locator('form').filter(has=sp.get_by_role('button',name='Conferma pubblicazione'))
    did=dist.locator('[name=distributionId] option').nth(1).get_attribute('value')
    dist.locator('[name=distributionId]').select_option(did)
    dist.locator('[name=link]').fill('https://www.instagram.com/reel/QA_TEST_ONLY/')
    dist.locator('[name=confirm]').check()
    dist.get_by_role('button',name='Conferma pubblicazione').click()
    crm.wait_for_function("document.querySelector('[data-metric=\"Pubblicazioni confermate\"] b').textContent==='1'")
    cp=crm.locator('#case247-conversioni')
    cf=cp.locator('form').filter(has=cp.get_by_role('button',name='Registra attribuzione'))
    for i,stage in enumerate(['Proprietario interessato','Appuntamento svolto','Incarico acquisito']):
        cf.locator('[name=distributionId]').select_option(did)
        cf.locator('[name=crmRef]').fill('QA-CRM-001')
        cf.locator('[name=stage]').select_option(stage)
        cf.locator('[name=evidenceRef]').fill(f'QA-EVID-{i+1}')
        cf.locator('[name=confirm]').check()
        cf.get_by_role('button',name='Registra attribuzione').click()
        crm.wait_for_timeout(150)
    for page in [dash,social,crm]:
        page.wait_for_function("document.querySelector('[data-metric=\"Incarichi acquisiti\"] b').textContent==='1'")
        assert metric(page,'Proprietari interessati')=='1'
        assert metric(page,'Appuntamenti svolti')=='1'
        assert metric(page,'Reel con incarico')=='100%'
    mobile=ctx.new_page();mobile.goto(BASE+'menu-operativo/',wait_until='domcontentloaded');mobile.locator('#settings').click();mobile.locator('#qa').click()
    mobile.wait_for_function("document.querySelectorAll('.kpi strong')[2].textContent==='1'")
    assert [x.inner_text() for x in mobile.locator('.kpi strong').all()]==['1','1','1']
    assert mobile.locator('[data-module=Report] .badge').inner_text()=='1'
    cp.locator('[name=filterZone]').select_option('Avigliana')
    dash.wait_for_function("document.querySelector('[data-metric=\"Incarichi acquisiti\"] b').textContent==='0'")
    mobile.wait_for_function("document.querySelectorAll('.kpi strong')[2].textContent==='0'")
    panel.locator('[name=filterZone]').select_option('Condove')
    social.wait_for_function("document.querySelector('[data-metric=\"Incarichi acquisiti\"] b').textContent==='1'")
    with dash.expect_download() as dl:panel.get_by_role('button',name='Esporta report KPI (CSV)').click()
    csv=Path(dl.value.path()).read_text(encoding='utf-8-sig')
    assert ';Condove;3;3;1;1;1;1;1;100.00' in csv
    dash.reload(wait_until='domcontentloaded')
    dash.wait_for_function("document.querySelector('[data-metric=\"Incarichi acquisiti\"] b').textContent==='1'")
    assert dash.locator('[name=filterZone]').input_value()=='Condove'
    assert dash.evaluate("localStorage.getItem('case247-conversioni-v1')") is None
    for page in [dash,social,crm]:
        for width in [390,1366]:
            page.set_viewport_size({'width':width,'height':900})
            page.wait_for_timeout(100)
            assert page.locator('#case247-conversioni').evaluate('(e)=>e.scrollWidth<=e.clientWidth+2'),f'overflow {page.url} {width}'
    legacy=ctx.new_page();go(legacy,'ztd/social-growth/');assert metric(legacy,'Incarichi acquisiti')=='1'
    prod=ctx.new_page();go(prod,'ztd-social-growth/',False);assert metric(prod,'Incarichi acquisiti')=='0'
    print('PASS: 5 viste (incluso Control Center mobile), 3 Reel, 3 canali, 1 post, 1 lead, 1 appuntamento, 1 incarico, filtro cross-tab, CSV, reload, QA isolato, 390/1366 px.')
    print('Errori JS di pagina (anche preesistenti):',errs)
    browser.close()
