"""Read-only price/balance checks. --owner requires a fresh auth-session --self.
No test overwrites the owner's saved Replicate balance.
"""
import asyncio
import sys
from pathlib import Path
from playwright.async_api import async_playwright

OUT = Path("/tmp/browser/owner-balance")
OUT.mkdir(parents=True, exist_ok=True)

async def main():
    async with async_playwright() as playwright:
        browser = await playwright.chromium.launch(headless=True)
        if "--owner" in sys.argv:
            from lovable_playwright_defaults import signed_in_context
            context = await signed_in_context(browser)
        else:
            context = await browser.new_context()
        page = await context.new_page()
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        for width, height in [(1280, 1800), (390, 844)]:
            await page.set_viewport_size({"width": width, "height": height})
            await page.goto("http://localhost:8080/pricing")
            if "--owner" not in sys.argv:
                await page.wait_for_url("**/auth")
                await page.get_by_role("textbox", name="Email", exact=True).wait_for()
                assert await page.get_by_test_id("owner-balance-banner").count() == 0
                assert await page.get_by_test_id("owner-replicate-balance").count() == 0
                await page.screenshot(path=str(OUT / f"signed-out-{width}.png"))
                print(f"PASS signed-out owner information hidden at {width}px; pricing requires sign-in")
                continue
            prices = page.get_by_test_id("generation-prices")
            await prices.wait_for()
            text = await prices.inner_text()
            assert all(value in text for value in ["75", "110", "480", "35", "40"])
            assert await page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
            await prices.screenshot(path=str(OUT / f"prices-{width}.png"))
            print(f"PASS prices and layout at {width}px")
        if "--owner" in sys.argv:
            await page.goto("http://localhost:8080/history")
            await page.get_by_label("Current Replicate balance in dollars").wait_for()
            await page.get_by_label("Warn me below this many dollars").wait_for()
            await page.screenshot(path=str(OUT / "owner-history.png"))
            print("PASS owner settings loaded (saved balance untouched)")
        assert not errors, errors
        await browser.close()

asyncio.run(main())