"""Run against a disposable CodeDuel database and a locally served frontend."""
import os
from datetime import datetime, timedelta
from pathlib import Path
from uuid import uuid4
from playwright.sync_api import sync_playwright, expect
from accessibility import check_palette
from admin_browser import check_problem_admin

base = os.environ.get("CODEDUEL_URL", "http://127.0.0.1:5173")
shots = Path("docs/screenshots")
shots.mkdir(parents=True, exist_ok=True)


def check_leaderboard_pages(browser):
    context = browser.new_context(viewport={"width": 320, "height": 740}, reduced_motion="reduce")
    # Three players already registered in this smoke test. Extend the starting
    # Elo tie across a five-row boundary without mocking any standings.
    for _ in range(3):
        name = "board_" + uuid4().hex
        response = context.request.post(base + "/api/auth/register", data={
            "username": name, "email": name + "@example.test", "password": "local-browser-test"
        })
        assert response.ok, response.status
    board = context.request.get(base + "/api/users/leaderboard?size=50").json()
    assert board == sorted(board, key=lambda p: (-p["eloRating"], p["id"]))
    assert board[4]["eloRating"] == board[5]["eloRating"]

    page = context.new_page()
    page.goto(base + "/leaderboard")
    pager = page.get_by_role("navigation", name="Leaderboard pages")
    previous = pager.get_by_role("button", name="Previous page")
    forward = pager.get_by_role("button", name="Next page")
    rows = page.locator(".standings .row")

    def check_rows(start):
        players = board[start:start + 5]
        expect(rows.locator("strong")).to_have_text([p["username"] for p in players])
        ranks = [1 + sum(q["eloRating"] > p["eloRating"] for q in board) for p in players]
        expect(rows.locator(".rank")).to_have_text([f"#{rank}" for rank in ranks])
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")

    pager.get_by_role("combobox").select_option("5")
    check_rows(0)
    expect(previous).to_be_disabled()
    expect(forward).to_be_enabled()
    # Fail the next read only. A retry must stay on the requested page.
    page.route("**/api/users/leaderboard*", lambda route: route.abort(), times=1)
    forward.press("Enter")
    expect(page.locator(".standings").get_by_role("alert")).to_contain_text("page 2")
    expect(rows).to_have_count(0)
    page.get_by_role("button", name="Retry leaderboard").click()
    check_rows(5)
    expect(forward).to_be_disabled()
    page.reload()
    check_rows(5)
    rows.first.click()
    expect(page.locator(".identity h1")).to_contain_text(board[5]["username"])
    page.go_back()
    check_rows(5)
    previous.click()
    check_rows(0)
    page.goto(base + "/leaderboard?page=999&size=5")
    page.get_by_role("button", name="Back to first page").click()
    check_rows(0)
    context.close()
    print("PASS: mobile leaderboard, tied ranks, retry, reload, profile return and empty pages.")


