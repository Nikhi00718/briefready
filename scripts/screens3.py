"""Capture the Round 3 product screenshots from the live site, and check two things only a real browser can:
the passkey approval (with a virtual authenticator) and opening offline.

Usage: uv run --no-project --with playwright python scripts/screens3.py https://briefready-bice.vercel.app docs/screens/r3 [voice.wav]
Uses the installed Microsoft Edge. Every brief is sample data made in a fresh browser; the voice file is a
computer-generated clip.
"""
import pathlib
import re
import sys

from playwright.sync_api import sync_playwright

BASE = sys.argv[1].rstrip("/")
OUT = pathlib.Path(sys.argv[2])
VOICE = sys.argv[3] if len(sys.argv) > 3 else None
OUT.mkdir(parents=True, exist_ok=True)
HIDE = "document.addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = '.toast{display:none!important}'; document.head.appendChild(s); });"


def shot(target, name, page=None):
    (page or target).wait_for_timeout(500)
    target.screenshot(path=str(OUT / f"{name}.jpg"), type="jpeg", quality=88)
    print("saved", name, flush=True)


def tab(page, name):
    page.get_by_role("tab", name=re.compile("^" + name)).click()
    page.wait_for_timeout(500)


def start(page, text=None, sample=None):
    page.goto(BASE + "/#/new")
    page.wait_for_selector("#msg")
    if sample:
        page.get_by_role("button", name=sample, exact=True).click()
    if text:
        page.locator("#msg").fill(text)
    page.get_by_role("button", name=re.compile("^Review message")).click()
    page.wait_for_selector("role=tablist")
    page.wait_for_timeout(900)
    page.evaluate("window.scrollTo(0,0)")


