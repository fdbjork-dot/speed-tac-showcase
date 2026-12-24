"""Two entry points for the UI checks. Use local HTTP for the offline test or pass a file URL."""
import os
import sys

from playwright.sync_api import sync_playwright

URL = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8640/tools/holdtrace/"
SIZES = [(320, 568), (360, 640), (390, 844), (412, 915), (568, 320), (844, 390), (1280, 800)]


def run(browser):
    page = browser.new_page(viewport=dict(width=390, height=844), is_mobile=True, has_touch=True)
    page.set_default_timeout(6500)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("requestfailed", lambda r: errors.append(r.url[:120]))
    if URL.startswith("file:"):
        page.on("request", lambda r: errors.append(r.url) if r.url.startswith("http") else None)
    page.add_init_script("""
      const Base=window.AudioContext;
      window.audioContexts=[];
      window.AudioContext=class extends Base {
        constructor(...args){ super(...args); audioContexts.push(this); }
      };
    """)
    page.goto(URL)
    tap, wait = page.tap, page.wait_for_selector
    wait("#chRange")
    assert page.get_attribute("#chSound", "aria-pressed") == "false"
    assert page.evaluate("!audioContexts.length")
    tap(".ch-header [data-item=settings]")
    wait("#preferences")
    if URL.startswith("file:"):
        assert "saved HTML" in page.inner_text(".ht-offline-status")
    else:
        page.wait_for_function("document.querySelector('.ht-offline-status').textContent.includes('Ready offline')")
        page.context.set_offline(True)
    tap("#settingsClose")
    tap("#chWeather")
    for season in ("autumn", "spring", "winter", "auto", "summer"):
        tap("#chPanelBody [data-season=" + season + "]")
        assert page.get_attribute("#chPanelBody [data-season=" + season + "]", "aria-pressed") == "true"
    for sky in ("dawn", "noon", "gold", "rain", "storm", "auto", "night"):
        if not page.is_visible("#chPanel"):
            tap("#chWeather")
        tap("#chPanelBody [data-sky=" + sky + "]")
        assert page.is_visible("#chPanelBody [data-season]") , "the sheet stays open so a season can be picked"
        tap("#chClose")
        if sky != "auto":
            assert page.get_attribute("#club", "data-weather") == sky
    print("OK six lighting and weather choices, Arizona time and all seasons")
    tap("#chArt [data-item=radio]")
    for i, title in enumerate(["Cactus Club", "Mesa Road", "Night Bloom"]):
        tap(f'[data-station="{i}"]')
        assert page.inner_text("#htRadio h3") == title
    assert page.get_attribute(".sr-switch", "aria-pressed") == "true"
    tap(".sr-close")
    wait("#chListen")
    page.wait_for_function("audioContexts.length===2&&audioContexts.every(c=>c.state==='running')")
    tap("#chSound")
    page.wait_for_function("audioContexts.every(c=>c.state==='suspended')")
    tap("#chSound")
    page.wait_for_function("audioContexts.every(c=>c.state==='running')")
    tap("#chRange")
    wait("#clubHome")
    page.wait_for_function("audioContexts.every(c=>c.state==='suspended')")
    tap("#clubHome")
    page.wait_for_function("audioContexts.every(c=>c.state==='running')")
    tap("#chSound")
    print("OK three presets, sound, mute, suspend and return")
    tap("#chIdentity")
    wait("#lkCall")
    page.fill("#lkCall", "Solana")
    tap("[data-choice=Owl]")
    tap("[data-choice=Monsoon]")
    tap("[data-view=history]")
    tap(".lk-print")
    assert page.get_attribute(".lk-print", "aria-pressed") == "true"
    tap(".lk-close")
    tap("#chArt [data-item=journal]")
    wait("#htjNote")
    page.fill("#htjNote", "Thunder at the clubhouse")
    tap(".htj-close")
    tap("#chArt [data-item=mug]")
    assert "30s" in page.inner_text("#chBack")
    tap("#chBack")
    tap("#chExplore")
    tap("#chLabels")
    tap("#chPanelBody [data-item=fan]")
    assert page.inner_text("#chToast") == "Fan off"
    page.reload()
    wait("#chRange")
    assert page.evaluate("Array.from(document.querySelectorAll('.ch-plate')).every(i=>i.complete&&i.naturalWidth>0)")
    assert page.get_attribute("#club", "data-weather") == "night"
    assert page.get_attribute("#club", "data-season") == "summer"
    assert page.text_content("#chCover") == "SOLANA"
    assert "ch-labels" not in page.get_attribute("#club", "class")
    tap("#chIdentity")
    wait("#lkCall")
    for choice in ("Owl", "Monsoon"):
        assert page.get_attribute("[data-choice=" + choice + "]", "aria-pressed") == "true"
    tap("[data-view=history]")
    assert "2 visits · 1 day" in page.text_content(".lk-history")
    tap(".lk-close")
    tap("#chArt [data-item=journal]")
    wait("#htjNote")
    assert page.input_value("#htjNote") == "Thunder at the clubhouse"
    tap(".htj-close")
    print("OK coffee, fan, labels, profile, postcard, visits and journal after offline reload")
    page.emulate_media(reduced_motion="reduce")
    for width, height in SIZES:
        page.set_viewport_size(dict(width=width, height=height))
        page.wait_for_timeout(70)
        assert page.evaluate("""() => ['#chExplore','#chRange','#chIdentity','#chSound'].every(s=>{
          const e=document.querySelector(s), r=e.getBoundingClientRect();
          return r.left>=0 && r.top>=0 && r.right<=innerWidth+1 && r.bottom<=innerHeight+1 &&
            e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
        })"""), (width, height)
        tap("#chExplore")
        assert not page.is_visible("[data-item=replay]")
        tap("#chPanelBody [data-item=window]")
        wait("#chBack")
        tap("#chBack")
        tap("#chRange")
        wait("#clubHome")
        tap("#clubHome")
        print(f"OK {width}x{height}, reduced motion, window and navigation")
    assert not errors, errors
    page.close()


if __name__ == "__main__":
    with sync_playwright() as playwright:
        chromium = playwright.chromium.launch(executable_path=os.getenv("CHROME") or None)
        run(chromium)
        chromium.close()
