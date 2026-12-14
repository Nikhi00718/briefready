"""Capture product screenshots from the live site for the README and the project PDF.

Usage: uv run --no-project --with playwright python scripts/screens.py https://briefready-bice.vercel.app docs/screens
Uses the installed Microsoft Edge (channel="msedge").
"""
import pathlib
import sys

from playwright.sync_api import sync_playwright

BASE = sys.argv[1].rstrip("/")
OUT = pathlib.Path(sys.argv[2])
OUT.mkdir(parents=True, exist_ok=True)


def shot(page, name, **kw):
    page.screenshot(path=str(OUT / f"{name}.png"), **kw)
    print("saved", name)


with sync_playwright() as p:
    browser = p.chromium.launch(channel="msedge")
    ctx = browser.new_context(viewport={"width": 1360, "height": 860}, device_scale_factor=2)
    page = ctx.new_page()
    errors = []
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)

    page.goto(BASE + "/")
    page.wait_for_selector("text=Turn a vague client message")
    page.wait_for_timeout(1500)
    shot(page, "01-home")

    page.get_by_role("link", name="Start brief").first.click()

    page.get_by_role("button", name="Bakery website").click()
    page.get_by_role("button", name="Review message").click()
    page.wait_for_selector("text=Confirmed requirements")
    page.wait_for_timeout(400)
    shot(page, "02-review")

    page.locator("#unclear").scroll_into_view_if_needed()
    page.wait_for_timeout(300)
    shot(page, "03-unclear-missing")

    page.locator("#questions").scroll_into_view_if_needed()
    page.wait_for_timeout(300)
    shot(page, "04-questions")

    page.get_by_role("button", name="Share 5 questions with the client →").click()
    page.wait_for_selector("text=is ready to send")
    shot(page, "05-share")
    link = page.locator(".modal .code").first.inner_text().strip()
    page.get_by_role("button", name="Close").click()

    client = ctx.new_page()
    client.set_viewport_size({"width": 420, "height": 900})
    client.goto(link)
    client.wait_for_selector("text=A few quick questions")
    for label in ["3–5 pages", "Online (UPI or card)", "2–4 weeks", "2 rounds", "₹25k is the most I can pay"]:
        client.get_by_role("button", name=label, exact=True).click()
    client.evaluate("window.scrollTo(0, 0)")
    client.wait_for_timeout(200)
    shot(client, "06-client-answers")
    client.get_by_role("button", name="Done — send my answers").click()
    client.wait_for_selector("text=One last step")
    shot(client, "07-client-send")
    client.get_by_text("See the message").click()
    message = client.locator("pre.code").inner_text()
    reply = message.split("Open to update the brief: ")[1].strip()

    page.goto(reply)
    page.wait_for_selector("text=Apply to the brief")
    shot(page, "08-reply")
    page.get_by_role("button", name="Apply to the brief").click()
    page.wait_for_selector("text=Confirmed requirements")
    page.wait_for_timeout(500)
    shot(page, "09-after-answers")

    page.locator("#deliverables").scroll_into_view_if_needed()
    page.wait_for_timeout(300)
    shot(page, "10-deliverables")

    page.locator("#scope-guard").scroll_into_view_if_needed()
    page.get_by_role("button", name="Use an example").click()
    page.get_by_role("button", name="Check against the brief").click()
    page.wait_for_selector("text=New work")
    page.locator("#scope-guard").scroll_into_view_if_needed()
    page.wait_for_timeout(300)
    shot(page, "11-scope-guard")

    page.evaluate("window.scrollTo(0,0)")
    page.get_by_role("button", name="Document (edit)").click()
    page.wait_for_selector("text=Brief document")
    shot(page, "12-document")
    page.get_by_role("button", name="Close").click()

    page.goto(BASE + "/#/new")
    page.get_by_role("button", name="Prompt-injection test").click()
    page.get_by_role("button", name="Review message").click()
    page.wait_for_selector("text=Instruction-like text found")
    page.wait_for_timeout(300)
    shot(page, "13-injection")

    browser.close()
    print("console errors:", errors)
