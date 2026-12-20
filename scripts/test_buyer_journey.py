"""Exercise archived advice, service discovery and attributed project enquiries."""

from pathlib import Path
from urllib.parse import parse_qs, urlsplit

from playwright.sync_api import expect


def exercise_linkedin(page, origin):
    company = "https://www.linkedin.com/company/skylar-solutions-srl/home/"
    articles = sorted(Path(__file__).resolve().parents[1].glob("blog-*.html"))
    events = "(window.dataLayer || []).filter(e => e.event === 'linkedin_click')"
    # Exercise the real click handler without opening LinkedIn.
    click = """a => {
        a.addEventListener('click', e => e.preventDefault(), { once: true });
        a.click();
    }"""
    for lang, width in (("en", 1366), ("fr", 360)):
        page.set_viewport_size({"width": width, "height": 844})
        for path in ["index.html", "blog.html", *(a.name for a in articles)]:
            page.goto(f"{origin}/{path}?lang={lang}&private=omit#fragment")
            follow = page.locator(".linkedin-follow")
            expect(follow).to_have_attribute("href", company)
            expect(follow.locator(f"[data-lang-{lang}]")).to_be_visible()
            for link in page.locator(".linkedin-follow:visible, .linkedin-share:visible").all():
                box = link.bounding_box()
                assert box["height"] >= 44 and 0 <= box["x"] <= width - box["width"] + 1, (path, box)
            if not path.startswith("blog-"):
                continue
            share = page.locator(".linkedin-share:visible")
            expect(share).to_have_text("Share on LinkedIn" if lang == "en" else "Partager sur LinkedIn")
            url = urlsplit(share.get_attribute("href"))
            assert (url.scheme, url.netloc, url.path) == ("https", "www.linkedin.com", "/sharing/share-offsite/")
            target = urlsplit(parse_qs(url.query)["url"][0])
            assert target._replace(query="").geturl() == f"https://www.skylar-solutions.com/{path}"
            assert parse_qs(target.query) == {
                "lang": [lang], "utm_source": ["linkedin"], "utm_medium": ["social"],
                "utm_campaign": ["article_share"], "utm_content": [path[5:-5]],
            }
            share.evaluate(click)
            follow.evaluate(click)
            assert page.evaluate(events) == [
                {"event": "linkedin_click", "linkedin_action": action, "language": lang}
                for action in ("share", "follow")
            ]
    page.context.add_cookies([dict(name="skylar_cookie_consent", value="declined", url=origin)])
    page.reload()
    page.locator(".linkedin-share:visible").evaluate(click)
    page.locator(".linkedin-follow").evaluate(click)
    assert not page.evaluate(events)
    print(f"LinkedIn checks passed for {len(articles)} articles in both languages and both consent states")


def exercise_buyers(browser, origin):
    context = browser.new_context(locale="en-GB", viewport={"width": 390, "height": 844})
    context.add_cookies([dict(name="skylar_cookie_consent", value="accepted", url=origin)])
    page = context.new_page()
    page.route("**/*", lambda route: route.continue_()
               if urlsplit(route.request.url).hostname == "127.0.0.1" else route.abort())
    try:
        page.goto(origin + "/blog.html?lang=fr")
        query = page.get_by_role("searchbox", name="Rechercher dans les articles")
        query.fill("cote ivoire")
        expect(page.locator(".blog-card:visible")).to_have_count(1)
        expect(page.locator("#archive-count")).to_have_text("1 article")
        page.locator('[data-filter="security"]:visible').click()
        expect(page.locator("#archive-count")).to_have_text("Aucun article trouvé.")
        page.get_by_role("button", name="Effacer la recherche et les filtres").click()
        expect(query).to_be_focused()
        expect(page.locator(".blog-card:visible")).to_have_count(page.locator(".blog-card").count())
        for slug in ("odoo-mistakes", "blockchain-enterprise", "it-support-strategy"):
            link = page.locator(f'h2 a[href="blog-{slug}.html"]')
            expect(link.locator("[data-lang-fr]")).to_be_visible()
            link.click()
            expect(page.locator("article div[lang=fr] h2").first).to_be_visible()
            page.locator('button[data-lang="en"]').click()
            expect(page.locator("article div[lang=en] h2").first).to_be_visible()
            assert parse_qs(urlsplit(page.url).query)["lang"] == ["en"]
            page.goto(origin + "/blog.html?lang=fr")

        page.goto(origin + "/services/ai-data-sciences.html?lang=fr")
        page.get_by_role("link", name="Rapprochement des paiements M-PESA au Kenya").click()
        page.locator('article a[href*="edition="]').click()
        expect(page.locator("#subject")).to_have_value("Rapprochement des paiements M-PESA")
        page.locator('button[data-lang="en"]').click()
        expect(page.locator("#subject")).to_have_value("M-PESA reconciliation")
        params = parse_qs(urlsplit(page.url).query)
        assert params["topic"] == ["ai-data-sciences"] and params["lang"] == ["en"]
        assert urlsplit(page.url).fragment == "enquiry"

        page.locator("#name").fill("Example")
        page.locator("#email").fill("prospect@example.invalid")
        page.locator("#message").fill("Original scope")
        page.locator("#privacy").check()
        pending = []
        page.route("https://formspree.io/**", lambda route: pending.append(route))
        page.locator("button[type=submit]:visible").click()
        expect(page.locator("#contactForm")).to_have_attribute("aria-busy", "true")
        page.locator("#message").fill("Updated scope")
        assert len(pending) == 1
        body = pending[0].request.post_data_buffer
        assert b'kenya-mpesa-reconciliation' in body and b'Original scope' in body
        assert b'Updated scope' not in body
        pending[0].fulfill(json={"ok": True})
        expect(page.locator("#formMessage")).to_contain_text("later edits")
        expect(page.locator("#message")).to_have_value("Updated scope")
        events = page.evaluate("window.dataLayer.filter(e => e.event === 'generate_lead')")
        assert events == [{"event": "generate_lead", "language": "en",
                           "enquiry_topic": "ai-data-sciences",
                           "enquiry_edition": "kenya-mpesa-reconciliation"}]
        page.goto(origin + "/contact.html?topic=support&edition=kenya-mpesa-reconciliation&lang=en")
        expect(page.locator("#subject")).to_have_value("IT support")
        page.goto(origin + "/contact.html?lang=unsupported&topic=unknown&edition=private-text")
        expect(page.locator("#subject")).to_have_value("")
        expect(page.locator("html")).to_have_attribute("lang", "en")
        exercise_linkedin(page, origin)
    finally:
        context.close()