def check_touch_editor(browser, practice_url, name):
    context = browser.new_context(viewport={"width": 390, "height": 844}, is_mobile=True,
                                  has_touch=True, device_scale_factor=2, reduced_motion="reduce")
    login = context.request.post(base + "/api/auth/login", headers={"X-CodeDuel-Client": "1"},
                                 data={"username": name, "password": "local-browser-test"})
    assert login.ok, login.status
    page = context.new_page()
    page.goto(practice_url)
    field = page.get_by_label("Solution editor", exact=True)
    submit = page.get_by_role("button", name="Submit solution")
    shortcuts = page.get_by_role("group", name="Code shortcuts")
    expect(shortcuts).to_be_visible()
    expect(submit).to_be_enabled()
    expect(page.locator(".monaco-editor")).to_have_count(0)
    page.evaluate("document.fonts.ready")
    field.fill("if True:")

    # Headless Chromium has no OS keyboard. Change only the visual viewport,
    # keeping the layout viewport and the real practice API intact.
    def keyboard(height, top, event):
        page.evaluate("""([height, top, event]) => {
            Object.defineProperties(visualViewport, {
                height: {configurable: true, value: height},
                offsetTop: {configurable: true, value: top}
            })
            visualViewport.dispatchEvent(new Event(event))
        }""", [height, top, event])
        page.wait_for_function("""() => {
            const {height, offsetTop} = visualViewport
            const source = document.querySelector('.source').getBoundingClientRect()
            const input = document.querySelector('.code-input').getBoundingClientRect()
            const submit = document.querySelector('.judge-controls button').getBoundingClientRect()
            return source.top >= offsetTop && source.bottom <= offsetTop + height + 1 &&
                input.height >= 96 && submit.bottom <= source.bottom
        }""")

    keyboard(410, 0, "resize")
    page.get_by_role("button", name="Focus editor").tap()
    exit_focus = page.get_by_role("button", name="Exit focus")
    expect(exit_focus).to_be_visible()
    expect(field).to_be_focused()
    keyboard(360, 0, "resize")
    keyboard(360, 28, "scroll")
    field.press("End")
    field.press("Enter")
    shortcuts.get_by_role("button", name="Indent").tap()
    page.keyboard.type("print")
    shortcuts.get_by_role("button", name="()", exact=True).tap()
    page.keyboard.type("42")
    draft = "if True:\n    print(42)"
    expect(field).to_have_value(draft)
    expect(page.locator(".saved")).to_contain_text("Saved on this device")
    with page.expect_response("**/api/arena/practice/*", timeout=50000) as submission:
        submit.tap()
    assert submission.value.request.post_data_json["source"] == draft
    assert submission.value.json()["verdict"] == "WRONG_ANSWER"
    expect(page.locator(".judge-controls output")).to_have_text("WRONG ANSWER")

    language = page.get_by_label("Editor language")
    language.select_option("java")
    expect(shortcuts.get_by_role("button", name=";", exact=True)).to_be_visible()
    language.select_option("python")
    expect(field).to_have_value(draft)
    page.evaluate("""() => {
        delete visualViewport.height
        delete visualViewport.offsetTop
        visualViewport.dispatchEvent(new Event('resize'))
    }""")
    page.set_viewport_size({"width": 740, "height": 240})
    page.wait_for_function("""() => Math.abs(
        document.querySelector('.focus-studio').clientHeight - visualViewport.height
    ) <= 1""")
    submit.scroll_into_view_if_needed()
    expect(submit).to_be_in_viewport()
    expect(exit_focus).to_be_in_viewport()
    exit_focus.tap()
    expect(page.get_by_role("button", name="Focus editor")).to_be_visible()
    expect(field).to_have_value(draft)
    page.set_viewport_size({"width": 320, "height": 740})
    page.reload()
    expect(field).to_have_value(draft)
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    context.close()
    print("PASS: touch editing, keyboard resize and pan, real submission, rotation and draft recovery.")


