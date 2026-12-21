"""One real Chromium E2E run; synthetic data only. Run against a local test server."""
from playwright.sync_api import sync_playwright
import json
import os
from pathlib import Path
URL="http://127.0.0.1:8765/gestione/menu-operativo/"
with sync_playwright() as pw:
    browser=pw.chromium.launch(headless=True,args=["--no-sandbox"],**({"executable_path":os.environ["CASE247_CHROMIUM"]} if os.environ.get("CASE247_CHROMIUM") else {}))
    page=browser.new_page(viewport={"width":320,"height":700})
    errors=[]
    page.on("pageerror",lambda e: errors.append(str(e)))
    page.on("console",lambda msg: errors.append("console: "+msg.text) if msg.type=="error" else None)
    page.goto(URL)
    for width in [320,360,390,430,768]:
        page.set_viewport_size({"width":width,"height":820})
        layout=page.evaluate("""() => ({columns:getComputedStyle(document.querySelector('#grid')).gridTemplateColumns.split(' ').length, tiles:document.querySelectorAll('.tile').length, overflow:document.documentElement.scrollWidth>innerWidth, clipped:[...document.querySelectorAll('.tile .label')].filter(e=>e.scrollWidth>e.clientWidth+1||e.getClientRects().length!==1).map(e=>e.textContent)})""")
        assert layout=={"columns":3,"tiles":12,"overflow":False,"clipped":[]},(width,layout)
        for name in ["Agenda","CRM","Farming","Radar","Social","Reel","Rivista","Newsletter","Lettere","Mercato","Passaparola","Report"]:
            page.locator(f'[data-module="{name}"]').click()
            assert page.locator("#moduleTitle").inner_text()==name
            page.locator("#back").click()
    page.set_viewport_size({"width":390,"height":844})
    page.locator("#settings").click();page.locator("#qa").click()
    assert "COLLAUDO" in page.locator("#status").inner_text()
    def module(name): page.locator(f'[data-module="{name}"]').click()
    def back(): page.locator("#back").click()
    def kpi(): return [x.inner_text() for x in page.locator(".kpi strong").all()]
    module("Reel")
    for n in range(3):
        page.get_by_label("Titolo Reel").fill(f"TEST Reel {n+1}")
        page.get_by_role("button",name="Crea Reel",exact=True).click()
    for _ in range(3):
        page.get_by_role("button",name="Completa",exact=True).first.click()
    back()
    assert page.locator('[data-module="Reel"] .badge').inner_text()=="3/3"
    assert page.locator('[data-module="Social"] .badge').inner_text()=="12"
    module("Social")
    # Use synthetic permalink strings, never navigate to or post at these URLs.
    urls={"Facebook":"https://www.facebook.com/test/posts/123","Instagram":"https://www.instagram.com/reel/TEST/","TikTok":"https://www.tiktok.com/@test/video/123","LinkedIn":"https://www.linkedin.com/posts/TEST"}
    for i in range(12):
        f=page.get_by_role("button",name="Registra pubblicazione",exact=True).first.locator("..")
        title=f.locator("..").locator("h3").inner_text()
        network=title.split(" · ")[0]
        f.get_by_label("Permalink del post pubblicato").fill(urls[network].replace("123",str(100+i)).replace("TEST",f"TEST{i}"))
        f.get_by_role("button",name="Registra pubblicazione",exact=True).click()
    page.get_by_label("ID storico della Rubrica").fill("TEST-AVI-01")
    page.get_by_label("Reel collegato (facoltativo)").select_option(index=1)
    page.get_by_label("Canale della pubblicazione (facoltativo)").select_option("Instagram")
    page.get_by_label("Proprietario realmente interessato; contatto e base lecita verificati").check()
    page.get_by_role("button",name="Registra nel CRM operativo").click()
    back();assert kpi()==["1","0","0"]
    module("CRM");page.get_by_label("Riferimento conferma (non nominativo)").fill("TEST-APP")
    page.get_by_label("Appuntamento effettivamente concordato").check()
    page.get_by_role("button",name="Fissa appuntamento reale").click();back()
    assert kpi()==["1","1","0"]
    module("Agenda");assert "TEST-AVI-01" in page.locator("#body").inner_text();back()
    module("CRM");page.get_by_label("Riferimento incarico firmato").fill("TEST-INC");page.get_by_label("Incarico acquisito e verificato dall’agenzia").check()
    page.get_by_role("button",name="Registra incarico acquisito").click();back();assert kpi()==["1","1","1"]
    module("Report");assert "Conversioni reali registrate" in page.locator("#body").inner_text();back()
    def source(name,zone,ref):
        module(name);page.get_by_label("ID storico della Rubrica").fill(ref)
        page.get_by_label("Zona",exact=True).select_option(zone)
        page.get_by_label("Proprietario realmente interessato; contatto e base lecita verificati").check()
        page.get_by_role("button",name="Registra nel CRM operativo").click();back()
    source("Farming","Condove","TEST-CON-01");source("Passaparola","Condove","TEST-CON-02")
    source("Newsletter","Almese","TEST-ALM-01");source("Lettere","Alta Valle Susa","TEST-ALTA-01")
    for zone,expected in [("Condove","2"),("Almese","1"),("Alta Valle Susa","1")]:
        page.locator("#zone").select_option(zone);assert kpi()[0]==expected
        for name in ["Agenda","CRM","Farming","Radar","Social","Reel","Rivista","Newsletter","Lettere","Mercato","Passaparola","Report"]:
            module(name);assert page.locator("#moduleTitle").inner_text()==name;back()
    page.reload();assert "COLLAUDO" in page.locator("#status").inner_text();assert page.locator("#zone").input_value()=="Alta Valle Susa";assert kpi()[0]=="1"
    page.locator("#zone").select_option("");assert kpi()==["5","1","1"]
    page.locator("#open").click();assert "Operatività di oggi" in page.locator("#moduleTitle").inner_text();back()
    page.screenshot(path="/tmp/case247-mobile-qa.png")
    assert not errors,errors
    print(json.dumps({"TEST_1":"PASS - 3 reel, 12 post simulati, 1 lead, 1 appuntamento, 1 incarico","TEST_2":"PASS - Farming e Passaparola Condove","TEST_3":"PASS - 4 zone, 12 moduli, F5 con persistenza sintetica","TEST_4":"PASS - 320/360/390/430/768 px, 12 card, 3 colonne, zero errori console","kpi":kpi()},ensure_ascii=False))
    browser.close()
