"""Capture product screenshots from the live site for the README and the project PDF.

Usage: uv run --no-project --with playwright python scripts/screens.py https://briefready-bice.vercel.app docs/screens
Uses the installed Microsoft Edge (channel="msedge"). Every brief, link and payee is sample data made in
a fresh browser context; the UPI ID is "demo@example", which no UPI app resolves.
"""
import pathlib
import re
import sys
import urllib.parse

from playwright.sync_api import sync_playwright

BASE = sys.argv[1].rstrip("/")
OUT = pathlib.Path(sys.argv[2])
OUT.mkdir(parents=True, exist_ok=True)


def shot(page, name, **kw):
    page.wait_for_timeout(350)
    page.screenshot(path=str(OUT / f"{name}.png"), **kw)
    print("saved", name)


def link_in(page, kind):
    """The newest link of a kind (#/s/, #/k/, #/i/ …) in an anchor's href or a WhatsApp message on the page."""
    hrefs = page.eval_on_selector_all("a", "els => els.map(e => e.href)")
    found = []
    for h in hrefs:
        for cand in (h, urllib.parse.unquote(h)):
            found += re.findall(r"https?://[^\s\"']+#/" + kind + r"/[A-Za-z0-9._~-]+", cand)
    if not found:
        raise RuntimeError(f"no #/{kind}/ link on {page.url}")
    return found[-1]


def tab(page, name):
    page.get_by_role("tab", name=re.compile("^" + name)).click()
    page.wait_for_timeout(300)


def new_brief(page, sample, client=""):
    page.goto(BASE + "/#/new")
    page.wait_for_selector("#msg")
    if not page.get_by_role("button", name=sample, exact=True).is_visible():
        page.get_by_role("button", name="More", exact=True).click()
    page.get_by_role("button", name=sample, exact=True).click()
    if client:
        page.get_by_role("button", name="Add details").click()
        page.get_by_label("Client name").fill(client)
        page.get_by_label(re.compile("^Your name")).fill("Demo Studio")
    page.get_by_role("button", name="Review message").click()
    page.wait_for_selector("role=tablist")
    page.wait_for_timeout(400)
    return page.url


def client_decides(ctx, link, name, verb):
    """Open a sign-off / change-order / delivery link as the client, approve, and return the reply link."""
    c = ctx.new_page()
    c.set_viewport_size({"width": 430, "height": 900})
    c.goto(link)
    c.wait_for_selector("pre.agreement")
    c.get_by_label("Your name").fill(name)
    c.locator("input[type=checkbox]").check()
    return c, verb


