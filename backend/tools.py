# region # # # ESLINT SYNTAX CHECKER # # # #
# NOTE: needed to set up a new npm project and install eslint:
# npm install --save-dev eslint @html-eslint/parser @html-eslint/eslint-plugin
# https://html-eslint.org/docs/getting-started

import  subprocess, os, shutil, sys, re
import logging
from html import unescape

logger = logging.getLogger(__name__)

def find_eslint_cmd():
    # Prefer a globally installed eslint on PATH
    eslint_path = shutil.which("eslint")
    if eslint_path:
        return [eslint_path]

    # Fall back to npx (bundled with npm) which will run local project eslint
    npx_path = shutil.which("npx")
    if npx_path:
        return [npx_path, "eslint"]

    # On Windows with npm, the npm binaries may be under %APPDATA%\npm
    # shutil.which should have found them, but if not, provide a helpful error later.
    return None

cmd_prefix = find_eslint_cmd()
if cmd_prefix is None:
    logger.error(
        "Couldn't find 'eslint' or 'npx' in PATH.\n"
        "Please install ESLint globally (npm i -g eslint) or run this script from a project with eslint installed and ensure npx is available."
    )
    sys.exit(2)


def check_syntax(filepath: str) -> dict:
    """Check for syntax errors in HTML/JS code."""

    cmd = cmd_prefix + [filepath, "--fix"]

    res = subprocess.run(
        cmd,
        capture_output = True,
        text = True,
        shell = False,
    )

    logger.info("ESLint result: %s", res)

    if res.returncode != 0:
        logger.error("Error occurred while running ESLint: %s", res.stderr)
        # TODO: handle error appropriately

    return res.stdout


# endregion # # # ESLINT SYNTAX CHECKER # # # #

# region # # # PLAYWRIGHT RUNTIME CHECKER # # # #

# NOTE: https://playwright.dev/python/docs/intro
# pip install pytest-playwright
# playwright install


from playwright.sync_api import sync_playwright, ConsoleMessage, Error
import time
import pathlib

# TODO: make screenshot path relative to the HTML file's directory
# TODO: maybe turn the errors into a more digestible format?

def _file_url_for_path(path: str) -> str:
    # Ensure proper file:// URL formatting for Windows and other platforms
    p = pathlib.Path(path).resolve()
    return p.as_uri()


def check_html_runtime(html_filepath: str, img_filepath: str, wait_seconds: float = 1.5) -> list[str]:
    """Load an HTML file with Playwright and collect console errors and page errors.

    Returns a list of formatted strings like:
      "console | <text> | <url:lineNumber?>"
      "pageerror | <stack>"
      "crash | page crashed"
    """
    with sync_playwright() as p:
        browser = p.chromium.launch(headless = True)
        page = browser.new_page()
        errors = []

        def _on_console(msg: ConsoleMessage):
            try:
                mtype = msg.type
                text = msg.text()
                loc = None
                if msg.location:
                    loc = f"{msg.location.get('url')}:{msg.location.get('lineNumber')}"
                if mtype == "error":
                    formatted = f"console | {text}" + (f" | {loc}" if loc else "")
                    errors.append(formatted)
            except Exception:
                # defensive: ensure handler never crashes
                errors.append(f"console | {str(msg)}")

        page.on("console", _on_console)

        def _on_page_error(err: Error):
            stack = getattr(err, "stack", str(err))
            errors.append(f"pageerror | {stack}")

        page.on("pageerror", _on_page_error)

        page.on("crash", lambda: errors.append("crash | page crashed"))

        file_url = _file_url_for_path(html_filepath)
        resp = page.goto(file_url)

        # wait briefly so setTimeout/async errors have a chance to fire
        time.sleep(wait_seconds)
                # also wait for network / load just in case
        try:
            page.wait_for_load_state("networkidle", timeout = 500)
        except Exception:
            # ignore timeouts here; errors may still have been captured
            pass


        # TODO: Click on EVERYTHING
        
        page.on("dialog", lambda d: d.dismiss())

        # Try clicking every element under <body>
        elements_to_try = page.query_selector_all("body *")
        logger.info("Found %s elements to try clicking in runtime test.", len(elements_to_try))
        for i in range(len(elements_to_try)):
            try:
                if i >= len(elements_to_try):
                    break
                el = elements_to_try[i]
            except Exception:
                continue

            # skip elements with no box / not visible
            try:
                box = el.bounding_box()
                if not box or box["width"] <= 0 or box["height"] <= 0:
                    continue
            except Exception:
                # if bounding_box() fails, still attempt a click
                pass

            try:
                el.scroll_into_view_if_needed()
            except Exception:
                pass

            try:
                el.click(timeout = 1000)
            except Exception:
                # fallback: try invoking click in page context (sometimes works when handle.click fails)
                try:
                    page.evaluate("(e) => { e.click(); }", el)
                except Exception:
                    # if clicking caused navigation, try to recover by reloading the original file
                    try:
                        page.goto(file_url)
                        time.sleep(0.2)
                    except Exception:
                        pass

            # small pause to let any handlers run
            page.wait_for_timeout(100)

        # close any popup pages that were opened
        for ctx in browser.contexts:
            for pg in ctx.pages:
                if pg != page:
                    try:
                        pg.close()
                    except Exception:
                        pass


        # ensure main page is front and scrolled to top before taking screenshot
        try:
            page.bring_to_front()
        except Exception:
            pass

        try:
            page.evaluate(
                "() => { window.scrollTo(0, 0); try { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); } catch(e){} }"
            )
            page.wait_for_timeout(250)
            try:
                page.focus("body")
            except Exception:
                pass
        except Exception:
            # fallback: reload the original file to try to get back to a clean top-of-page state
            try:
                page.goto(file_url)
                page.wait_for_load_state("networkidle", timeout = 1000)
            except Exception:
                pass

        page.screenshot(path = img_filepath, full_page = True)

        browser.close()

        errors = list(set(errors))  # deduplicate

        logger.info("Playwright runtime check found %s errors.", len(errors))

        return errors



