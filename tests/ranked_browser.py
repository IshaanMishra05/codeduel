"""Run against a disposable system with the real Python WASI worker active."""
import os
import uuid
from concurrent.futures import ThreadPoolExecutor
import json
import urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

BASE=os.environ.get("CODEDUEL_URL","http://127.0.0.1:5173")
shots=Path("docs/screenshots")
from reference_solutions import solutions

def api(path,token,data=None):
    req=urllib.request.Request(BASE+"/api"+path, data=None if data is None else json.dumps(data).encode(),
        headers={"Content-Type":"application/json","Cookie":"__session="+token,"X-CodeDuel-Client":"1"})
    with urllib.request.build_opener(urllib.request.ProxyHandler({})).open(req,timeout=60) as r:
        return json.load(r)

def set_code(page,source):
    page.locator(".view-lines").first.click()
    page.keyboard.press("Control+a")
    page.context.grant_permissions(["clipboard-read","clipboard-write"])
    page.evaluate("(s)=>navigator.clipboard.writeText(s)",source)
    page.keyboard.press("Control+v")
    page.wait_for_function("(s)=>Object.keys(localStorage).some(k=>k.startsWith('codeduel:draft:') && localStorage[k]===s)",arg=source,timeout=3000)

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get("CHROMIUM_PATH"),args=["--no-sandbox"])
    a,b=[browser.new_context().new_page() for _ in range(2)]
    tokens=[]
    profiles=[]
    names=[]
    for p in [a,b]:
        name="rank_"+uuid.uuid4().hex[:8];names.append(name)
        p.goto(BASE+"/register")
        for field,value in zip(p.locator("form input").all(),[name,name+"@example.test","demo-password","demo-password"]):
            field.fill(value)
        p.get_by_role("button",name="Sign Up").click()
        expect(p.get_by_role("button",name="Find opponent")).to_be_enabled()
        assert p.evaluate("[localStorage.getItem('token'), localStorage.getItem('user')]") == [None, None]
        cookie = next(c for c in p.context.cookies() if c["name"] == "__session")
        assert cookie["httpOnly"] and cookie["sameSite"] == "Strict"
        tokens.append(cookie["value"])
        player = api("/auth/session", cookie["value"])
        assert player["username"] == name
        profiles.append("/players/" + str(player["id"]))
        p.get_by_label("Match type").select_option("ranked")
        with p.expect_response(lambda r:r.url.startswith(BASE+"/api/arena?") and r.request.method=="POST") as entry:
            p.get_by_role("button",name="Find opponent").click()
        assert entry.value.status==200, entry.value.status
        if p is a:
            waiting=api("/arena",tokens[0])[0]
            assert waiting["phase"]=="WAITING" and waiting.get("problemId") is None
    # This DELETE was intended to cancel a search but arrives after the other player joins.
    stale=a.request.delete(BASE+"/api/arena/"+str(waiting["id"]),headers={"X-CodeDuel-Client":"1"})
    assert stale.status==409
    for token in tokens:
        paired=api("/arena",token)[0]
        assert paired["id"]==waiting["id"] and paired["phase"]=="ACTIVE" and paired["problemId"]
    print("PASS: hidden draw before pairing and stale cancellation cannot forfeit a ranked duel.")
    expect(a.get_by_role("heading",name=names[1])).to_be_visible(timeout=15000)
    a.locator(".monaco-editor").wait_for()
    title=a.locator(".studio h1").inner_text()
    set_code(a,"print('wrong')")

    # Let the real worker finish, but lose the HTTP response before the editor sees it.
    submit_url = BASE + "/api/arena/" + str(waiting["id"]) + "/submit"
    supported = api("/arena/languages", tokens[0])["languages"]
    for language in {"java", "cpp"} - set(supported):
        # A stale client cannot spend an attempt on an editor-only language.
        body = dict(language=language, source="unused", requestId=str(uuid.uuid4()))
        rejected = a.request.post(submit_url, headers={"X-CodeDuel-Client": "1"}, data=body)
        assert rejected.status == 400
    requests, completed = [], []
    def drop_verdict(route):
        response = route.fetch(timeout=50000)
        completed.append((response.status, response.json(), a.locator(".judge-controls button").is_disabled(),
                          a.locator(".judge-controls output").inner_text()))
        route.abort("connectionreset")

    a.on("request", lambda req: requests.append(req.post_data_json) if req.url == submit_url else None)
    a.route(submit_url, drop_verdict, times=1)
    a.get_by_role("button",name="Submit solution").click()
    retry = a.get_by_role("button", name="Retry submission")
    expect(retry).to_be_enabled(timeout=55000)
    assert completed == [(200, {"verdict": "WRONG_ANSWER"}, True, "Judging…")], completed
    assert len(requests) == 1
    a.reload()
    expect(retry).to_be_enabled(timeout=15000)
    assert len(requests) == 1  # reopening must not submit automatically
    retry.click()
    expect(a.locator("output")).to_have_text("WRONG ANSWER",timeout=20000)
    assert len(requests) == 2 and requests[0] == requests[1]
    assert uuid.UUID(requests[0]["requestId"]).version == 4
    changed = dict(requests[0], source=solutions[title])
    conflict = a.request.post(submit_url, headers={"X-CodeDuel-Client": "1"}, data=changed)
    assert conflict.status == 409
    print("PASS: dropped ranked response, pending controls, reload and same-ID retry.")
    assert all(api(profile,t)["player"]["eloRating"]==1200 for profile,t in zip(profiles,tokens))
    profile_path=profiles[0]
    # Public analytics must never reveal the active draw.
    assert api(profile_path,tokens[1])["challenges"]==[]
    set_code(a,solutions[title])
    a.get_by_role("button",name="Submit solution").click()
    expect(a.get_by_role("heading",name="You won · +16 Elo")).to_be_visible(timeout=30000)
    assert len(requests) == 3 and requests[2]["requestId"] != requests[0]["requestId"]
    expect(b.get_by_role("heading",name="You lost · −16 Elo")).to_be_visible(timeout=15000)
    a.screenshot(path=shots/"ranked-result.png",full_page=True,animations="disabled")
    stats=api(profile_path,tokens[1])
    assert stats["languages"]==[{"name":"python","attempts":2}]
    assert stats["challenges"][0]["title"]==title
    assert (stats["challenges"][0]["solves"],stats["challenges"][0]["attempts"])==(1,2)
    with a.expect_download() as card:
        a.get_by_role("button",name="Save result card").click()
    assert card.value.suggested_filename.endswith(".png")
    a.goto(BASE+"/profile")
    expect(a.get_by_role("button",name=title,exact=True)).to_be_visible()
    expect(a.get_by_text("Python",exact=True)).to_be_visible()
    a.screenshot(path=shots/"ranked-profile.png",full_page=True,animations="disabled")
    a.set_viewport_size({"width":360,"height":800})
    assert a.evaluate("document.documentElement.scrollWidth<=innerWidth")
    a.set_viewport_size({"width":1280,"height":720})
    a.goto(BASE+"/duel")
    ratings=[api(profile,t)["player"] for profile,t in zip(profiles,tokens)]
    assert [r["eloRating"] for r in ratings]==[1216,1184]
    assert [ratings[0]["wins"],ratings[1]["losses"]]==[1,1]
    # A second genuine match receives two correct solutions concurrently.
    for token in tokens: session=api("/arena?ranked=true",token,{})
    problem=api("/problems/"+str(session["problemId"]),tokens[0])
    path="/arena/"+str(session["id"])+"/submit"
    payloads=[dict(language="python",source=solutions[problem["title"]],requestId=str(uuid.uuid4())) for _ in tokens]
    def submit(i):
        try: return api(path,tokens[i],payloads[i])["verdict"]
        except urllib.error.HTTPError as e:
            assert e.code==409
            return "MATCH_CLOSED"
    with ThreadPoolExecutor(2) as pool: results=list(pool.map(submit,range(2)))
    assert sorted(results)==["ACCEPTED","MATCH_CLOSED"],results
    i=results.index("ACCEPTED");assert submit(i)=="ACCEPTED"
    assert all(api(profile,t)["player"]["matchesPlayed"]==2 for profile,t in zip(profiles,tokens))
    print("PASS: wrong answer leaves 1200/1200; verified win gives 1216/1184; concurrent accepts and retry score once.")
    before=[api(profile,t)["player"] for profile,t in zip(profiles,tokens)]
    practice_path = "/arena/practice/" + str(problem["id"])
    def practice():
        return api(practice_path, tokens[0], payloads[0])["verdict"]
    with ThreadPoolExecutor(2) as pool:
        pair = [pool.submit(practice) for _ in range(2)]
        verdicts = [future.result() for future in pair]
    assert "ACCEPTED" in verdicts and set(verdicts) <= {"PENDING", "ACCEPTED"}, verdicts
    # More retries than the per-minute admission limit must replay the result.
    assert all(practice() == "ACCEPTED" for _ in range(13))
    for token, body in [(tokens[1], payloads[0]), (tokens[0], dict(payloads[0], source="print(0)"))]:
        try:
            api(practice_path, token, body)
        except urllib.error.HTTPError as error:
            assert error.code == 409
        else:
            raise AssertionError("Reused request ID accepted for another player or solution")
    print("PASS: concurrent practice requests, quota-free replay and request ownership.")
    assert api(profiles[0],tokens[0])["player"]==before[0]
    for token in tokens: session=api("/arena?ranked=true",token,{})
    a.reload()
    a.once("dialog",lambda d:d.accept())
    a.get_by_role("button",name="Forfeit match").click()
    expect(a.get_by_role("heading",name="You lost ·",exact=False)).to_be_visible(timeout=12000)
    ended=api("/arena",tokens[0])[0]
    assert ended["finishReason"]=="FORFEIT" and ended["winner"]==names[1]
    assert api(profiles[1],tokens[1])["player"]["wins"]==before[1]["wins"]+1
    print("PASS: an accepted practice submission changes no rating; confirmed forfeit awards opponent one win.")
    browser.close()