def check_queue_recovery(page):
    page.bring_to_front()
    page.set_viewport_size({"width": 320, "height": 740})
    page.get_by_label("Match type").select_option("casual")
    # Skew only the browser clock until reload. Keep all API responses real.
    page.evaluate("() => { const now = Date.now; Date.now = () => now() + 86400000 }")
    page.get_by_role("button", name="Find opponent").click()
    timer = page.get_by_role("timer", name="Queue time remaining")
    expect(timer).to_be_visible()
    waiting = page.request.get(base + "/api/arena").json()[0]
    assert waiting["phase"] == "WAITING" and waiting["problemId"] is None
    deadline = datetime.fromisoformat(waiting["queueExpiresAt"])
    assert deadline - datetime.fromisoformat(waiting["queuedAt"]) == timedelta(minutes=5)
    assert datetime.fromisoformat(waiting["serverTime"]) < deadline
    expect(page.locator(".queue-clock time")).to_have_attribute("datetime", waiting["queueExpiresAt"])
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    assert page.locator(".pairing").evaluate("el => el.getAnimations({subtree:true}).length === 0")
    first = timer.inner_text()
    expect(timer).not_to_have_text(first)
    minutes, seconds = map(int, timer.inner_text().split(":"))
    assert 0 < minutes * 60 + seconds < 300

    page.reload()
    expect(page.locator(".queue-clock time")).to_have_attribute("datetime", waiting["queueExpiresAt"])
    page.route("**/api/arena", lambda route: route.abort("internetdisconnected"))
    sync = page.locator(".arena-sync")
    expect(sync).to_contain_text("Last synced at", timeout=15000)
    synced = sync.locator("time").get_attribute("datetime")
    assert datetime.fromisoformat(synced) >= datetime.fromisoformat(waiting["serverTime"])
    expect(timer).to_have_count(0)
    cancel = page.get_by_role("button", name="Cancel search")
    expect(cancel).to_be_disabled()
    page.unroute("**/api/arena")
    page.get_by_role("button", name="Retry now").click()
    expect(sync).to_contain_text("Reconnected")
    expect(cancel).to_be_enabled()
    expect(page.locator(".queue-clock time")).to_have_attribute("datetime", waiting["queueExpiresAt"])

    # A lost DELETE response should trigger a read, never a second write.
    writes = []
    def drop_confirmation(route):
        writes.append((route.request.method, route.fetch().status))
        route.abort("connectionreset")

    page.route(base + "/api/arena/" + str(waiting["id"]), drop_confirmation)
    cancel.click()
    expect(page.locator("summary").first).to_contain_text("Search cancelled")
    assert writes == [("DELETE", 200)]
    expect(page.get_by_label("Match type")).to_have_value("casual")
    expect(page.locator(".expiry")).to_have_count(0)
    page.set_viewport_size({"width": 1440, "height": 960})
    print("PASS: server queue deadline, clock skew, reload, interrupted poll, retry and cancellation.")


def check_judge_availability(page):
    page.bring_to_front()
    response = page.request.get(base + "/api/arena/languages")
    assert response.ok and "no-store" in response.headers["cache-control"]
    available = response.json()["languages"]
    assert "python" in available
    languages = page.get_by_label("Editor language")
    submit = page.get_by_role("button", name="Submit solution")
    status = page.locator("#language-status")
    expect(submit).to_be_enabled()
    lines = page.locator(".view-lines").first
    for key, label, marker in [("java", "Java", "Main"), ("cpp", "C++", "iostream"),
                               ("python", "Python", "print(42)")]:
        languages.select_option(key)
        expect(lines).to_contain_text(marker)
        option = languages.locator(f'option[value="{key}"]')
        if key in available:
            expect(option).to_have_text(label)
            expect(submit).to_be_enabled()
        else:
            expect(option).to_have_text(label + " · editor only")
            expect(status).to_contain_text("Switch to")
            expect(submit).to_be_disabled()

    # Interrupt only the capability lookup. Never supply fabricated languages.
    pattern = "**/api/arena/languages"
    page.route(pattern, lambda route: route.abort("internetdisconnected"))
    page.evaluate("window.dispatchEvent(new Event('online'))")
    expect(status).to_contain_text("Couldn’t check the judge")
    expect(submit).to_be_disabled()
    expect(languages.locator("option")).to_have_text(
        ["Java · editor only", "Python · editor only", "C++ · editor only"])
    expect(lines).to_contain_text("print(42)")
    lines.click()
    page.keyboard.press("Control+End")
    page.keyboard.type("#offlineDraft")
    expect(lines).to_contain_text("offlineDraft")
    page.set_viewport_size({"width": 320, "height": 740})
    assert page.locator(".studio .bar").evaluate("el => el.scrollWidth <= el.clientWidth")
    page.unroute(pattern)
    page.get_by_role("button", name="Recheck judge").click()
    expect(submit).to_be_enabled()
    expect(lines).to_contain_text("offlineDraft")
    page.set_viewport_size({"width": 1440, "height": 960})

    page.route(pattern, lambda route: route.abort("internetdisconnected"))
    page.goto(base + "/duel")
    find = page.get_by_role("button", name="Find opponent")
    expect(page.locator(".availability")).to_contain_text("Couldn’t check the judge")
    expect(find).to_be_disabled()
    page.get_by_label("Match type").select_option("casual")
    expect(find).to_be_enabled()
    page.get_by_label("Match type").select_option("ranked")
    expect(page.locator(".availability")).to_contain_text("Couldn’t check the judge")
    expect(find).to_be_disabled()
    page.unroute(pattern)
    page.get_by_role("button", name="Recheck judge").click()
    expect(find).to_be_enabled()
    expect(page.locator(".availability")).to_contain_text("Python")
    print("PASS: live language labels, interrupted judge checks, editing, casual fallback and recovery.")


