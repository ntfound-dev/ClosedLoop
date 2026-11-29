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
        browser = playwright.chromium.launch(executable_path=os.getenv("CHROME_PATH"), args=["--no-sandbox", "--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"])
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
            for status, action in (("open","I’ll handle this"), ("taken","Ask for confirmation"), ("waiting",None), ("done",None)):
                row["status"] = status
                page.unroute("**/api/state")
                page.route("**/api/state", lambda route: route.fulfill(json={
                    "live": True, "moderator": "Alex", "adminId":"7", "group":"-101", "groupTitle":"team", "voiceEnabled":True, "queue": [row],
                    "health": {"receive":"Webhook","send":"Ready"}
                }))
                page.reload()
                expect(page.locator("#page-title")).to_have_text("G2 browser preview")
                expect(page.locator("#glass-preview")).to_be_visible()
                expect(page.locator("#glass-message")).to_have_text("Registration link")
                expect(page.locator("#ticket-detail, #view-switch")).to_have_count(0)
                expect(page.locator("#glass-status")).to_have_text({"open":"Unassigned", "taken":"Help is on the way", "waiting":"Awaiting confirmation", "done":"Resolved"}[status])
                expect(page.locator("#history")).to_be_hidden()
                if status == "waiting":
                    page.locator("#activity summary").click()
                    expect(page.locator("#history .timeline-pending")).to_contain_text("Awaiting confirmation")
                    expect(page.locator("#history .timeline-event:not(.timeline-pending)")).to_have_count(1)
                    page.locator("#activity summary").click()
                expect(page.locator("#tickets")).to_be_hidden()
                expect(page.locator("#confirm")).to_be_hidden()
                expect(page.locator("#mic")).to_be_visible()
                expect(page.locator("#group-picker button[aria-pressed=true] .group-name")).to_have_text("team")
                expect(page.locator("#group-picker select")).to_have_count(0)
                assert "Member" in page.locator("#group-people").text_content()
                if status == "open":
                    page.locator("#group-settings summary").click()
                    expect(page.locator("#delivery-state")).to_have_text("No pending replies")
                    expect(page.locator("#receive-state")).to_have_text("Via Telegram webhook")
                    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), width
                    page.locator("#group-settings summary").click()
                if action:
                    expect(page.locator("#mic")).to_be_enabled()
                    expect(page.locator("#act")).to_have_text(action)
                    expect(page.locator("#act")).to_be_visible()
                else:
                    expect(page.locator("#mic")).to_be_enabled()
                    expect(page.locator("#act")).to_be_hidden()
                if status == "done":
                    expect(page.locator("#glass-status")).to_contain_text("Resolved")
                    page.screenshot(path=f"screenshots/admin-{width}.png")
            page.goto(f"http://127.0.0.1:{server.server_port}/?view=g2")
            expect(page.locator("#glass-preview")).to_contain_text("Registration link")
            expect(page.locator("#glass-preview")).to_contain_text("Resolved")
            expect(page.locator("#mic")).to_be_visible()
            expect(page.locator("#mic")).to_be_enabled()
            expect(page.locator("#act")).to_be_hidden()
            expect(page.locator("#ticket-detail, #view-switch")).to_have_count(0)
            result = page.locator(".voice-controls #voice-result")
            clips = [
                ({"action":"status"}, "Ticket #1 · Resolved"),
                ({"action":None,"heard":"next ticket previous ticket"}, "Heard “next ticket previous ticket”. No action taken."),
            ]
            for reply, notice in clips:
                page.route("**/api/voice", lambda route, answer=reply: route.fulfill(json=answer))
                page.get_by_role("button", name="Use microphone").click()
                expect(result).to_be_empty()
                expect(page.locator("#mic-level")).to_be_visible()
                page.wait_for_function("document.querySelector('#mic-meter').value > 0")
                with page.expect_response(lambda response: response.url.endswith("/api/voice") and response.request.method == "POST"):
                    page.get_by_role("button", name="Stop and send").click()
                expect(result).to_have_text(notice)
                expect(page.locator("#glass-status")).to_have_text("Resolved")
                expect(page.locator("#error")).to_be_empty()
                page.unroute("**/api/voice")
            if width == 1440:
                row["status"] = "open"
                row["claimant_name"] = "Alex"
                def moderator_action(route):
                    transition = {"take": ("open", "taken"), "finish": ("taken", "waiting")}
                    action = route.request.url.rsplit("/", 1)[-1]
                    before, after = transition[action]
                    assert route.request.method == "POST"
                    assert route.request.headers["x-group"] == "-101"
                    assert row["status"] == before
                    row["status"] = after
                    route.fulfill(json={"ok": True})
                page.route("**/api/1/take", moderator_action)
                page.route("**/api/1/finish", moderator_action)
                page.reload()
                page.get_by_role("button", name="I’ll handle this", exact=True).click()
                page.get_by_role("button", name="Ask for confirmation", exact=True).click()
                expect(page.locator("#glass-status")).to_have_text("Awaiting confirmation")
                expect(page.locator("#confirm")).to_be_hidden()
                # Simulate the backend state after the requester confirms in Telegram.
                row["status"] = "done"
                expect(page.locator("#glass-status")).to_contain_text("Resolved", timeout=20000)
            assert not errors, errors
            page.close()
        # A temporary login failure keeps the grant. Replaying a spent grant may
        # resume only an already authenticated session for this user and group.
        page = browser.new_page(viewport={"width": 390, "height": 840})
        grant = "-101.7.9999999999999." + "a" * 64
        url = f"http://127.0.0.1:{server.server_port}/#login={grant}"
        page.route("**/api/login", lambda route: route.fulfill(status=503, json={}))
        page.goto(url)
        expect(page.get_by_role("button", name="Retry sign-in")).to_be_visible()
        assert "#login=" in page.url
        page.unroute("**/api/login")
        page.route("**/api/login", lambda route: route.fulfill(status=401, json={"error":"This sign-in link has already been used."}))
        state = {"group":"-102", "adminId":"7", "live":True, "moderator":"Alex", "queue":[], "health":{"receive":"Webhook","send":"Ready"}}
        page.route("**/api/state", lambda route: route.fulfill(json=state))
        page.get_by_role("button", name="Retry sign-in").click()
        expect(page.locator("#login-renew")).to_have_attribute("href", "https://t.me/ClosedLoopDemo_bot?start=inbox_101")
        expect(page.locator("#main")).to_be_hidden()
        assert "#login=" not in page.url
        state["group"] = "-101"
        page.goto("about:blank")
        page.goto(url)
        expect(page.locator("#main")).to_be_visible()
        assert "#login=" not in page.url
        page.close()
        context = browser.new_context()
        url = f"http://127.0.0.1:{server.server_port}/g2/index.html"
        context.route("**/api/g2/pair", lambda route: route.fulfill(json={"token":"test-session"}))
        def device_state(route):
            assert route.request.headers.get("authorization") == "Bearer test-session"
            route.fulfill(json={"live":True, "moderator":"Alex", "queue":[],
                                "health":{"receive":"Webhook","send":"Ready"}})
        context.route("**/api/g2/state", device_state)
        page = context.new_page()
        page.goto(url)
        page.locator("#pair-code").fill("test-code")
        page.get_by_role("button", name="Connect", exact=True).click()
        expect(page.locator("#main")).to_be_visible()
        page.close()
        page = context.new_page()
        page.goto(url)
        expect(page.locator("#main")).to_be_visible()
        page.get_by_text("Telegram group", exact=True).click()
        page.locator("#change-group").click()
        expect(page.locator("#pair-form")).to_be_visible()
        context.close()
        browser.close()


if __name__ == "__main__":
    check()

