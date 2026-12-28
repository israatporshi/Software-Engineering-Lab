import os
import re
import subprocess
import time
from pathlib import Path

import pytest
import pytest_html
from pytest_metadata.plugin import metadata_key
from selenium import webdriver

ROOT = Path(__file__).resolve().parents[1]


def pytest_addoption(parser):
    parser.addoption("--headed", action="store_true", help="Show Chrome during the tests")


def pytest_html_report_title(report):
    report.title = "VoiceDesk BD | Citizen complaints | Selenium"


@pytest.fixture(scope="session")
def demo(tmp_path_factory):
    log = tmp_path_factory.mktemp("voicedesk") / "demo.log"
    with log.open("wb") as output:
        process = subprocess.Popen(
            ["node", "--import", "tsx", "scripts/demo.js"],
            cwd=ROOT / "backend",
            env={**os.environ, "OPEN_DEMO": "0"},
            stdout=output,
            stderr=subprocess.STDOUT,
        )
        try:
            deadline = time.monotonic() + 300
            while time.monotonic() < deadline and process.poll() is None:
                content = log.read_text(encoding="utf-8", errors="replace")
                url = re.search(r"Open (http://127\.0\.0\.1:\d+)/login", content)
                if url:
                    yield url.group(1)
                    return
                time.sleep(0.25)
            pytest.fail(f"Local demo did not start. See {log}")
        finally:
            if process.poll() is None:
                process.terminate()
                try:
                    process.wait(timeout=10)
                except subprocess.TimeoutExpired:
                    process.kill()
                    process.wait()


@pytest.fixture(scope="session")
def browser(demo, pytestconfig):
    os.environ.setdefault("SE_AVOID_STATS", "true")
    options = webdriver.ChromeOptions()
    if not pytestconfig.getoption("--headed"):
        options.add_argument("--headless")
    options.add_argument("--window-size=1440,1150")
    options.add_argument("--lang=en-US")
    options.add_experimental_option("prefs", {
        "credentials_enable_service": False,
        "profile.password_manager_enabled": False,
        "profile.password_manager_leak_detection": False,
    })
    with webdriver.Chrome(options=options) as driver:
        metadata = pytestconfig.stash[metadata_key]
        metadata["Chrome"] = driver.capabilities["browserVersion"]
        metadata["ChromeDriver"] = driver.capabilities["chrome"]["chromedriverVersion"].split()[0]
        metadata["Database"] = "Temporary PostgreSQL (PGlite)"
        yield driver


@pytest.hookimpl(hookwrapper=True)
def pytest_runtest_makereport(item):
    outcome = yield
    report = outcome.get_result()
    driver = item.funcargs.get("browser")
    if report.when == "call" and driver and item.config.getoption("htmlpath"):
        extras = getattr(report, "extras", [])
        extras.append(pytest_html.extras.png(driver.get_screenshot_as_base64(), name="Chrome screenshot"))
        report.extras = extras
