from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
import os

from playwright.sync_api import expect, sync_playwright


def check():
    handler = partial(SimpleHTTPRequestHandler, directory="dist")
    with ThreadingHTTPServer(("127.0.0.1", 0), handler) as server, sync_playwright() as playwright:
        Thread(target=server.serve_forever, daemon=True).start()
        browser = playwright.chromium.launch(executable_path=os.getenv("CHROME_PATH"), args=["--no-sandbox"])
        Path("screenshots").mkdir(exist_ok=True)
        for width in (390, 768, 1440):
            page = browser.new_page(viewport={"width": width, "height": 900})
            errors = []
            page.on("pageerror", lambda error: errors.append(str(error)))
            page.route("**/api/state", lambda route: route.fulfill(status=401, json={"error":"Moderator sign-in required."}))
            page.goto(f"http://127.0.0.1:{server.server_port}")
            expect(page.locator("#mode")).to_have_text("Moderator access")
            expect(page.get_by_role("link", name="Add ClosedLoop to Telegram")).to_be_visible()
            expect(page.locator("#main")).to_be_hidden()
            page.evaluate("document.fonts.ready")
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), width
            page.screenshot(path=f"screenshots/{width}.png", animations="disabled")
            row = {"id":1,"name":"Member","body":"Registration link","created":1}
            for status, action in (("open","Claim request"), ("taken","Mark complete"), ("waiting",None), ("done",None)):
                row["status"] = status
                page.unroute("**/api/state")
                page.route("**/api/state", lambda route: route.fulfill(json={
                    "live": True, "moderator": "Alex", "queue": [row],
                    "health": {"receive":"Webhook","send":"Ready"}
                }))
                page.reload()
                expect(page.locator("#body")).to_have_text("Registration link")
                expect(page.locator("#history")).to_be_hidden()
                expect(page.locator("#tickets")).to_be_hidden()
                expect(page.locator("#confirm")).to_be_hidden()
                if action:
                    expect(page.locator("#act")).to_have_text(action)
                    expect(page.locator("#act")).to_be_visible()
                else:
                    expect(page.locator("#act")).to_be_hidden()
                if status == "done":
                    expect(page.locator("#state")).to_contain_text("Resolved")
                    page.screenshot(path=f"screenshots/admin-{width}.png")
            assert not errors, errors
            page.close()
        browser.close()


if __name__ == "__main__":
    check()