def expect_session_locked(page):
    # Monaco's two announcement regions can outlive the editor in this document.
    panel = page.locator(".page")
    expect(panel.get_by_role("alert")).to_contain_text("drafts are hidden")
    expect(panel.get_by_role("button", name="Retry connection")).to_be_visible()
    expect(page.locator(".monaco-editor")).to_have_count(0)
    expect(page.get_by_label("Solution editor")).to_have_count(0)


def check_session_expiry(browser, practice_url, names):
    context = browser.new_context(reduced_motion="reduce")
    page = context.new_page()
    errors, submissions = [], []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("request", lambda req: submissions.append(req.url) if "/api/arena/practice/" in req.url else None)

    def login(player, password="local-browser-test"):
        page.get_by_label("Username", exact=True).fill(player)
        page.get_by_label("Password", exact=True).fill(password)
        page.get_by_role("button", name="Log In").click()

    def revoke():
        # Revoke the real session independently, leaving the stale HttpOnly cookie in Chromium.
        other = browser.new_context(storage_state={"cookies": context.cookies(), "origins": []})
        try:
            response = other.request.post(base + "/api/auth/logout", headers={"X-CodeDuel-Client": "1"})
            assert response.status == 204
        finally:
            other.close()
        assert page.request.get(base + "/api/auth/session").status == 204

    # A guest deep link also returns to the requested route, without an expiry notice.
    profile = base + "/profile?tab=history#recent"
    page.goto(profile)
    expect(page).to_have_url(base + "/login")
    expired = page.get_by_role("status").filter(has_text="Session expired.")
    expect(expired).to_have_count(0)
    login(names[0])
    expect(page).to_have_url(profile)
    expect(page.locator(".personal-history")).to_be_visible()
    revoke()
    expect(expired).to_be_visible(timeout=12000)  # authenticated arena poll
    page.set_viewport_size({"width": 360, "height": 760})
    expect(expired).to_be_in_viewport()
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    page.set_viewport_size({"width": 1280, "height": 800})
    login(names[0])
    expect(page).to_have_url(profile)
    expect(page.locator(".personal-history")).to_be_visible()

    workspace = practice_url + "?source=library#editor"
    page.goto(workspace)
    submit = page.get_by_role("button", name="Submit solution")
    expect(submit).to_be_enabled()
    lines = page.locator(".view-lines").first
    page.evaluate("""() => {
        Storage.prototype.setItem = () => { throw new DOMException('Full', 'QuotaExceededError') }
    }""")
    lines.click()
    page.keyboard.press("Control+a")
    page.keyboard.type("#privateSolution")
    expect(page.locator(".saved")).to_contain_text("Tab only")
    revoke()
    page.route("**/api/auth/session", lambda route: route.abort("internetdisconnected"))
    with page.expect_response("**/api/arena/practice/*") as rejected:
        submit.click()
    assert rejected.value.status == 401
    expect_session_locked(page)
    expect(expired).to_have_count(0)
    page.unroute("**/api/auth/session")
    page.get_by_role("button", name="Retry connection").click()
    expect(expired).to_be_visible()
    expect(page).to_have_url(base + "/login")
    assert "privateSolution" not in page.evaluate("JSON.stringify(history.state)")
    login(names[0], "wrong-password")
    expect(page.locator("form").get_by_role("alert")).to_contain_text("Couldn't sign in")
    login(names[0])
    expect(page).to_have_url(workspace)
    expect(lines).to_contain_text("privateSolution")
    expect(submit).to_be_enabled()
    assert len(submissions) == 1, submissions

    # An idle editor learns of expiry on focus, without first submitting anything.
    language = page.get_by_label("Editor language")
    language.select_option("cpp")
    expect(lines).to_contain_text("iostream")
    revoke()
    page.evaluate("window.dispatchEvent(new Event('focus'))")
    expect(expired).to_be_visible()
    login(names[0])
    expect(page).to_have_url(workspace)
    expect(language).to_have_value("cpp")
    language.select_option("python")
    expect(lines).to_contain_text("privateSolution")
    revoke()
    page.evaluate("window.dispatchEvent(new Event('focus'))")
    expect(expired).to_be_visible()
    login(names[1])
    expect(page).to_have_url(workspace)
    expect(page.locator(".saved")).to_contain_text("@" + names[1])
    expect(lines).to_contain_text("Write your solution")
    expect(page.get_by_role("button", name="Load guest draft")).to_have_count(0)
    assert not errors, errors
    context.close()
    print("PASS: session loss, retry, private draft recovery, language and account isolation.")