def take_section_screenshots(path: str, wait_seconds: float = 1.5) -> list[str]:
    """
    Load an HTML file with Playwright and take screenshots of sections.
    Path should be the directory that contains the index.html and screenshot files.
    Returns a list of filenames of the screenshots taken.
    """
    with sync_playwright() as p:

        screenshot_files = []

        browser = p.chromium.launch(headless=True)
        page = browser.new_page()
       
        file_url = _file_url_for_path(path + "/index.html")
        resp = page.goto(file_url)

        time.sleep(wait_seconds)

        sections = page.query_selector_all("section")  # or div.section, main > div, etc.

        if len(sections) <= 1:
            # Take full page screenshot if no sections found
            screenshot_path = path + "/screenshot.png"
            page.screenshot(path = screenshot_path, full_page = True)
            screenshot_files.append(screenshot_path)
            # TODO: cut it up by screen-height chunks?

        else:
            # there are multiple sections; screenshot each
            for i, section in enumerate(sections):
                box = section.bounding_box()
                if not box:
                    continue
                page.evaluate(f"window.scrollTo(0, {box['y']})")
                page.wait_for_timeout(500)
                screenshot_path = path + f"/section_{i+1}.png"
                section.screenshot(path = screenshot_path)
                screenshot_files.append(screenshot_path)

        browser.close()

        return screenshot_files


# endregion # # # PLAYWRIGHT RUNTIME CHECKER # # # #

# region # # # HTML UTILS # # # #

def extract_html_block(response:str) -> str:
    # If response contains a fenced HTML code block, extract its contents; otherwise use full response
    m = re.search(r"```(?:\s*html)?\s*\n?(.*?)```", response, re.DOTALL | re.IGNORECASE)
    if m:
        code = m.group(1).strip()
    else:
        # fallback: any fenced block containing <html>
        m2 = re.search(r"```(.*?)```", response, re.DOTALL)
        if m2 and "<html" in m2.group(1).lower():
            code = m2.group(1).strip()
        elif "<html" in response.lower():
            code = response.strip()
        else:
            code = response

    return code


def extract_content(html_code:str) -> dict:
    """
    given a html document as a string, extract the content of the tutorial

    returns:

    {
        "title": "Undefined",
        "tagline": "Error extracting project information",
        "body": "",
        "style": "",
        "script": "",
    }
    """

    result = {
        "title": "",
        "tagline": "",
        "body": "",
        "style": "",
        "script": "",
    }
    

    try:
        m = re.search(r"<h1\s*id=['\"]?tutorial-title['\"]?\s*>(.*?)</h1\s*>", html_code, re.IGNORECASE | re.DOTALL)
        if m:
            result["title"] = unescape(m.group(1).strip()).replace("<strong>", "").replace("</strong>", "")
        else:
            title_tag = re.search(r"<title>(.*?)</title>", html_code, re.IGNORECASE | re.DOTALL)
            if title_tag:
                result["title"] = unescape(title_tag.group(1).strip())
        m = re.search(r"<p\s*id=['\"]?tutorial-tagline['\"]?\s*>(.*?)</p\s*>", html_code, re.IGNORECASE | re.DOTALL)
        if m:
            result["tagline"] = unescape(m.group(1).strip())

        style = re.search(r"<style\s*>(.*?)</style\s*>", html_code, re.IGNORECASE | re.DOTALL)
        result["style"] = style.group(1).strip() if style else ""
        script = re.search(r"<script\s*>(.*?)</script\s*>", html_code, re.IGNORECASE | re.DOTALL)
        result["script"] = script.group(1).strip() if script else ""
        body = re.search(r"<body\s*>(.*?)</body\s*>", html_code, re.IGNORECASE | re.DOTALL)
        result["body"] = body.group(1).strip() if body else ""


    except Exception:
        pass
    
    return result

# endregion # # # HTML UTILS # # # #

if __name__ == "__main__":
    # simple test
    test_html_path = "tutorials/time_based_one_time_password_algorithm_6.html"
    html = ""

    with open(test_html_path, "r", encoding="utf-8") as f:
        html = f.read()

    # syntax_errors = check_syntax(test_html_path)
    # logger.info("%s", syntax_errors)


    # runtime_errors = check_html_runtime(
    #     html_filepath = test_html_path,
    #     img_filepath = "temp/test.png",
    #     wait_seconds = 2.0,
    # )

    # logger.info("%s", runtime_errors)



    results = extract_content(html)
    logger.info("%s", results["title"])
    logger.info("%s", results["tagline"])
