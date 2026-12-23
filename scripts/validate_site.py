#!/usr/bin/env python3
"""Static validation checks for the public Skylar Solutions site."""

from __future__ import annotations

import argparse
import hashlib
import re
import sys
from html.parser import HTMLParser
import xml.etree.ElementTree as ET
from pathlib import Path
from urllib.parse import unquote, urlsplit

ROOT = Path(__file__).resolve().parents[1]
PUBLIC_PAGES = [
    ROOT / "index.html",
    ROOT / "about.html",
    ROOT / "blog.html",
    ROOT / "contact.html",
    ROOT / "careers.html",
    ROOT / "privacy-policy.html",
    ROOT / "terms.html",
    ROOT / "services" / "services.html",
    ROOT / "services" / "app-development.html",
    ROOT / "services" / "ai-data-sciences.html",
    ROOT / "services" / "cyber-security.html",
    ROOT / "services" / "collaboration-solutions.html",
    ROOT / "services" / "blockchain-nft.html",
    ROOT / "services" / "support.html",
]
HTML_EXCLUSIONS = {
    ROOT / "services" / "service-template.html",
    ROOT / "services" / "service-footer-template.html",
}


def read_text(path: Path) -> str:
    return path.read_text(encoding="utf-8", errors="ignore")


def check_stylesheet_versions(refresh: bool) -> list[str]:
    """Keep local CSS links and their preloads on the same content-specific URL."""
    issues = []
    links = re.compile(r"""(\bhref=["'])([^"']+\.css)(?:\?v=[a-f0-9]+)?(?=["'])""")

    for page in ROOT.rglob("*.html"):
        if ".git" in page.parts:
            continue

        def version(match: re.Match) -> str:
            prefix, href = match.groups()
            url = urlsplit(href)
            if url.scheme or url.netloc:
                return match.group()
            base = ROOT if href.startswith("/") else page.parent
            css = (base / unquote(href).lstrip("/")).resolve()
            if ROOT not in css.parents or not css.is_file():
                issues.append(f"{page.relative_to(ROOT)} -> missing local stylesheet {href}")
                return match.group()
            digest = hashlib.sha256(css.read_bytes()).hexdigest()[:12]
            return f"{prefix}{href}?v={digest}"

        original = read_text(page)
        updated = links.sub(version, original)
        if updated != original:
            if refresh:
                page.write_text(updated, encoding="utf-8")
            else:
                issues.append(f"{page.relative_to(ROOT)} -> stale CSS URL. "
                              "Run python3 scripts/validate_site.py --refresh-css")
    return issues


def check_internal_links() -> list[str]:
    issues: list[str] = []

    for path in ROOT.rglob("*.html"):
        if path in HTML_EXCLUSIONS or ".git" in path.parts:
            continue

        text = read_text(path)

        for match in re.finditer(r"""(?:href|src)=['"]([^'"]+)['"]""", text):
            target = match.group(1)
            if target.startswith(("http://", "https://", "mailto:", "tel:", "javascript:", "data:")):
                continue

            url = urlsplit(target)
            asset = unquote(url.path)
            base = ROOT if asset.startswith("/") else path.parent
            resolved = (base / asset.lstrip("/")).resolve() if asset else path
            if resolved.is_dir():
                resolved = resolved / "index.html"
            if not resolved.exists():
                issues.append(f"{path.relative_to(ROOT)} -> missing asset/link target: {target}")
            elif url.fragment and resolved.suffix == ".html":
                identifiers = re.findall(r"""\sid=["']([^"']+)["']""", read_text(resolved))
                if unquote(url.fragment) not in identifiers:
                    issues.append(f"{path.relative_to(ROOT)} -> missing anchor: {target}")

    return issues


def check_public_pages() -> list[str]:
    issues: list[str] = []

    for path in PUBLIC_PAGES:
        text = read_text(path)
        rel = path.relative_to(ROOT)

        has_language_buttons = (
            re.search(r'<button[^>]+data-lang="en"', text) is not None
            and re.search(r'<button[^>]+data-lang="fr"', text) is not None
        )

        expectations = {
            "canonical link": 'rel="canonical"' in text,
            "cookie consent stylesheet": "cookie-consent.css" in text,
            "cookie consent script": "cookie-consent.js" in text,
            "language switcher buttons": has_language_buttons,
            "deferred shared script": re.search(r'<script src="(?:\.\./)?script\.js" defer', text)
            is not None,
            "translated title metadata": "data-title-en" in text and "data-title-fr" in text,
        }

        for label, ok in expectations.items():
            if not ok:
                issues.append(f"{rel} -> missing {label}")

        disallowed = {
            "placeholder analytics": "G-XXXXXXXXXX",
            "hardcoded GTM bootstrap": "GTM-WLX4WF3M",
            "hash-based language toggle": 'href="#" data-lang="',
            "hardcoded cookie banner": 'id="cookieConsent"',
        }

        for label, marker in disallowed.items():
            if marker in text:
                issues.append(f"{rel} -> contains {label}")

    return issues


