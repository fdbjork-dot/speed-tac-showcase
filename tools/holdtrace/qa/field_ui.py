"""Browser checks for the Lane 07 interface. Use an isolated browser context."""
import os
import sys

from playwright.sync_api import sync_playwright

URL = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8640/tools/holdtrace/"
SIZES = [(320, 568), (360, 640), (390, 844), (412, 915), (844, 390), (1280, 800)]


def run(browser):
    page = browser.new_page(viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True)
    page.set_default_timeout(5000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("requestfailed", lambda r: errors.append(r.url[:120]))
    if URL.startswith("file:"):
        page.on("request", lambda r: errors.append(r.url) if r.url.startswith("http") else None)
    page.add_init_script("""
      window.sensorLog=[];
      const old=window.addEventListener;
      window.addEventListener=function(k,...args) {
        if (/^device(orientation|motion)/.test(k)) sensorLog.push(k);
        return old.call(this,k,...args);
      };
      if(navigator.mediaDevices) navigator.mediaDevices.getUserMedia=async ()=>{
        sensorLog.push('getUserMedia');throw new Error('Unexpected sensor access');
      };
    """)
    page.goto(URL)
    tap = page.tap
    if page.is_visible("#chRange"):
        tap("#chRange")
        page.wait_for_selector("#club",state="hidden")
    if page.is_visible("#skipScene"):
        tap("#skipScene")
    tap("#openJournal")
    page.fill("#htjNote", "Notes persist")
    tap(".htj-close")
    page.reload()
    if page.is_visible("#chRange"):
        tap("#chRange")
        page.wait_for_selector("#club",state="hidden")
    tap("#openJournal")
    assert page.input_value("#htjNote") == "Notes persist"
    tap(".htj-close")
    tap("#settingsOpen")
    tap("#mSnd")
    tap("#settingsClose")
    assert not page.evaluate("sensorLog")
    assert page.locator("#mTilt,#pPulse,#puLive").count() == 3 and not page.locator("#mSwing").count()
    for width, height in SIZES:
        page.set_viewport_size(dict(width=width, height=height))
        for name in ["mToday", "labCard", "freeCard", "drillCard", "pracCard"]:
            tab = "[data-to=" + name + "]"
            tap(tab)
            assert page.is_visible("#" + name)
            assert page.get_attribute(tab, "aria-current") == "page"
            assert page.evaluate("""() => ['#menu','.panes','#menu .wrap','.jump'].every(s=>{
                const q=document.querySelector(s);return q.scrollWidth<=q.clientWidth+1
            })"""), (width, height, name)
        tap("#goPrac")
        assert not page.is_enabled("#goLine")
        assert page.eval_on_selector("#brief", "q=>q.scrollWidth<=q.clientWidth+1")
        tap("#bBack")
        print(f"OK {width}x{height}", flush=True)
    page.set_viewport_size(dict(width=390, height=844))
    tap("[data-to=mToday]")
    tap("#goRec")
    tap("#bBack")
    assert page.is_enabled("#goRec")
    tap("#toPractice")
    tap("#goPrac")
    for item in page.locator("#kit [data-k]").all():
        item.tap()
    assert page.is_enabled("#goLine")
    tap("#goLine")
    page.wait_for_selector("#breath.passive", timeout=60000)
    assert page.inner_text("#bSub") == ""
    assert page.evaluate("window.__LAB.G.mode") == "load"
    if page.is_visible("#radio.on"):
        assert not page.is_visible("#coach")
    page.evaluate("() => { const q = document.querySelector('#quit'); q.click(); q.click(); }")   # both taps at once: drawing the 3D lane without a graphics chip is too slow for two real taps in 2.5 s
    assert page.is_visible("#menu")
    for mode, sel in [("labCard", "#goLab"), ("freeCard", "#goFree")]:
        tap("[data-to=" + mode + "]")
        tap(sel)
        page.wait_for_selector("#quit")
        tap("#quit")
        tap("#quit")
        assert page.is_visible("#menu")
    page.emulate_media(reduced_motion="reduce")
    assert not page.is_visible("#replay")
    assert not page.evaluate("sensorLog")
    assert not errors, errors
    print("Journal persistence, menu, no sensor use until switched on, setup, exit and reduced motion OK")
    page.close()


if __name__ == "__main__":
    with sync_playwright() as playwright:
        chromium = playwright.chromium.launch(executable_path=os.getenv("CHROME") or None)
        run(chromium)
        chromium.close()
