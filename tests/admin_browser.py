"""Exercise the admin UI against the disposable local PostgreSQL test service."""
import os
import subprocess
from uuid import uuid4

from playwright.sync_api import expect


def check_problem_admin(browser, base, referenced_id):
    if base != "http://127.0.0.1:5173" or os.environ.get("PGHOST") not in ("localhost", "127.0.0.1"):
        raise RuntimeError("Admin fixtures require the disposable loopback test stack")

    context = browser.new_context(viewport={"width": 390, "height": 844}, reduced_motion="reduce")
    name = "catalog_" + uuid4().hex[:12]
    signup = context.request.post(base + "/api/auth/register", headers={"X-CodeDuel-Client": "1"},
                                  data={"username": name, "email": name + "@example.test",
                                        "password": uuid4().hex})
    assert signup.ok, signup.status
    user = signup.json()["user"]
    assert user["role"] == "PLAYER" and user["username"] == name

    # Restrict fixture setup and cleanup to this newly registered test identity.
    def fixture(sql):
        subprocess.run(["psql", "-X", "-q", "-w", "-h", "127.0.0.1", "-v", "ON_ERROR_STOP=1",
                        "-v", "player=" + str(user["id"]), "-v", "handle=" + name],
                       input=sql, text=True, check=True)

    try:
        fixture("UPDATE users SET role='ADMIN' WHERE id=:'player' AND username=:'handle' AND role='PLAYER';")
        assert context.request.get(base + "/api/auth/session").json()["role"] == "ADMIN"
        page = context.new_page()
        page.route("**/api/problems", lambda route: route.abort(), times=1)
        page.goto(base + "/admin")
        retry = page.get_by_role("button", name="Retry catalogue")
        expect(retry).to_be_visible()
        expect(page.get_by_text("No problems found.")).to_have_count(0)
        retry.click()
        create = page.get_by_role("button", name="Create Problem")
        expect(create).to_be_enabled()
        title = page.get_by_label("Title", exact=True)
        description = page.get_by_label("Description", exact=True)
        title.fill("x" * 256)
        expect(page.get_by_text("256 / 255", exact=True)).to_be_visible()
        description.fill("  ")
        page.get_by_label("Difficulty").select_option("HARD")
        with page.expect_response(base + "/api/problems") as rejected:
            create.click()
        assert rejected.value.status == 400
        expect(title).to_be_focused()
        expect(title).to_have_accessible_description("Use at most 255 characters for the title.")
        expect(description).to_have_accessible_description("Enter a description.")
        expect(title).to_have_value("x" * 256)
        expect(page.get_by_label("Difficulty")).to_have_value("HARD")
        title.fill(name)
        expect(title).to_have_attribute("aria-invalid", "false")
        expect(description).to_have_attribute("aria-invalid", "true")
        description.fill("Print the sum of two integers.")
        with page.expect_response(base + "/api/problems") as created:
            create.click()
        assert created.value.status == 200
        created_id = created.value.json()["id"]
        expect(title).to_have_value("")
        expect(page.locator("form").get_by_role("alert")).to_have_count(0)

        def delete(tab, problem_id, label):
            row = tab.get_by_role("article", name=label, exact=True)
            tab.once("dialog", lambda dialog: dialog.accept())
            with tab.expect_response(base + "/api/problems/" + str(problem_id)) as response:
                row.get_by_role("button", name="Delete " + label, exact=True).click()
            return row, response.value

        # The earlier two-player scenario closed this actual session.
        url = base + "/api/problems/" + str(referenced_id)
        problem = context.request.get(url).json()
        linked, conflict = delete(page, referenced_id, problem["title"])
        assert conflict.status == 409
        expect(linked.get_by_role("alert")).to_contain_text("It cannot be deleted.")
        assert context.request.get(url).json() == problem
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")

        # A second tab removes the unused problem while the first list is stale.
        other = context.new_page()
        other.goto(base + "/admin")
        fresh, removed = delete(other, created_id, name)
        assert removed.status == 204
        expect(fresh).to_have_count(0)
        page.bring_to_front()
        stale, missing = delete(page, created_id, name)
        assert missing.status == 404
        expect(stale).to_have_count(0)
        expect(page.get_by_text("Removed the outdated entry.", exact=False)).to_be_visible()
        expect(linked.get_by_role("alert")).to_be_visible()
    finally:
        context.close()
        fixture("DELETE FROM users WHERE id=:'player' AND username=:'handle';")
    print("PASS: admin validation, preserved form, referenced problem, catalogue retry and stale deletion.")
