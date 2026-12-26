"""Run against a disposable CodeDuel database and a locally served frontend."""
import os
from pathlib import Path
from uuid import uuid4
from playwright.sync_api import sync_playwright, expect

base = os.environ.get("CODEDUEL_URL", "http://127.0.0.1:5173")
shots = Path("docs/screenshots")
shots.mkdir(parents=True, exist_ok=True)
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get("CHROMIUM_PATH"), args=["--no-sandbox"])
    a, b = [browser.new_context(viewport={"width":1440,"height":960}).new_page() for _ in range(2)]
    errors = []
    def inspect_response(response):
        if response.status >= 400 and "/api/" in response.url:
            print(response.status, response.url, flush=True)
    for page in [a, b]:
        page.on("response", inspect_response)
        page.on("pageerror", lambda error: errors.append(str(error)))
    a.goto(base)
    expect(a.get_by_role("heading", name="Your code. Their code. One winner.")).to_be_visible()
    a.mouse.move(900, 200)
    a.screenshot(path=shots/"landing.png", full_page=True)
    a.set_viewport_size({"width":390,"height":844})
    a.emulate_media(reduced_motion="reduce")
    assert a.evaluate("document.documentElement.scrollWidth <= innerWidth")
    a.screenshot(path=shots/"mobile.png", full_page=True)
    a.set_viewport_size({"width":1440,"height":960})
    a.keyboard.press("Control+k")
    a.get_by_label("Search commands").fill("practice")
    a.keyboard.press("Enter")
    expect(a.get_by_role("link",name="Signal Streak EASY")).to_be_visible()
    a.screenshot(path=shots/"library.png",full_page=True)
    a.get_by_label("Search problems").fill("Signal")
    a.get_by_role("link",name="Signal Streak EASY").click()
    a.get_by_label("Editor language").select_option("python")
    a.locator(".monaco-editor").wait_for()
    a.locator(".view-lines").first.click()
    a.keyboard.press("Control+End")
    a.keyboard.type("print(42)")
    expect(a.get_by_text("Saved on this device")).to_be_visible()
    a.reload()
    a.get_by_label("Editor language").select_option("python")
    expect(a.locator(".view-lines").first).to_contain_text("print(42)")
    a.get_by_role("button",name="Focus editor").click()
    expect(a.get_by_role("button",name="Exit focus")).to_be_visible()
    a.keyboard.press("Escape")
    expect(a.get_by_role("button",name="Focus editor")).to_be_visible()
    a.get_by_label("Problem panel width").fill("38")
    a.screenshot(path=shots/"studio.png",full_page=True)
    suffix=uuid4().hex[:5]
    names=["vector_"+suffix,"lambda_"+suffix]
    for page,name in zip([a,b],names):
        page.goto(base+"/register")
        for field,value in zip(page.locator("form input").all(),[name,name+"@example.test","local-browser-test","local-browser-test"]):
            field.fill(value)
        page.get_by_role("button",name="Sign Up").click()
        expect(page.get_by_role("button",name="Find opponent")).to_be_enabled()
    a.get_by_label("Match type").select_option("casual")
    a.get_by_role("button",name="Find opponent").click()
    a.get_by_role("button",name="Cancel search").click()
    a.get_by_role("button",name="Find opponent").click()
    b.get_by_label("Match type").select_option("casual")
    b.get_by_role("button",name="Find opponent").click()
    for page,other in [(a,names[1]),(b,names[0])]:
        expect(page.get_by_role("heading",name=other)).to_be_visible(timeout=12000)
    a.reload()
    expect(a.get_by_role("heading",name=names[1])).to_be_visible()
    a.locator(".monaco-editor").wait_for()
    a.bring_to_front()
    a.route("**/api/arena",lambda route: route.abort("internetdisconnected"))
    expect(a.locator("main").get_by_role("alert")).to_contain_text("Reconnecting",timeout=15000)
    a.unroute("**/api/arena")
    expect(a.locator("main").get_by_role("alert")).to_have_count(0,timeout=15000)
    a.screenshot(path=shots/"paired.png",full_page=True)
    a.get_by_role("button",name="End session").click()
    expect(b.get_by_role("button",name="Find opponent")).to_be_visible(timeout=12000)
    b.goto(base+"/profile")
    b.locator("summary").first.click()
    expect(b.get_by_text("Matched ·",exact=False)).to_be_visible()
    b.get_by_role("button",name="Matched ·",exact=False).click()
    expect(b.get_by_text("joined the workspace.",exact=False)).to_be_visible()
    with b.expect_download() as download:
        b.get_by_role("button",name="Save achievement card",exact=False).click()
    assert download.value.suggested_filename.endswith(".png")
    b.screenshot(path=shots/"profile.png",full_page=True)
    b.goto(base+"/leaderboard")
    expect(b.get_by_text(names[0],exact=True)).to_be_visible()
    b.screenshot(path=shots/"leaderboard.png",full_page=True)
    b.goto(base+"/admin")
    expect(b).to_have_url(base+"/")
    prior_session = next(c["value"] for c in b.context.cookies() if c["name"] == "__session")
    assert b.request.post(base + "/api/arena",data={}).status == 403
    b.get_by_role("button",name="Sign out").click()
    b.get_by_role("link",name="Sign in").click()
    assert b.request.get(base+"/api/arena", headers={"Cookie":"__session="+prior_session}).status == 401
    b.screenshot(path=shots/"login.png",full_page=True)
    b.get_by_label("Username",exact=True).fill(names[1])
    b.get_by_label("Password",exact=True).fill("local-browser-test")
    b.get_by_role("button",name="Log In").click()
    expect(b.get_by_role("button",name="Find opponent")).to_be_enabled()
    assert not errors, errors
    print("PASS: landing, mobile, command search, problem search, editor persistence, registration, queue cancellation, pairing, reconnect, close, history, leaderboard, admin route")
    browser.close()