def check_search_urls() -> list[str]:
    origin = "https://" + read_text(ROOT / "CNAME").strip()
    expected = set()
    issues = []
    for page in [*PUBLIC_PAGES, *ROOT.glob("blog-*.html")]:
        path = "" if page == ROOT / "index.html" else page.relative_to(ROOT).as_posix()
        url = f"{origin}/{path}"
        expected.add(url)
        markup = read_text(page)
        if f'rel="canonical" href="{url}"' not in markup:
            issues.append(f"{page.name} -> expected canonical URL {url}")

        if page.parent == ROOT / "services":
            for name in ("og:type", "og:title", "og:description", "og:image"):
                if f'property="{name}" content="' not in markup:
                    issues.append(f"{page.name} -> missing {name} for service sharing")
            if f'property="og:url" content="{url}"' not in markup:
                issues.append(f"{page.name} -> social preview URL differs from canonical")
        for target in re.findall(re.escape(origin) + r'(/[^"\s<>]*?\.html)', markup):
            if not (ROOT / target.lstrip("/")).is_file():
                issues.append(f"{page.name} -> missing production page {target}")

    locations = {node.text for node in ET.parse(ROOT / "sitemap.xml").iterfind(".//{*}loc")}
    if locations != expected:
        issues.append("sitemap.xml -> URLs differ from the configured public pages")
    if f"Sitemap: {origin}/sitemap.xml" not in read_text(ROOT / "robots.txt").splitlines():
        issues.append("robots.txt -> sitemap URL differs from configured domain")
    return issues


def check_redirect_page() -> list[str]:
    issues: list[str] = []
    redirect_page = ROOT / "en" / "index.html"
    text = read_text(redirect_page)

    if "../index.html" not in text:
        issues.append("en/index.html -> expected redirect to ../index.html")

    return issues


IMG = re.compile(r"<img\b[^>]*>")


def check_social_images() -> list[str]:
    """Every public page must carry a Twitter/X preview image with alt text.

    A link shared on X renders without any image when the page only declares
    the Open Graph tag, because X reads the `twitter:*` names. The alt text
    is what describes the preview to a screen reader and to a crawler.
    """
    issues: list[str] = []
    for page in [*PUBLIC_PAGES, *ROOT.glob("blog-*.html")]:
        text = read_text(page)
        rel = page.relative_to(ROOT)
        match = re.search(r'<meta name="twitter:image" content="([^"]*)">', text)
        if not match or not match.group(1).strip():
            issues.append(f"{rel} -> missing twitter:image")
        alt = re.search(r'<meta name="twitter:image:alt" content="([^"]*)">', text)
        if not alt:
            issues.append(f"{rel} -> missing twitter:image:alt")
        elif not alt.group(1).strip():
            issues.append(f"{rel} -> empty twitter:image:alt")
    return issues


def check_images() -> list[str]:
    """Every image must carry alt text and its intrinsic dimensions.

    A missing width/height lets the browser reserve no space for the image,
    so the page shifts when it loads (a Core Web Vitals problem) and the
    Lighthouse performance budget moves for the wrong reason.
    """
    issues: list[str] = []
    for page in sorted(ROOT.rglob("*.html")):
        if page in HTML_EXCLUSIONS or "node_modules" in page.parts:
            continue
        text = read_text(page)
        for tag in IMG.findall(text):
            name = page.relative_to(ROOT)
            if "alt=" not in tag:
                issues.append(f"{name}: <img> without alt text")
            if "width=" not in tag or "height=" not in tag:
                issues.append(f"{name}: <img> without width/height: {tag[:80]}")
    return issues


VOID_ELEMENTS = {"area", "base", "br", "col", "embed", "hr", "img", "input",
                 "link", "meta", "param", "source", "track", "wbr"}


def check_tag_balance() -> list[str]:
    """Every element opened in a page must close in the same element.

    One missing quote lets the browser nest the rest of the page inside a
    language span, so half the content disappears for one language and no
    other static check notices.
    """
    issues: list[str] = []

    class Balance(HTMLParser):
        def __init__(self, page: Path):
            super().__init__()
            self.page, self.stack, self.issues = page, [], []

        def handle_starttag(self, tag, attrs):
            if tag not in VOID_ELEMENTS:
                self.stack.append((tag, self.getpos()[0]))

        def handle_startendtag(self, tag, attrs):
            pass

        def handle_endtag(self, tag):
            for index in range(len(self.stack) - 1, -1, -1):
                if self.stack[index][0] == tag:
                    if index != len(self.stack) - 1:
                        open_tags = ", ".join(f"<{name}> (line {line})" for name, line in self.stack[index + 1:])
                        self.issues.append(f"{self.page.relative_to(ROOT)}: line {self.getpos()[0]} </{tag}> closes over unclosed {open_tags}")
                    del self.stack[index:]
                    return
            self.issues.append(f"{self.page.relative_to(ROOT)}: line {self.getpos()[0]} stray </{tag}>")

    for page in sorted(ROOT.rglob("*.html")):
        if page in HTML_EXCLUSIONS or "node_modules" in page.parts:
            continue
        parser = Balance(page)
        parser.feed(read_text(page))
        issues.extend(parser.issues)
    return issues


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--refresh-css", action="store_true",
                        help="Update local stylesheet and preload URLs before validating")
    args = parser.parse_args()
    issues = check_stylesheet_versions(args.refresh_css)
    issues.extend(check_internal_links())
    issues.extend(check_public_pages())
    issues.extend(check_redirect_page())
    issues.extend(check_search_urls())
    issues.extend(check_social_images())
    issues.extend(check_images())
    issues.extend(check_tag_balance())

    if issues:
        print("Site validation failed:\n")
        for issue in issues:
            print(f"- {issue}")
        return 1

    print("Site validation passed.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
