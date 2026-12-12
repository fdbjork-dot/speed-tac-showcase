"""Touch-only browser regression. Pass the bundled HTML URL or an HTTP game URL.
Uses Chromium touch dispatch. It never starts a scored session or touches an action button.
"""
import os
import sys
from playwright.sync_api import sync_playwright

URL = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8640/tools/holdtrace/"
SIZES = [(320, 568), (360, 640), (375, 667), (390, 844), (412, 915), (430, 932),
         (568, 320), (667, 375), (812, 293), (844, 390), (915, 412), (1024, 540), (768, 1024)]


def controls(browser):
    page = browser.new_page(viewport=dict(width=390, height=844), is_mobile=True, has_touch=True)
    page.set_default_timeout(5000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("requestfailed", lambda r: errors.append(r.url[:130]))
    page.goto(URL)
    tap, read = page.tap, page.inner_text
    cdp = page.context.new_cdp_session(page)

    def touch(kind, x=None, y=None):
        points = [] if x is None else [dict(id=1, x=x, y=y)]
        cdp.send("Input.dispatchTouchEvent", dict(type="touch" + kind, touchPoints=points))

    def swipe(dx, dy=0, pad="#tpGrip", interrupt=False, steps=5):
        r = page.locator(pad).bounding_box()
        x = r["x"] + r["width"] * (.23 if dx > 0 else .77)
        y = r["y"] + r["height"] / 2
        touch("Start", x, y)
        for n in range(1, steps+1):
            touch("Move", x + dx*n/steps, y + dy*n/steps)
        touch("Cancel" if interrupt else "End")
        page.wait_for_timeout(55)

    def check_layout(w, h, panel, left):
        page.set_viewport_size(dict(width=w, height=h))
        page.wait_for_timeout(90)
        if panel:
            bounds = page.evaluate("""() => {
              const r=tpGrip.getBoundingClientRect();
              return [thumbPanel.scrollWidth-thumbPanel.clientWidth,
                tpSave.getBoundingClientRect().bottom-innerHeight, r.width, r.height,
                r.x+r.width/2 < innerWidth/2];
            }""")
            assert bounds[0] <= 1 and bounds[2] >= 100 and bounds[3] >= 44, (w, h, bounds)
            if h >= 320:
                assert bounds[1] <= 1, (w, h, bounds)
            assert bounds[4] == left, (w, h, bounds)
        else:
            pads = page.evaluate("""() => ['thumbPan','breath','trig','quit'].map(id=>{
              const el=document.getElementById(id),r=el.getBoundingClientRect();
              const clear=[.13,.5,.87].every(x=>[.16,.5,.84].every(y=>
                el.contains(document.elementFromPoint(r.x+r.width*x,r.y+r.height*y))));
              return [id,r.width,r.height,clear,r.x+r.width/2<innerWidth/2];
            })""")
            assert all(wd >= 44 and ht >= 44 and clear for _, wd, ht, clear, _ in pads), (w, h, pads)
            # Upright, the drag pad sits under the aiming thumb, opposite the trigger hand. On its side the
            # phone keeps the pad under the trigger, on the hand's own edge.
            assert pads[0][4] == (left if w > h and h <= 640 else not left), (w, h, pads)

    tap(".ch-header [data-item=settings]")
    tap("#preferences [data-thumb-open]")
    page.wait_for_timeout(260)
    for left in [False, True]:
        tap('[data-hand="left"]' if left else '[data-hand="right"]')
        for w, h in SIZES:
            check_layout(w, h, True, left)
        page.set_viewport_size(dict(width=390, height=844))
        page.wait_for_timeout(180)
    print("OK controls dialog, both hands and", len(SIZES), "viewports")
    tap("#tpReset")
    tap("#tpFit")
    swipe(-80, interrupt=True)
    swipe(-7)
    swipe(-20, 58)
    assert read("#tpChip") == "Swipe 1 of 3"
    for n in (79, -81, -129):
        swipe(n)
    assert read("#tpValue") == "120%", read("#tpValue")
    swipe(-50)
    assert (read("#tpFinger"), read("#tpView")) == ("50 px", "60 px")
    swipe(50, pad="#tpArt")
    assert read("#tpView") == "60 px"
    assert page.evaluate("localStorage.getItem('ht_thumb_v1')") is None
    tap("#tpCompare")
    # One overshoot and an extra lift before completing the three matching pairs.
    swipe(-84)
    assert read("#tpChip") == "Keep going"
    swipe(16)
    for n in [-68/1.2, 40/1.2, 40, -100, -100/1.2]:
        swipe(n)
    assert "1 extra lift · 1 overshoot" in read("#tpChoices"), read("#tpChoices")
    tap("#tpChoices button:last-child")
    assert read("#tpValue") == "120%"
    tap("[data-hand=left]")
    tap("#tpClose")
    assert page.evaluate("localStorage.getItem('ht_thumb_v1')") is None
    tap("#settingsClose")
    tap("#chRange")
    tap("#mToday [data-thumb-open]")
    assert read("#tpValue") == "100%"
    assert page.get_attribute("[data-hand=right]", "aria-pressed") == "true"
    tap("#tpCompare")
    assert "Variable" in read("#tpChoices")
    tap("#tpFit")
    tap("#tpMore")
    tap("[data-response=variable]")
    tap("[data-hand=left]")
    tap("#tpSave")
    page.reload()
    tap("#chRange")
    tap("#toPractice")
    tap("#pracCard [data-thumb-open]")
    assert read("#tpValue") == "105%"
    for choice in ["[data-hand=left]", "[data-response=variable]"]:
        assert page.get_attribute(choice, "aria-pressed") == "true"
    tap("#tpClose")
    print("OK fit, outlier rejection, canceled touches, comparison, discard and save/reopen")

    # Read only the screen coordinates on the unscored fixture. The lock check changes a
    # flag for the duration of a synchronous pointer replay and immediately restores it.
    page.evaluate("""() => {
      localStorage.setItem('ht_free_optic',JSON.stringify('red_dot'));
      localStorage.setItem('ht_thumb_v1',JSON.stringify({percent:125,response:'direct'}));
    }""")
    page.goto(URL + ("&" if "?" in URL else "?") + "fast=1")
    page.evaluate("()=>{__LAB.startFree()}")
    page.wait_for_selector("#thumbPan")
    page.wait_for_timeout(300)
    for left in [True, False]:
        page.evaluate("v=>app.classList.toggle('lefty',v)", left)
        for w, h in SIZES:
            check_layout(w, h, False, left)
        page.set_viewport_size(dict(width=390, height=844))
        page.wait_for_timeout(100)
        page.evaluate("""() => {
            window.pos=()=>-__LAB.S.aim.x*__LAB.info().ppm;
            window.shift=pos();window.clicks=0;
            document.addEventListener('click',()=>window.clicks++,{capture:true,once:true});
        }""")
        direction = 1 if left else -1
        swipe(152*direction, pad="#thumbPan")
        page.wait_for_timeout(120)
        assert abs(page.evaluate("pos()-shift")-190*direction) < .1
        assert page.evaluate("clicks===0 && !thumbPan.classList.contains('tp-touch')")
        swipe(-152*direction, pad="#scope")
        assert abs(page.evaluate("pos()-shift")) < .1
    print("OK both live pad layouts, no cross-button press, same drag on view and pad")
    lock = page.evaluate("""() => {
      const one = flag => {
        const lab=window.__LAB, save=lab.G.record;
        const before=pos();
        try {
          lab.G.record=flag;
          for(const [kind,x] of [['down',302],['move',278],['up',278]]){
            thumbPan.dispatchEvent(new PointerEvent('pointer'+kind,{bubbles:true,button:0,
              buttons:kind==='up'?0:1,clientX:x,clientY:675,pointerId:42,pointerType:'touch'}));
          }
          return Math.round(pos()-before);
        } finally {lab.G.record=save;}
      };
      return [one(false),one(true),one(false),__LAB.info().shots,__LAB.G.record];
    }""")
    assert lock == [-30, -24, -30, 0, False], lock
    print("OK fixed response guard, no record started and no game actions")
    page.close()
    assert not errors, errors


if __name__ == "__main__":
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=os.getenv("CHROME"))
        controls(browser)
        browser.close()
