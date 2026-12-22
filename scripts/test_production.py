"""Regression cases for the production polish. Block every external request."""

from urllib.parse import urlsplit

from playwright.sync_api import expect


def exercise_production(browser, origin):
    context = browser.new_context(locale="en-GB", reduced_motion="reduce")
    page = context.new_page()
    errors = []
    page.on("pageerror", lambda exc: errors.append(str(exc)))
    page.route("**/*", lambda route: route.continue_()
               if urlsplit(route.request.url).hostname == "127.0.0.1" else route.abort())
    try:
        # A browser can throw on cookie access or silently discard writes.
        page.add_init_script("""if (location.search.includes('blocked')) {
            Object.defineProperty(document, 'cookie', {
                get() { throw new DOMException('Denied', 'SecurityError'); },
                set() { throw new DOMException('Denied', 'SecurityError'); }
            });
        }""")
        page.goto(origin + "/?blocked")
        page.locator("#cookieAccept").click()
        expect(page.locator("#cookieConsent")).to_be_hidden()
        assert not page.evaluate("window.dataLayer")
        page.add_init_script("""if (location.search.includes('discard')) {
            Object.defineProperty(document, 'cookie', { get: () => '', set() {} });
            Object.defineProperty(window, 'localStorage', {
                value: { getItem: () => null, setItem() {} }
            });
        }""")
        page.set_viewport_size({"width": 360, "height": 720})
        page.goto(origin + "/?discard&lang=fr")
        banner = page.locator("#cookieConsent")
        expect(banner).to_be_visible()
        page.wait_for_function("""() => parseFloat(getComputedStyle(document.body).paddingBottom)
            > document.getElementById('cookieConsent').offsetHeight""")
        menu = page.locator(".navbar-toggle")
        menu.click()
        expect(banner).to_be_hidden()
        page.locator(".services-toggle").click()
        link = page.locator("#services-menu a").first
        expect(link).to_be_visible()
        assert link.bounding_box()["height"] >= 44
        assert "lang=fr" in link.get_attribute("href")
        menu.click()
        page.locator("#cookieAccept").click()
        expect(banner).to_be_hidden()
        assert not page.evaluate("window.dataLayer")
        page.set_viewport_size({"width": 1280, "height": 840})
        page.goto(origin + "/")
        page.locator("#cookieDecline").click()

        page.goto(origin + "/?lang=fr")
        page.keyboard.press("Tab")
        skip = page.get_by_role("link", name="Aller au contenu")
        expect(skip).to_be_focused()
        skip.press("Enter")
        expect(page.locator(".home-hero")).to_be_focused()
        services = page.locator(".services-toggle")
        services.press("Enter")
        expect(services).to_be_focused()
        expect(services).to_have_attribute("aria-expanded", "true")
        expect(page.locator("#services-menu")).to_be_visible()
        page.keyboard.press("Tab")
        focused = page.evaluate("document.activeElement.outerHTML.slice(0, 160)")
        expect(page.locator("#services-menu a").first, f"Tab landed on {focused}").to_be_focused()
        page.keyboard.press("Escape")
        expect(services).to_be_focused()
        expect(page.locator("#services-menu")).to_be_hidden()
        top = page.locator(".back-to-top")
        expect(top).to_be_hidden()
        page.evaluate("window.scrollTo(0, document.body.scrollHeight)")
        expect(top).to_have_accessible_name("Retour en haut")
        top.click()
        expect(page.locator(".header .logo")).to_be_focused()
        expect(top).to_be_hidden()

        page.goto(origin + "/blog.html?lang=en")
        query = page.locator("#archive-query")
        query.fill("M-PESA")
        page.locator('[data-filter=business]:visible').click()
        expect(page.locator(".blog-card:visible")).to_have_count(1)
        assert "PESA" not in page.url
        page.locator(".blog-card:visible h2 a").click()
        page.go_back()
        expect(query).to_have_value("M-PESA")
        expect(page.locator('[data-filter=business]:visible')).to_have_attribute("aria-pressed", "true")
        expect(page.locator(".blog-card:visible")).to_have_count(1)
        page.locator("#archive-reset").click()
        page.reload()
        expect(query).to_have_value("")

        page.goto(origin + "/blog-ai-belgium.html?lang=en")
        for field, value in dict(cases="1", minutes="31", rate="60", running="31").items():
            page.locator("#estimate-" + field).fill(value)
        expect(page.locator("#estimate-result dd").last).to_have_text("Setup cost is not recovered")
        page.evaluate("Object.defineProperty(navigator, 'clipboard', {value: undefined})")
        page.get_by_role("button", name="Copy estimate").click()
        manual = page.locator(".estimate-summary")
        expect(manual).to_be_focused()
        assert "Cases per month — 1" in manual.input_value()
        assert "Setup cost is not recovered" in manual.input_value()
        page.locator("#estimate-cases").fill("1.5")
        expect(manual).to_be_hidden()
        expect(manual).to_have_value("")
        expect(page.locator(".estimate-copy")).to_be_hidden()
        expect(page.locator("#cases-error")).to_contain_text("whole number")
        page.locator('[data-lang="fr"]').click()
        expect(page.locator("#cases-error")).to_contain_text("nombre entier")
        page.locator(".estimate-reset").click()
        expect(page.locator("#cases-error")).to_be_hidden()
        # A cent must survive even at the largest accepted volume.
        for field in ("cases", "minutes", "rate"):
            control = page.locator("#estimate-" + field)
            control.fill(control.get_attribute("max"))
        page.locator("#estimate-running").fill("0")
        page.locator("#estimate-setup").fill("0.01")
        annual = page.evaluate("""new Intl.NumberFormat('fr-BE',
            {style:'currency',currency:'EUR'}).format('19999999999999999.99')""")
        expect(page.locator("#estimate-result dd").nth(2)).to_have_text(annual)
        page.goto(origin + "/blog-microsoft365-belgium.html")
        page.evaluate("""Object.defineProperty(navigator, 'clipboard', {value: {
            writeText: async text => { window.copied = text; }
        }})""")
        page.get_by_role("button", name="Copier l’estimation").click()
        assert "Nombre de licences — 20" in page.evaluate("window.copied")
        assert "Budget total hors TVA" in page.evaluate("window.copied")
        assert not page.evaluate("window.dataLayer")
        page.locator('input[name=months]').fill("121")
        expect(page.locator("#months-error")).to_contain_text("120")
        expect(page.locator(".estimate-copy")).to_be_hidden()

        page.set_viewport_size({"width": 360, "height": 720})
        page.goto(origin + "/contact.html?lang=fr#enquiry")
        guard = "!window.dispatchEvent(new Event('beforeunload', {cancelable: true}))"
        assert not page.evaluate(guard)
        service = page.locator("#enquiry-service")
        service.select_option("support")
        assert page.evaluate(guard)
        service.select_option("")
        assert not page.evaluate(guard)
        page.locator("summary").click()
        page.locator("#timeline").select_option("later")
        assert page.evaluate(guard)
        page.locator("#timeline").select_option("")
        assert not page.evaluate(guard)
        submit = page.locator("button[type=submit]:visible")
        page.locator("#email").fill("invalid")
        submit.click()
        expect(page.locator("#name")).to_be_focused()
        expect(page.locator(".field-error:visible")).to_have_count(4)
        expect(page.locator("#email-error")).to_contain_text("valide")
        page.locator('[data-lang="en"]').click()
        expect(page.locator("#privacy-error")).to_contain_text("privacy policy")
        page.locator("#name").fill("Test")
        page.locator("#email").fill("test@example.invalid")
        page.locator("#message").fill("Draft text")
        page.locator("#privacy").check()
        expect(page.locator(".field-error:visible")).to_have_count(0)
        assert page.evaluate(guard)
        page.route("https://formspree.io/**", lambda route: route.fulfill(status=503, json={}))
        submit.click()
        status = page.locator("#formMessage")
        expect(status).to_contain_text("unconfirmed")
        page.locator('[data-lang="fr"]').click()
        expect(status).to_contain_text("non confirmé")
        assert page.evaluate(guard)
        service.select_option("support")
        page.locator("#subject").fill("Mon projet")
        page.evaluate("Object.defineProperty(navigator, 'clipboard', {value: undefined})")
        page.locator(".copy-enquiry").click()
        copied = page.locator("#enquiry-copy")
        expect(copied).to_be_focused()
        assert "Assistance informatique" in copied.input_value() and "Mon projet" in copied.input_value()
        page.route("https://formspree.io/**", lambda route: route.fulfill(json={"next": "  "}))
        submit.click()
        expect(status).to_contain_text("non confirmé")
        expect(copied).to_have_value("")
        expect(page.locator("#message")).to_have_value("Draft text")
        page.route("https://formspree.io/**", lambda route: route.fulfill(json={"ok": True}))
        submit.click()
        expect(status).to_contain_text("Merci")
        assert not page.evaluate(guard)
        page.locator("#message").fill("Another enquiry")
        expect(status).to_be_hidden()
        assert page.evaluate(guard)
        # Both registered apps need the notice to work without scripts or consent.
        with browser.new_page(java_script_enabled=False, viewport={"width": 360, "height": 800}) as notice:
            notice.goto(origin + "/linkedin-apps.html")
            expect(notice.locator("h1")).to_contain_text("Skylar Author")
            expect(notice.locator("h1")).to_contain_text("Skylar Editorial")
            expect(notice.locator("script")).to_have_count(0)
            for language in ("fr", "en"):
                notice.locator(f'nav a[href="#{language}"]').click()
                expect(notice.locator(f"#{language} h2")).to_be_in_viewport()
                expect(notice.locator(f'#{language} a[href="mailto:privacy@skylar-solutions.com"]')).to_be_visible()
            assert notice.evaluate("document.documentElement.scrollWidth <= innerWidth")
        assert not errors, errors
    finally:
        context.close()