def check_draft_owners(browser, practice_url, names, blocked):
    context = browser.new_context()
    if blocked:
        context.add_init_script("""
            Object.defineProperty(window, 'localStorage', {
                get() { throw new DOMException('Storage blocked', 'SecurityError') }
            })
        """)
    else:
        # Exercise storage events independently of the channel used when storage is blocked.
        context.add_init_script("window.BroadcastChannel = undefined")
    editor, account = context.new_page(), context.new_page()
    errors = []
    for page in (editor, account):
        page.on("pageerror", lambda error: errors.append(str(error)))
    editor.goto(practice_url)
    status = editor.locator(".saved")
    lines = editor.locator(".view-lines").first
    language = editor.get_by_label("Editor language")
    expect(status).to_contain_text("Guest")

    def login(player):
        account.goto(base + "/login")
        account.get_by_label("Username", exact=True).fill(player)
        account.get_by_label("Password", exact=True).fill("local-browser-test")
        account.get_by_role("button", name="Log In").click()
        expect(account).to_have_url(base + "/duel")
        expect(status).to_contain_text("@" + player)

    def edit(source, temporary=blocked):
        editor.bring_to_front()
        lines.click()
        editor.keyboard.press("Control+a")
        editor.keyboard.type(source)
        expect(lines).to_contain_text(source)
        expect(status).to_contain_text("Tab only" if temporary else "Saved on this device")

    login(names[0])
    session = editor.request.get(base + "/api/auth/session")
    assert session.json()["username"] == names[0] and "no-store" in session.headers["cache-control"]
    assert not {"email", "password", "token"}.intersection(session.json())
    edit("#firstDraft")
    language.select_option("java")
    expect(lines).to_contain_text("Main")
    language.select_option("python")
    expect(lines).to_contain_text("firstDraft")

    login(names[1])
    expect(lines).to_contain_text("Write your solution")
    edit("#secondDraft")
    account.get_by_role("button", name="Sign out").click()
    expect(account).to_have_url(base + "/")
    expect(status).to_contain_text("Guest")
    expect(lines).to_contain_text("Write your solution")
    assert editor.request.get(base + "/api/auth/session").status == 204
    if not blocked:
        # A stale cache must not unlock a signed-out player's private buffer on reload.
        editor.evaluate("p => localStorage.setItem('user', JSON.stringify(p))", session.json())
        editor.reload()
        expect(status).to_contain_text("Guest")
        expect(lines).to_contain_text("Write your solution")

    login(names[0])
    expect(lines).to_contain_text("firstDraft")
    account.close()
    if not blocked:
        # Change the real cookie without notifying the editor. Its stale submission must fail.
        editor.bring_to_front()
        submit = editor.get_by_role("button", name="Submit solution")
        expect(submit).to_be_enabled()
        login_response = editor.request.post(base + "/api/auth/login",
            headers={"X-CodeDuel-Client": "1"},
            data={"username": names[1], "password": "local-browser-test"})
        assert login_response.ok
        with editor.expect_response("**/api/arena/practice/*") as submission:
            submit.click()
        assert submission.value.status == 412
        expect(status).to_contain_text("@" + names[1])
        expect(lines).to_contain_text("secondDraft")
        # A failed write must take precedence over the older saved copy while this tab stays open.
        editor.evaluate("""() => {
            Storage.prototype.setItem = () => { throw new DOMException('Full', 'QuotaExceededError') }
        }""")
        edit("#unsavedEdit", temporary=True)
        language.select_option("java")
        expect(lines).to_contain_text("Main")
        language.select_option("python")
        expect(lines).to_contain_text("unsavedEdit")
        editor.route("**/api/auth/session", lambda route: route.abort("internetdisconnected"))
        editor.reload()
        expect_session_locked(editor)
        editor.unroute("**/api/auth/session")
        editor.get_by_role("button", name="Retry connection").click()
        expect(lines).to_contain_text("secondDraft")
    assert not errors, errors
    context.close()
    print("PASS: cross-tab switch, logout and draft isolation with", "blocked storage" if blocked else "storage events")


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
    a.evaluate("document.fonts.ready")
    portal=a.get_by_role("button",name="Spin the CodeDuel portal")
    expect(portal).to_be_visible()
    assert portal.locator("img").evaluate("(img)=>img.naturalWidth>0")
    a.mouse.move(900, 200)
    a.wait_for_function("document.querySelector('.portal-art').style.getPropertyValue('--x') !== ''")
    portal.press("Enter")
    assert portal.locator("img").evaluate("(img)=>img.getAnimations().some(a=>a.playState==='running')")
    a.evaluate("Promise.all(document.querySelector('.torus img').getAnimations().map(a=>a.finished))")
    a.get_by_role("group",name="Search target").get_by_role("button",name="2",exact=True).click()
    expect(a.get_by_text("1 probe",exact=True)).to_be_visible()
    a.get_by_role("group",name="Search target").get_by_role("button",name="19",exact=True).click()
    a.mouse.move(0, 0)
    a.evaluate("Promise.all(document.querySelector('.search-trace').getAnimations({subtree:true}).map(a=>a.finished))")
    a.screenshot(path=shots/"landing.png", full_page=True)
    a.set_viewport_size({"width":390,"height":844})
    a.emulate_media(reduced_motion="reduce")
    portal.click()
    assert a.locator(".portal-art").evaluate("el=>el.getAnimations({subtree:true}).length===0")
    for width in (320,768,390):
        a.set_viewport_size({"width":width,"height":844})
        assert a.evaluate("document.documentElement.scrollWidth <= innerWidth")
        expect(a.get_by_role("link",name="Find a Duel")).to_be_in_viewport()
        expect(a.get_by_role("link",name="Practice Solo")).to_be_in_viewport()
    a.screenshot(path=shots/"mobile.png", full_page=True)
    a.set_viewport_size({"width":1440,"height":960})
    check_palette(a)
    expect(a.get_by_role("link",name="Signal Streak EASY")).to_be_visible()
    a.screenshot(path=shots/"library.png",full_page=True)
    a.get_by_role("button",name="Hard",exact=True).click()
    expect(a.get_by_role("link",name="Cache Budget HARD")).to_be_visible()
    expect(a.get_by_role("link",name="Signal Streak EASY")).not_to_be_visible()
    a.get_by_role("button",name="All",exact=True).click()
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
    practice_url=a.url
    a.get_by_role("link",name="Sign in to submit",exact=False).click()
    a.get_by_role("link",name="Sign up",exact=True).click()
    expect(a.get_by_label("Confirm password",exact=True)).to_be_visible()
    name="solo_"+uuid4().hex[:8]
    for field,value in zip(a.locator("form input").all(),[name,name+"@example.test","local-browser-test","local-browser-test"]):
        field.fill(value)
    a.get_by_role("button",name="Sign Up").click()
    expect(a).to_have_url(practice_url)
    a.get_by_role("button",name="Load guest draft").click()
    expect(a.locator(".view-lines").first).to_contain_text("print(42)")
    check_judge_availability(a)
    a.get_by_role("button",name="Sign out").click()
    expect(a).to_have_url(base+"/")
    print("PASS: difficulty filters, registration returns to practice and imports a guest draft on request.")
    suffix=uuid4().hex[:5]
    names=["vector_"+suffix,"lambda_"+suffix]
    for page,name in zip([a,b],names):
        page.goto(base+"/register")
        for field,value in zip(page.locator("form input").all(),[name,name+"@example.test","local-browser-test","local-browser-test"]):
            field.fill(value)
        page.get_by_role("button",name="Sign Up").click()
        expect(page.get_by_role("button",name="Find opponent")).to_be_enabled()
    a.screenshot(path=shots/"lobby.png",full_page=True)
    a.set_viewport_size({"width":320,"height":740})
    assert a.evaluate("document.documentElement.scrollWidth<=innerWidth")
    a.set_viewport_size({"width":1440,"height":960})
    check_queue_recovery(a)
    a.get_by_label("Match type").select_option("casual")
    a.get_by_role("button",name="Find opponent").click()
    b.get_by_label("Match type").select_option("casual")
    b.get_by_role("button",name="Find opponent").click()
    for page,other in [(a,names[1]),(b,names[0])]:
        expect(page.get_by_role("heading",name=other)).to_be_visible(timeout=12000)
        expect(page.get_by_role("timer", name="Queue time remaining")).to_have_count(0)
    a.reload()
    expect(a.get_by_role("heading",name=names[1])).to_be_visible()
    a.locator(".monaco-editor").wait_for()
    a.bring_to_front()
    a.route("**/api/arena",lambda route: route.abort("internetdisconnected"))
    expect(a.locator("main").get_by_role("alert")).to_contain_text("Reconnecting",timeout=15000)
    expect(a.get_by_role("button",name="End session")).to_be_disabled()
    expect(a.locator(".monaco-editor")).to_be_visible()
    a.unroute("**/api/arena")
    a.evaluate("window.dispatchEvent(new Event('online'))")
    expect(a.locator("main").get_by_role("alert")).to_have_count(0,timeout=15000)
    a.screenshot(path=shots/"paired.png",full_page=True)
    a.get_by_role("button",name="End session").click()
    expect(b.get_by_role("button",name="Find opponent")).to_be_visible(timeout=12000)
    b.bring_to_front()
    b.goto(base+"/profile")
    closed = b.request.get(base + "/api/arena").json()[0]
    assert closed["phase"] == "CLOSED" and closed["problemId"] is not None
    b.locator("summary").first.press("Enter")
    milestone = b.get_by_role("slider", name="Replay milestone")
    matched = b.get_by_role("button", name="Matched ·")
    expect(milestone).to_have_attribute("aria-valuetext", "Queued")
    milestone.press("ArrowRight")
    expect(matched).to_have_attribute("aria-pressed", "true")
    milestone.press("Home")
    expect(matched).to_have_attribute("aria-pressed", "false")
    matched.press("Space")
    expect(milestone).to_have_attribute("aria-valuetext", "Matched")
    expect(b.get_by_text("joined the workspace.",exact=False)).to_be_visible()
    with b.expect_download() as download:
        b.get_by_role("button",name="Save achievement card",exact=False).press("Enter")
    assert download.value.suggested_filename.endswith(".png")
    b.screenshot(path=shots/"profile.png",full_page=True)
    b.goto(base+"/leaderboard")
    expect(b.get_by_text(names[0],exact=True)).to_be_visible()
    b.screenshot(path=shots/"leaderboard.png",full_page=True)
    check_leaderboard_pages(browser)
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
    check_touch_editor(browser, practice_url, names[0])
    for blocked in (False, True):
        check_draft_owners(browser, practice_url, names, blocked)
    check_session_expiry(browser, practice_url, names)
    if os.environ.get("GITHUB_ACTIONS") == "true" or os.environ.get("CODEDUEL_TEST_ADMIN") == "1":
        check_problem_admin(browser, base, closed["problemId"])
    browser.close()