with sync_playwright() as p:
    browser = p.chromium.launch(channel="msedge")
    opts = dict(device_scale_factor=2, locale="en-IN", timezone_id="Asia/Kolkata")
    ctx = browser.new_context(viewport={"width": 1280, "height": 860}, bypass_csp=True, **opts)
    ctx.add_init_script(HIDE)
    page = ctx.new_page()
    errors = []
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)

    page.goto(BASE + "/")
    page.wait_for_selector(".l-hero")
    page.wait_for_timeout(900)
    shot(page, "01-home")

    start(page, sample="Tanglish website")
    page.wait_for_selector(".lang-card")
    page.evaluate("document.querySelector('.layout').scrollIntoView()")
    page.evaluate("window.scrollBy(0,-120)")
    shot(page, "02-tanglish")

    start(page, text="I run a pet grooming place. Need a site where people see our packages, read what other pet owners say and fix a time without calling me. No blog please. Budget 25000.")
    page.get_by_role("button", name="Run the AI second read").click()
    page.wait_for_function("document.body.innerText.toUpperCase().includes('AI, PASSED QUOTE LOCK')", timeout=40000)
    page.locator("#confirmed").scroll_into_view_if_needed()
    page.evaluate("window.scrollBy(0,-40)")
    shot(page, "03-ai")

    # Screenshot input: the cover tool, then a receipt on the image.
    page.goto(BASE + "/#/new")
    page.wait_for_selector(".media-row")
    page.get_by_role("button", name="More", exact=True).click()
    page.get_by_role("button", name="Sample screenshot").click()
    page.wait_for_selector(".media-list li", timeout=90000)
    page.get_by_role("button", name="Cover a face or name").click()
    page.wait_for_selector(".cover-area img")
    page.wait_for_timeout(600)
    b = page.locator(".cover-area").bounding_box()
    page.mouse.move(b["x"] + 5, b["y"] + 4)
    page.mouse.down()
    page.mouse.move(b["x"] + b["width"] * 0.5, b["y"] + b["height"] * 0.093, steps=8)
    page.mouse.up()
    shot(page.locator(".modal"), "04-cover", page)
    page.get_by_role("button", name="Save covered image").click()
    page.wait_for_selector(".modal", state="detached")
    page.get_by_role("button", name=re.compile("^Review message")).click()
    page.wait_for_selector(".media-receipt")
    page.locator(".receipt-note", has_text="20th January").locator(".media-receipt").click()
    page.wait_for_selector(".shot-box")
    shot(page.locator(".modal"), "05-image-receipt", page)

    if VOICE:
        page.goto(BASE + "/#/new")
        page.wait_for_selector(".media-row")
        page.wait_for_function("[...document.querySelectorAll('button')].some(b => b.textContent.trim().endsWith('Record') && !b.disabled)")
        page.locator(".media-row input[type=file]").set_input_files(VOICE)
        page.wait_for_selector(".media-list li", timeout=60000)
        page.get_by_role("button", name=re.compile("^Review message")).click()
        page.wait_for_selector(".media-receipt")
        page.locator("#confirmed").scroll_into_view_if_needed()
        page.evaluate("window.scrollBy(0,-60)")
        shot(page, "06-voice")

    # Demo workspace: board, client pages in Tamil and Hindi, relay, quote, agreement, history, invoice.
    page.goto(BASE + "/#/")
    page.get_by_role("button", name="Open the demo workspace").click()
    page.wait_for_selector(".waiting")
    page.wait_for_timeout(900)
    shot(page.locator(".waiting"), "07-waiting", page)

    start(page, sample="Tanglish website")
    page.get_by_role("button", name=re.compile("^Send client pages in")).click()
    page.wait_for_timeout(500)
    brief = page.url
    tab(page, "Questions")
    page.get_by_role("button", name=re.compile(r"^Share \d+ question")).click()
    page.wait_for_selector(".share-link input")
    link = page.locator(".share-link input").input_value()
    c = ctx.new_page()
    c.set_viewport_size({"width": 400, "height": 820})
    c.goto(link)
    c.wait_for_selector(".answer-opt")
    c.locator(".answer-opt").nth(1).click()
    shot(c, "08-client-tamil")
    for _ in range(8):
        if c.locator(".answer-opt").count():
            if not c.locator(".answer-opt[aria-pressed=true], .answer-opt.on").count():
                c.locator(".answer-opt").first.click()
        else:
            break
        c.locator("button.primary").last.click()
        c.wait_for_timeout(350)
    c.locator("button.primary").last.click()
    c.wait_for_timeout(2500)
    shot(c, "09-client-sent")
    print("client page says:", c.locator("main h1").inner_text())
    c.close()
    page.goto(BASE + "/#/briefs")
    page.reload()
    page.wait_for_selector(".arrived", timeout=30000)
    # Narrow, with some air around it, so it stays readable when printed small.
    page.set_viewport_size({"width": 620, "height": 860})
    page.add_style_tag(content=".arrived{padding:18px!important;background:#050309}")
    shot(page.locator(".arrived"), "10-arrived", page)
    page.set_viewport_size({"width": 1280, "height": 860})

    page.goto(BASE + "/#/b/demo_bakery")
    page.wait_for_selector("role=tablist")
    tab(page, "Quote")
    page.evaluate("window.scrollTo(0,0)")
    shot(page, "11-quote")

    # Agreement in Hindi, signed on the phone.
    page.goto(BASE + "/#/b/demo_bakery")
    page.wait_for_selector("role=tablist")
    tab(page, "Brief")
    page.get_by_label(re.compile("Agreed price")).fill("28000")
    page.get_by_role("button", name="Send for client sign-off").click()
    page.wait_for_timeout(1200)
    sign = page.get_by_role("link", name="Preview client page").first.get_attribute("href")
    c = ctx.new_page()
    c.set_viewport_size({"width": 400, "height": 820})
    c.goto(sign if sign.startswith("http") else BASE + "/" + sign)
    c.wait_for_selector("pre.agreement")
    shot(c, "12-sign-hindi")
    c.close()

    # Email: passkey approval with a virtual authenticator (a real WebAuthn ceremony).
    cdp = ctx.new_cdp_session(page)
    cdp.send("WebAuthn.enable")
    cdp.send("WebAuthn.addVirtualAuthenticator", {"options": {"protocol": "ctap2", "transport": "internal", "hasResidentKey": True, "hasUserVerification": True, "isUserVerified": True, "automaticPresenceSimulation": True}})
    page.get_by_role("button", name="Send by email").first.click()
    page.get_by_role("button", name="Set up passkey").click()
    page.wait_for_timeout(900)
    page.locator(".modal input[type=email]").fill("asha@example.com")
    page.get_by_role("button", name="Approve with passkey").click()
    page.wait_for_selector(".modal a[href^='mailto:']", timeout=10000)
    print("PASSKEY approved; link:", page.locator(".modal a[href^='mailto:']").inner_text())
    shot(page.locator(".modal"), "13-passkey", page)
    page.locator(".modal input").nth(1).fill("Changed subject")
    page.wait_for_timeout(300)
    print("after edit, approval dropped:", page.locator(".modal a[href^='mailto:']").count() == 0)
    page.keyboard.press("Escape")

    page.goto(BASE + "/#/b/demo_clinic")
    page.wait_for_selector("role=tablist")
    tab(page, "Scope")
    page.get_by_placeholder(re.compile("Can you also add")).fill("Can you also add 2 more pages and an online store? Small change only.")
    page.get_by_role("button", name="Check against the brief").click()
    page.get_by_role("button", name=re.compile("^Make a change order")).click()
    page.wait_for_timeout(700)
    shot(page.locator("#change-orders"), "14-change-order", page)
    tab(page, "Payment")
    inv = page.get_by_role("link", name="Preview client page").last.get_attribute("href")
    c = ctx.new_page()
    c.set_viewport_size({"width": 400, "height": 820})
    c.goto(inv if inv.startswith("http") else BASE + "/" + inv)
    c.wait_for_selector("svg.qr")
    shot(c, "15-invoice")
    c.close()
    print("console errors:", errors)

    # Offline: a normal context (no CSP bypass), visited once, then with the network off.
    off = browser.new_context(**opts)
    o = off.new_page()
    o.goto(BASE + "/#/new")
    o.wait_for_selector("#msg")
    o.wait_for_timeout(4000)
    o.reload()
    o.wait_for_timeout(4000)
    print("service worker:", o.evaluate("navigator.serviceWorker.controller && navigator.serviceWorker.controller.state"))
    off.set_offline(True)
    try:
        o.reload()
        o.wait_for_selector("#msg", timeout=8000)
        o.locator("#msg").fill("Need a website for my salon with online booking. Budget 20k.")
        o.get_by_role("button", name=re.compile("^Review message")).click()
        o.wait_for_selector("role=tablist", timeout=8000)
        print("OFFLINE works:", o.locator("main").inner_text()[:60].replace("\n", " "))
    except Exception as e:
        print("OFFLINE FAILED:", str(e)[:300])
    browser.close()
