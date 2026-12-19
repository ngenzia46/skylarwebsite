"""Check actual rendered bounds on the pages leading to an enquiry."""

from urllib.parse import urlsplit


def exercise_layout(browser, origin):
    context = browser.new_context(locale="en-GB", reduced_motion="reduce")
    page = context.new_page()
    page.route("**/*", lambda route: route.continue_()
               if urlsplit(route.request.url).hostname == "127.0.0.1" else route.abort())
    failures = []

    def check_layout(path, width, lang):
        page.set_viewport_size({"width": width, "height": 844})
        page.goto(f"{origin}/{path}?lang={lang}")
        page.evaluate("document.fonts.ready")
        if not path:
            page.locator("#cookieConsent").wait_for(state="visible", timeout=3000)
        problems = page.evaluate("""() => {
            const issues = [];
            const rect = element => element.getBoundingClientRect();
            const one = selector => document.querySelector(selector);
            const visible = selector => [...document.querySelectorAll(selector)]
                .filter(el => rect(el).width > 0);
            if (document.documentElement.scrollWidth > innerWidth + 1) {
                const wide = visible('body *').filter(el => rect(el).right > innerWidth + 1);
                issues.push('page overflow: ' + wide.slice(0, 5).map(el => el.className || el.tagName));
            }
            const menu = innerWidth > 1024 ? one('.navbar') : one('.language-switcher');
            if (rect(one('.logo')).right > rect(menu).left + 1) issues.push('header overlap');
            for (const el of visible('.logo, .language-switcher, h1, .hero-cta a, .action-link, ' +
                    '.client-logos img, .planning-links a, .service-enquiry, .form-control, .btn-submit')) {
                const r = rect(el);
                if (r.x < -1 || r.right > innerWidth + 1 || el.scrollWidth > el.clientWidth + 2)
                    issues.push('clipped ' + (el.className || el.tagName));
            }
            if (one('.home-hero')) {
                const banner = one('#cookieConsent');
                if (banner && rect(banner).height &&
                        rect(banner).top < rect(one('.hero-cta .btn-primary')).bottom)
                    issues.push('consent obscures enquiry');
                if (visible('.hero-image img').length !== 1 || visible('.client-logos img').length !== 6)
                    issues.push('hidden photography or client marks');
                if (visible('.planning-links a').length !== 3) issues.push('tools missing');
            }
            const cards = visible('.service-card');
            for (const card of cards) {
                const links = visible('.service-card a').filter(el => card.contains(el));
                if (links.length !== 1 || rect(links[0]).height < 44 ||
                    getComputedStyle(links[0]).color === getComputedStyle(card).backgroundColor)
                    issues.push('service link ' + card.innerText.split('\\n')[0]);
            }
            return issues;
        }""")
        if not path:
            page.locator(".hero-image img, .client-logos img, .logo img").evaluate_all(
                "images => Promise.all(images.map(image => image.decode()))")
        if problems:
            failures.append((path or "index.html", width, lang, problems))

    try:
        for path in ["", "services/services.html", "contact.html", "services/ai-data-sciences.html",
                     "blog.html"]:
            for width in [320, 390, 760, 768, 1024, 1025, 1440]:
                for lang in ["fr", "en"]:
                    check_layout(path, width, lang)
        assert not failures, failures
        print("70 bilingual layout checks passed")
    finally:
        context.close()
