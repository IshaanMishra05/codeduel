"""Keyboard and accessibility checks shared by the Chromium scenarios."""
from datetime import date, timedelta

from playwright.sync_api import expect


def expect_description(page, name, description):
    # Check what Chromium exposes to assistive technology, including text
    # referenced by aria-describedby that isn't rendered on screen.
    session = page.context.new_cdp_session(page)
    try:
        session.send("Accessibility.enable")
        nodes = session.send("Accessibility.getFullAXTree")["nodes"]
        descriptions = [node.get("description", {}).get("value") for node in nodes
                        if not node["ignored"] and node.get("name", {}).get("value") == name]
        assert description in descriptions, (name, descriptions)
    finally:
        session.detach()


def expect_active(control, selected, label):
    expect(control).to_be_focused()
    expect(selected).to_have_count(1)
    expect(selected).to_have_accessible_name(label)
    target = selected.get_attribute("id")
    assert target
    expect(control).to_have_attribute("aria-activedescendant", target)
    expect(selected).to_be_in_viewport()


def check_palette(page):
    page.bring_to_front()
    launcher = page.get_by_role("button", name="Open command palette")
    dialog = page.get_by_role("dialog", name="Quick navigation")
    search = dialog.get_by_role("combobox", name="Search commands")
    options = dialog.get_by_role("listbox", name="Destinations")
    selected = options.get_by_role("option", selected=True)

    launcher.press("Enter")
    expect(search).to_have_attribute("aria-expanded", "true")
    expect(search).to_have_attribute("aria-controls", options.get_attribute("id"))
    expect_active(search, selected, "Duel lobby")
    expect_description(page, "Search commands",
                       "Use Up and Down to choose a command. Enter opens it. Escape closes the palette.")
    page.keyboard.press("ArrowUp")
    expect_active(search, selected, "Player profile")
    page.keyboard.press("ArrowDown")
    expect_active(search, selected, "Duel lobby")
    page.keyboard.press("ArrowDown")
    expect_active(search, selected, "Solo practice")
    page.keyboard.press("Tab")
    expect(dialog.get_by_role("button", name="Close commands")).to_be_focused()
    page.keyboard.press("Shift+Tab")
    expect(search).to_be_focused()
    page.keyboard.press("Escape")
    expect(dialog).not_to_be_visible()
    expect(launcher).to_be_focused()

    page.keyboard.press("Control+k")
    expect(search).to_be_focused()
    page.keyboard.type("unlisted")
    expect(dialog.get_by_role("status")).to_have_text("No matching command.")
    expect(search).to_have_attribute("aria-expanded", "false")
    assert search.get_attribute("aria-activedescendant") is None
    expect(options).not_to_be_visible()
    page.keyboard.press("Enter")
    expect(search).to_be_focused()
    page.keyboard.press("Control+k")
    expect(launcher).to_be_focused()
    page.keyboard.press("Meta+k")
    expect(search).to_have_value("")
    page.keyboard.type("practice")
    expect(options.get_by_role("option")).to_have_count(1)
    expect_active(search, selected, "Solo practice")
    page.keyboard.press("Enter")
    expect(dialog).not_to_be_visible()
    print("PASS: palette focus, accessible selection, wraparound, empty search and keyboard navigation.")


def check_profile(page, stats):
    page.bring_to_front()
    page.emulate_media(reduced_motion="reduce")
    profile = page.get_by_role("region", name=stats["player"]["username"], exact=True)
    profile.get_by_role("button", name="Share profile", exact=True).press("Enter")
    expect(profile.get_by_role("status").filter(has_text="Profile link copied")).to_be_visible()
    assert profile.evaluate("el => el.getAnimations({subtree:true}).length === 0")

    page.keyboard.press("Tab")
    grid = profile.get_by_role("grid", name="Daily sessions (UTC)")
    expect(grid.get_by_role("gridcell")).to_have_count(84)
    readout = profile.locator("time")
    today = date.fromisoformat(readout.get_attribute("datetime"))
    counts = {row["day"]: row["sessions"] for row in stats["activity"]}
    assert counts

    def check_day(offset):
        day = today - timedelta(days=offset)
        count = counts.get(day.isoformat(), 0)
        label = f"{day.day} {day:%B %Y} · {count} " + ("session" if count == 1 else "sessions")
        expect(readout).to_have_attribute("datetime", day.isoformat())
        expect(readout).to_have_text(label)
        expect_active(grid, grid.get_by_role("gridcell", selected=True), label)

    check_day(0)
    for key, offset in [("ArrowUp", 1), ("ArrowLeft", 8), ("ArrowDown", 7), ("ArrowRight", 0),
                        ("Control+Home", 83), ("ArrowLeft", 83), ("Control+End", 0)]:
        page.keyboard.press(key)
        check_day(offset)

    # One Tab leaves all 84 cells and reaches the real completed duel.
    page.keyboard.press("Tab")
    problem = stats["challenges"][0]
    title = problem["title"]
    summary = f"{problem['solves']} accepted / {problem['attempts']} attempts"
    chart = profile.get_by_role("group", name="Most attempted problems")
    point = chart.get_by_role("button", name=title, exact=True)
    expect(point).to_be_focused()
    expect_description(page, title, summary)
    page.keyboard.press("Space")
    expect(point).to_have_attribute("aria-pressed", "true")
    expect(profile.get_by_role("status").filter(has_text=title)).to_contain_text(summary)
    meter = profile.locator("meter")
    expect(meter).to_have_accessible_name("Python share")
    attempts = stats["languages"][0]["attempts"]
    total = sum(row["attempts"] for row in stats["languages"])
    expect(meter).to_have_attribute("aria-valuetext", f"{attempts} of {total} submissions")
    page.keyboard.press("Control+k")
    expect(page.get_by_role("combobox", name="Search commands")).to_be_focused()
    page.keyboard.press("Escape")
    expect(point).to_be_focused()
    page.keyboard.press("Tab")
    expect(profile.get_by_role("button", name="Save achievement card")).to_be_focused()
    print("PASS: keyboard activity grid, ranked problem description, language share and focus return.")
