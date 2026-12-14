"""Polish audit: open every screen at laptop and phone width, run the axe accessibility checks
(WCAG 2 A and AA), look for sideways overflow, and save full-page pictures to look over.

Usage: uv run --no-project --with playwright python scripts/audit.py <site> <out dir>
Needs `npm i` (axe-core is a dev dependency). Sample data only, in a fresh browser.
"""
import json
import pathlib
import re
import sys

from playwright.sync_api import sync_playwright

BASE = sys.argv[1].rstrip("/")
OUT = pathlib.Path(sys.argv[2])
OUT.mkdir(parents=True, exist_ok=True)
AXE = pathlib.Path("node_modules/axe-core/axe.min.js").read_text(encoding="utf-8")
SIZES = {"laptop": (1280, 860), "phone": (390, 844)}
report = {}


def check(page, name, size):
    page.wait_for_timeout(700)
    page.add_script_tag(content=AXE)
    res = page.evaluate("""async () => {
      const r = await axe.run(document, { runOnly: ['wcag2a', 'wcag2aa'], resultTypes: ['violations'] });
      return r.violations.map(v => ({ id: v.id, impact: v.impact, help: v.help, n: v.nodes.length,
        where: v.nodes.slice(0, 4).map(n => (n.target || []).join(' ') + ' :: ' + (n.failureSummary || '').split('\\n').slice(1, 2).join('')) }));
    }""")
    wide = page.evaluate("""() => {
      const W = document.documentElement.clientWidth;
      const out = [];
      for (const el of document.querySelectorAll('body *')) {
        const r = el.getBoundingClientRect();
        if (r.width && r.right > W + 1 && getComputedStyle(el).position !== 'fixed') out.push((el.className && typeof el.className === 'string' ? '.' + el.className.split(' ')[0] : el.tagName) + ' ' + Math.round(r.right));
      }
      return { scroll: document.documentElement.scrollWidth > W + 1, items: [...new Set(out)].slice(0, 8) };
    }""")
    page.screenshot(path=str(OUT / f"{size}-{name}.jpg"), type="jpeg", quality=70, full_page=True)
    report[f"{size}/{name}"] = {"axe": res, "overflow": wide}
    print(f"{size}/{name}: {len(res)} axe issues, overflow={wide['scroll']}", flush=True)


def tab(page, name):
    page.get_by_role("tab", name=re.compile("^" + name)).click()
    page.wait_for_timeout(400)


with sync_playwright() as p:
    browser = p.chromium.launch(channel="msedge")
    for size, (w, h) in SIZES.items():
        ctx = browser.new_context(viewport={"width": w, "height": h}, bypass_csp=True, locale="en-IN", timezone_id="Asia/Kolkata")
        page = ctx.new_page()
        page.goto(BASE + "/")
        page.wait_for_selector(".l-hero")
        page.wait_for_timeout(900)
        check(page, "landing", size)
        page.goto(BASE + "/#/new")
        page.wait_for_selector("#msg")
        check(page, "new-brief", size)
        page.goto(BASE + "/#/briefs")
        page.wait_for_selector("#briefs")
        check(page, "briefs-empty", size)
        page.goto(BASE + "/#/how")
        page.wait_for_selector("h1, h2")
        check(page, "how", size)
        page.goto(BASE + "/#/")
        page.get_by_role("button", name="Open the demo workspace").click()
        page.wait_for_selector(".waiting")
        check(page, "briefs-demo", size)
        page.goto(BASE + "/#/new")
        page.wait_for_selector("#msg")
        page.get_by_role("button", name="Tanglish website", exact=True).click()
        page.get_by_role("button", name=re.compile("^Review message")).click()
        page.wait_for_selector("role=tablist")
        for t in ["Review", "Questions", "Quote", "Brief", "Scope", "Payment", "History"]:
            tab(page, t)
            check(page, "brief-" + t.lower(), size)
        page.goto(BASE + "/#/b/demo_clinic")
        page.wait_for_selector("role=tablist")
        tab(page, "Payment")
        check(page, "clinic-payment", size)
        inv = page.get_by_role("link", name="Preview client page").last.get_attribute("href")
        page.goto(inv if inv.startswith("http") else BASE + "/" + inv)
        page.wait_for_selector("svg.qr")
        check(page, "client-invoice", size)
        page.goto(BASE + "/#/b/demo_bakery")
        page.wait_for_selector("role=tablist")
        tab(page, "Questions")
        link = page.get_by_role("link", name=re.compile("Preview client page")).first
        if link.count():
            href = link.get_attribute("href")
            page.goto(href if href.startswith("http") else BASE + "/" + href)
            page.wait_for_selector(".answer-opt")
            check(page, "client-answers", size)
        page.goto(BASE + "/#/b/demo_logo")
        page.wait_for_selector("role=tablist")
        tab(page, "Brief")
        sign = page.get_by_role("link", name="Preview client page").first
        if sign.count():
            href = sign.get_attribute("href")
            page.goto(href if href.startswith("http") else BASE + "/" + href)
            page.wait_for_selector("pre.agreement")
            check(page, "client-sign", size)
        ctx.close()
    browser.close()

(OUT / "report.json").write_text(json.dumps(report, indent=1), encoding="utf-8")