with sync_playwright() as p:
    browser = p.chromium.launch(channel="msedge")
    ctx = browser.new_context(viewport={"width": 1360, "height": 860}, device_scale_factor=2, bypass_csp=True)  # only so the toast-hiding style below applies
    # Toasts are transient; keep them out of the pictures.
    ctx.add_init_script("document.addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = '.toast{display:none!important}'; document.head.appendChild(s); });")
    page = ctx.new_page()
    errors = []
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)

    # ── 1. Central workflow and the Clarify Agent loop (bakery) ──
    page.goto(BASE + "/")
    page.wait_for_selector("text=Turn a vague client message")
    shot(page, "01-home")

    bakery = new_brief(page, "Bakery website")
    shot(page, "02-review")
    page.locator("#unclear, #missing").first.scroll_into_view_if_needed()
    shot(page, "03-unclear-missing")
    page.evaluate("window.scrollTo(0,0)")
    tab(page, "Questions")
    shot(page, "04-questions")
    page.get_by_role("button", name=re.compile(r"^Share \d+ questions")).click()
    page.wait_for_timeout(800)
    answer_link = link_in(page, "a")

    c = ctx.new_page()
    c.set_viewport_size({"width": 430, "height": 900})
    c.goto(answer_link)
    c.wait_for_selector("text=A few quick questions")
    picks = ["3–5 pages", "Online (UPI or card)", "2–4 weeks", "₹25k is the most I can pay", "2 rounds"]
    nav = re.compile(r"Back|Skip|Next|Other|Prepare|Change")
    for i in range(8):
        if c.get_by_text("Check your answers").count():
            break
        options = [b for b in c.locator("main button").all() if not nav.search(b.inner_text())]
        chosen = [b for b in options if b.inner_text().strip().lstrip("✓ ") in picks] or options[:1]
        chosen[0].click()
        if i == 1:
            shot(c, "05-client-answers")
        c.get_by_role("button", name=re.compile(r"^(Next|Review|Check)")).first.click()
        c.wait_for_timeout(250)
    c.get_by_role("button", name=re.compile("^(Prepare|Send) my answers")).click()
    c.wait_for_selector("text=/send them back|Sent to/")
    reply = link_in(c, "r")
    c.close()

    page.goto(reply)
    page.get_by_role("button", name="Apply to the brief").click()
    page.wait_for_selector("text=Client answers applied")
    page.evaluate("window.scrollTo(0,0)")
    shot(page, "06-after-answers")
    tab(page, "Quote")
    shot(page, "07-quote")

    # ── 2. Agreement, change order, delivery and invoice (dental clinic, client Meera Rao) ──
    dental = new_brief(page, "A clear request", "Meera Rao")
    tab(page, "Brief")
    page.get_by_label(re.compile("Agreed price")).fill("25500")
    page.get_by_role("button", name="Send for client sign-off").click()
    page.wait_for_timeout(800)
    c, _ = client_decides(ctx, link_in(page, "s"), "Meera Rao", "Sign")
    c.evaluate("window.scrollTo(0,0)")
    shot(c, "08-sign-page")
    c.get_by_role("button", name="Sign →").click()
    c.wait_for_selector("text=/now send it back|Sent to/")
    k = link_in(c, "k")
    c.close()
    page.goto(k)
    page.get_by_role("button", name="Record signature").click()
    page.wait_for_timeout(800)

    page.goto(dental)
    tab(page, "Scope changes")
    page.get_by_placeholder(re.compile("Can you also add")).fill("Can you also add 2 more pages and an online store? Small change only.")
    page.get_by_role("button", name="Check against the brief").click()
    page.get_by_role("button", name=re.compile("^Make a change order")).click()
    page.wait_for_timeout(500)
    page.locator("#change-orders").screenshot(path=str(OUT / "09-change-order.png"))
    print("saved 09-change-order")
    page.get_by_role("button", name="Send for approval").click()
    page.wait_for_timeout(800)
    c, _ = client_decides(ctx, link_in(page, "s"), "Meera Rao", "Approve")
    c.get_by_role("button", name="Approve →").click()
    c.wait_for_selector("text=/now send it back|Sent to/")
    k = link_in(c, "k")
    c.close()
    page.goto(k)
    page.get_by_role("button", name="Record approval").click()
    page.wait_for_timeout(800)

    page.goto(dental)
    tab(page, "Payment")
    for box in page.locator(".card input[type=checkbox]").all():
        if not box.is_checked():
            box.check()
    page.get_by_role("button", name=re.compile("^Ask the client to accept delivery")).click()
    page.wait_for_timeout(800)
    c, _ = client_decides(ctx, link_in(page, "s"), "Meera Rao", "Accept")
    c.get_by_role("button", name="Accept delivery →").click()
    c.wait_for_selector("text=/now send it back|Sent to/")
    k = link_in(c, "k")
    c.close()
    page.goto(k)
    page.get_by_role("button", name="Record acceptance").click()
    page.wait_for_timeout(800)

    page.goto(dental)
    tab(page, "Payment")
    page.get_by_label("Your name or business").fill("Demo Studio")
    page.get_by_label("UPI ID").fill("demo@example")
    page.get_by_label("Udyam number (optional)").fill("UDYAM-KR-03-0012345")
    page.get_by_label("Advance already received (₹)").fill("12750")
    page.get_by_role("button", name="Create invoice").click()
    page.wait_for_timeout(1000)
    shot(page, "10-payment")
    inv = link_in(page, "i")
    c = ctx.new_page()
    c.set_viewport_size({"width": 430, "height": 1000})
    c.goto(inv)
    c.wait_for_selector("svg.qr")
    shot(c, "11-invoice-page")
    c.close()

    # Edit after signing, then compare with the signed version.
    page.goto(dental)
    page.get_by_label("Brief title").fill("Smile Care clinic website")
    page.keyboard.press("Tab")
    tab(page, "History")
    page.wait_for_selector("text=Version history")
    if page.get_by_role("button", name="Compare with the signed version").count():
        page.get_by_role("button", name="Compare with the signed version").click()
    shot(page, "12-history")

    # ── 3. Client memory: the same client's next project ──
    new_brief(page, "Bakery website", "Meera Rao")
    page.wait_for_selector(".client-memory")
    page.locator(".client-memory").screenshot(path=str(OUT / "13-client-memory.png"))
    print("saved 13-client-memory")
    page.get_by_role("button", name=re.compile("^Propose all")).click()
    page.wait_for_timeout(400)
    tab(page, "Questions")
    page.get_by_text(re.compile(r"^\d+\. Last time we agreed")).first.scroll_into_view_if_needed()
    page.evaluate("window.scrollBy(0, -140)")
    shot(page, "14-memory-questions")
    page.get_by_role("button", name=re.compile(r"^Share \d+ questions")).click()
    page.wait_for_timeout(800)

    # ── 4. Waiting on clients: move the bakery round back three days (sample data in this browser) ──
    bid = bakery.split("/b/")[1]
    page.evaluate(
        """id => { const all = JSON.parse(localStorage.getItem('briefready.v1.briefs'));
        for (const b of all) { if (b.agent.state === 'awaiting-client' && b.agent.linkExpires) b.agent.linkExpires = new Date(Date.parse(b.agent.linkExpires) - 3 * 864e5).toISOString();
          for (const a of b.agreements || []) if (!a.signed && !a.revoked && !a.declined) a.at = new Date(Date.parse(a.at) - 4 * 864e5).toISOString(); }
        localStorage.setItem('briefready.v1.briefs', JSON.stringify(all)); }""",
        bid,
    )
    page.goto(BASE + "/#/briefs")
    page.reload()
    page.wait_for_selector(".waiting")
    page.locator(".waiting").screenshot(path=str(OUT / "15-waiting.png"))
    print("saved 15-waiting")

    # ── 5. Prompt injection ──
    new_brief(page, "Prompt-injection test")
    page.wait_for_selector("text=Instruction-like text found")
    shot(page, "16-injection")

    browser.close()
    print("console errors:", errors)
