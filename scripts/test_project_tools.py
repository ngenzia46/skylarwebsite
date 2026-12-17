"""Regression tests for the homepage, calculators, review and delivery failures."""

from urllib.parse import urlsplit

from playwright.sync_api import expect


def exercise_project_tools(browser, origin):
    context = browser.new_context(locale="fr-BE", reduced_motion="reduce",
                                  viewport={"width": 360, "height": 780})
    page = context.new_page()
    errors = []
    page.on("pageerror", lambda exc: errors.append(str(exc)))
    page.route("**/*", lambda route: route.continue_()
               if urlsplit(route.request.url).hostname == "127.0.0.1" else route.abort())

    def money(amount, locale="en-BE"):
        return page.evaluate("""([value, locale]) => new Intl.NumberFormat(
            locale, {style: 'currency', currency: 'EUR'}).format(value)""", [amount, locale])

    def within_screen(selector):
        assert page.locator(selector).evaluate("""element => {
            const rect = element.getBoundingClientRect();
            return rect.width > 0 && rect.left >= 0 && rect.right <= innerWidth + 1;
        }"""), (selector, page.url)

    try:
        page.goto(origin + "/")
        expect(page.locator(".hero-kicker:visible")).to_have_count(1)
        banner = page.locator("#cookieConsent")
        expect(banner).to_be_visible()
        assert banner.bounding_box()["height"] < 280
        assert not page.evaluate("window.dataLayer")
        page.locator("#cookieDecline").click()
        toggle = page.locator(".navbar-toggle")
        toggle.click()
        submenu = page.locator(".services-toggle")
        submenu.click()
        expect(page.locator("#services-menu")).to_be_visible()
        page.keyboard.press("Escape")
        expect(submenu).to_be_focused()
        page.keyboard.press("Escape")
        expect(toggle).to_be_focused()
        toggle.click()
        page.locator('button[data-lang="en"]').click()
        expect(toggle).to_have_attribute("aria-expanded", "false")
        for width in [320, 390, 768, 1024, 1025, 1440]:
            page.set_viewport_size({"width": width, "height": 844})
            for lang in ["fr", "en"]:
                page.locator(f'button[data-lang="{lang}"]').click()
                within_screen(".header .logo")
                within_screen(".language-switcher")
                within_screen(".hero-cta .btn-primary:visible")
                within_screen(".planning-links a:last-child")
                if width > 1024:
                    within_screen(".navbar > li:last-child a")
                assert page.evaluate("""() => document.querySelector('.header')
                    .getBoundingClientRect().bottom <= document.querySelector('.hero-kicker:not([hidden])')
                    .getBoundingClientRect().top""")
        page.set_viewport_size({"width": 360, "height": 780})
        page.locator('[data-guide="ai"]').click()
        result = page.locator("#estimate-result dd")
        expect(result.nth(3)).to_have_text("89")
        page.locator("#estimate-minutes").fill("0")
        expect(result.nth(3)).to_have_text("Cannot break even")
        page.locator("#estimate-setup").fill("0")
        page.locator("#estimate-running").fill("0")
        expect(result.nth(3)).to_have_text("0")
        page.locator(".estimate-reset").click()
        expect(result.nth(2)).to_have_text(money(12000))
        assert not page.evaluate("window.dataLayer")

        page.goto(origin + "/?lang=fr")
        page.locator('[data-guide="microsoft365"]').click()
        expect(page.locator("html")).to_have_attribute("lang", "fr")
        expect(result.nth(2)).to_have_text(money(15800, "fr-BE"))
        page.locator('input[name="retired"]').fill("750")
        expect(result.last).to_have_text(money(-2200, "fr-BE"))
        page.locator('button[data-lang="en"]').click()
        expect(result.last).to_have_text(money(-2200))
        page.locator('input[name="months"]').fill("0")
        expect(result).to_have_count(0)
        page.locator(".estimate-reset").click()
        expect(result.last).to_have_text(money(15800))
        within_screen("#estimate-result")
        page.emulate_media(media="print")
        expect(page.locator(".estimate-reset")).to_be_hidden()
        expect(page.locator("#estimate-result")).to_be_visible()
        page.emulate_media(media="screen")

        page.goto(origin + "/")
        page.locator('[data-guide="cyber"]').click()
        boxes = page.get_by_role("checkbox")
        expect(boxes).to_have_count(19)
        boxes.first.check()
        page.locator('button[data-lang="fr"]').click()
        expect(boxes.first).to_be_checked()
        expect(page.locator("#review-count")).to_contain_text("1 sur 19")
        page.locator(".remaining-only").click()
        expect(boxes).to_have_count(18)
        boxes.first.press("Space")
        expect(boxes).to_have_count(17)
        expect(boxes.first).to_be_focused()
        page.emulate_media(media="print")
        expect(boxes).to_have_count(17)
        expect(page.locator(".review-tools button").first).to_be_hidden()
        page.emulate_media(media="screen")
        assert not page.evaluate("window.dataLayer")
        page.locator("#review .cta-section a:visible").click()
        expect(page.locator("#subject")).to_have_value("Cybersécurité")
        within_screen("#message")
        assert page.locator("#message").bounding_box()["width"] >= 260

        context.add_cookies([dict(name="skylar_cookie_consent", value="accepted", url=origin)])
        page.goto(origin + "/?lang=en")
        guide = page.locator('[data-guide="microsoft365"]')
        guide.evaluate("a => { a.addEventListener('click', e => e.preventDefault()); a.click(); }")
        assert page.evaluate("dataLayer.at(-1)") == {
            "event": "planning_guide_open", "guide": "microsoft365", "language": "en"
        }
        page.goto(origin + "/contact.html?topic=microsoft365-migration#enquiry")
        expect(page.locator("#message-hint")).to_contain_text("How many people")
        page.locator("summary").click()
        timing = page.locator("#timeline")
        timing.select_option("1-3-months")
        page.locator('button[data-lang="fr"]').click()
        expect(timing).to_have_value("1-3-months")
        within_screen("#timeline")
        page.locator("#name").fill("Example")
        page.locator("#email").fill("example@example.invalid")
        page.locator("#message").fill("Private project scope")
        page.locator("#privacy").check()
        submit = page.locator("button[type=submit]:visible")
        requests = []
        replies = [
            dict(status=200, content_type="text/html", body="<p>Challenge</p>"),
            dict(json={"ok": False, "errors": [{"message": "Do not relay this"}]}),
            dict(status=429, json={}),
            dict(json={"ok": True}),
        ]

        def respond(route):
            requests.append(route.request.post_data_buffer)
            route.fulfill(**replies.pop(0))

        page.route("https://formspree.io/**", respond)
        for n, reason in enumerate(["unconfirmed", "unconfirmed", "busy"], start=1):
            submit.click()
            page.wait_for_function(
                "n => dataLayer.filter(e => e.event === 'enquiry_error').length === n", arg=n)
            expect(page.locator("#message")).to_have_value("Private project scope")
            expect(page.locator("#delivery-recovery")).to_be_visible()
            assert page.evaluate("dataLayer.at(-1)") == {
                "event": "enquiry_error", "reason": reason, "language": "fr"
            }
            assert not page.evaluate("dataLayer.some(e => e.event === 'generate_lead')")
        page.evaluate("Object.defineProperty(navigator, 'clipboard', {value: undefined})")
        page.locator(".copy-enquiry").click()
        assert "Dans 1 à 3 mois" in page.locator("#enquiry-copy").input_value()
        submit.click()
        expect(page.locator("#formMessage")).to_contain_text("Merci")
        expect(timing).to_have_value("")
        assert len(requests) == 4 and all(b"1-3-months" in body for body in requests)
        assert page.evaluate("dataLayer.filter(e => e.event === 'generate_lead').length") == 1
        events = page.evaluate("JSON.stringify(dataLayer)")
        assert all(value not in events for value in ["example@", "Private project", "1-3-months"])
        assert not errors, errors
    finally:
        context.close()
