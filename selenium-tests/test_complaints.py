import re
import unicodedata
import wave
from pathlib import Path

import pytest
import pytest_html
from selenium.webdriver.common.by import By
from selenium.webdriver.support import expected_conditions as wait_for
from selenium.webdriver.support.ui import Select, WebDriverWait

BACKEND = Path(__file__).resolve().parents[1] / "backend"
AUDIO = BACKEND / "tests" / "fixtures"
WATER = "মিরপুরে তিন দিন ধরে পানি আসছে না।"
ANALYSIS = 'section[aria-label="AI analysis"]'


def nfc(text):
    return unicodedata.normalize("NFC", text)


class Citizen:
    def __init__(self, browser):
        self.browser = browser
        self.wait = WebDriverWait(browser, 30)

    def visible(self, css):
        return self.wait.until(wait_for.visibility_of_element_located((By.CSS_SELECTOR, css)))

    def button(self, label):
        locator = (By.XPATH, f"//button[normalize-space(.)='{label}']")
        return self.wait.until(wait_for.visibility_of_element_located(locator))

    def login(self, demo):
        self.browser.get(demo + "/login")
        self.visible("input[type=tel]").send_keys("01000000000")
        self.visible("input[type=password]").send_keys("BanglaDemo01")
        self.button("Sign in").click()
        self.visible("#complaint-text")

    def upload(self, path, engine="standard"):
        select = Select(self.visible("#speech-model"))
        if engine == "regional":
            self.wait.until(wait_for.presence_of_element_located(
                (By.CSS_SELECTOR, '#speech-model option[value="regional"]')
            ))
        select.select_by_value(engine)
        assert select.first_selected_option.get_attribute("value") == engine
        self.browser.find_element(By.CSS_SELECTOR, 'input[type="file"]').send_keys(str(path.resolve()))

    def transcript(self):
        WebDriverWait(self.browser, 125).until(wait_for.visibility_of_element_located(
            (By.CSS_SELECTOR, "audio[controls], [role=alert]")
        ))
        errors = self.browser.find_elements(By.CSS_SELECTOR, "[role=alert]")
        assert not errors, errors[0].text
        return self.visible("#complaint-text").get_property("value")

    def analyze(self, complaint=None):
        if complaint:
            self.visible("#complaint-text").send_keys(complaint)
        self.button("Analyze complaint").click()
        return self.visible(ANALYSIS)

    def field(self, name):
        panel = self.visible(ANALYSIS)
        return nfc(panel.find_element(By.XPATH, f".//dt[.='{name}']/following-sibling::dd").text)

    def score(self):
        label = self.visible(ANALYSIS + " strong").text
        assert re.fullmatch(r"\d{1,3}%", label)
        return int(label[:-1])

    def submit(self):
        self.button("Submit complaint").click()
        receipt = self.visible('main [role="status"]')
        self.button("Report another problem")
        assert "Complaint submitted" in receipt.text
        tracking = re.search(r"VD-\d+-[A-Z0-9]+", receipt.text)
        assert tracking
        return tracking.group(), receipt.text


@pytest.fixture
def citizen(browser, demo):
    page = Citizen(browser)
    page.login(demo)
    return page


def test_01_citizen_login(citizen, browser, demo):
    assert browser.current_url == demo + "/dashboard"
    assert "Demo Citizen" in browser.find_element(By.TAG_NAME, "body").text
    assert citizen.button("My complaints").is_enabled()


def test_02_bengali_text_input(citizen):
    field = citizen.visible("#complaint-text")
    field.send_keys(WATER)
    assert field.get_property("value") == WATER
    assert citizen.button("Analyze complaint").is_enabled()


def test_03_voice_file_upload(citizen):
    citizen.upload(AUDIO / "mirpur-water.wav")
    citizen.transcript()
    player = citizen.visible("audio[controls]")
    assert player.get_attribute("src").startswith("blob:")
    citizen.wait.until(lambda _: player.get_property("readyState") >= 1)
    assert 0 < player.get_property("duration") <= 30


def test_04_bengali_speech_to_text(citizen):
    citizen.upload(AUDIO / "mirpur-water.wav")
    assert nfc(citizen.transcript()) == nfc(WATER)
    citizen.analyze()
    assert nfc(citizen.visible("#review-description").get_property("value")) == nfc(WATER)


def test_05_regional_language_processing(citizen, extras):
    model = BACKEND / ".cache" / "regional" / "model" / "model.bin"
    engine = "regional" if model.exists() else "standard"
    citizen.upload(AUDIO / "dialects" / "drain.wav", engine)
    original = citizen.transcript()
    extras.append(pytest_html.extras.text(f"Speech engine: {engine}\n{original}", name="Transcript"))
    assert "বরিশাল" in original
    panel = citizen.analyze()
    standard = "বরিশালে ড্রেন বন্ধ, পানি জমে আছে"
    assert nfc(standard) in nfc(panel.text)
    assert nfc(standard) not in nfc(original)
    assert citizen.field("Category") == nfc("পানি নিষ্কাশন")
    panel.find_element(By.CSS_SELECTOR, "details summary").click()
    assert "→" in panel.text


def test_06_complaint_classification(citizen):
    citizen.analyze("খুলনায় ময়লা নিতে আসে না। ডাস্টবিন ভরে গেছে।")
    assert citizen.field("Category") == nfc("বর্জ্য ব্যবস্থাপনা")
    category = Select(citizen.visible('select[aria-label="Category"]'))
    assert category.first_selected_option.get_attribute("value") == "sanitation"


def test_07_location_extraction(citizen):
    citizen.analyze("মিরপুর ১০ নম্বরে তিন দিন ধরে পানি আসছে না।")
    assert citizen.field("Location") == "মিরপুর ১০"
    assert citizen.visible('input[placeholder="Area or landmark"]').get_property("value") == "মিরপুর ১০"


def test_08_severity_detection(citizen):
    citizen.analyze("বিদ্যুতের তার ছিঁড়ে রাস্তায় পড়ে আছে।")
    assert citizen.field("Severity") == "CRITICAL"


def test_09_department_recommendation(citizen):
    panel = citizen.analyze("সেতু ভেঙে চলাচল বন্ধ।")
    assert "Roads Department" in panel.text
    panel.find_element(By.XPATH, ".//summary[.='Department sources']").click()
    sources = panel.find_elements(By.CSS_SELECTOR, "details[open] div")
    assert len(sources) == 2
    assert "Roads Department" in sources[0].text


def test_10_confidence_score_display(citizen):
    panel = citizen.analyze(WATER)
    assert "Routing score" in panel.text
    assert 85 <= citizen.score() <= 100
    assert "Human review" not in panel.text


def test_11_ai_result_ui(citizen):
    panel = citizen.analyze(WATER)
    assert "Water Supply Department" in panel.text
    assert citizen.field("Category") == "পানি সরবরাহ"
    assert citizen.field("Severity") == "HIGH"
    assert citizen.field("Duration") == "তিন দিন"
    assert citizen.field("Location") == "মিরপুর"
    assert "পানি সরবরাহ স্বাভাবিক করা" in panel.text
    assert citizen.button("Submit complaint").is_enabled()


def test_12_complaint_submission(citizen):
    citizen.analyze(WATER)
    _, receipt = citizen.submit()
    assert "Assigned to Water Supply Department" in receipt
    assert citizen.field("Severity") == "HIGH"


def test_13_low_confidence_human_review(citizen):
    panel = citizen.analyze("পানি নাই কারেন্টও নাই")
    assert "Human review" in panel.text
    assert 0 <= citizen.score() < 60
    _, receipt = citizen.submit()
    assert "Pending human review" in receipt
    assert "Assigned to" not in receipt


def test_14_saved_complaint_after_reload(citizen, browser):
    citizen.upload(AUDIO / "mirpur-water.wav")
    original = citizen.transcript()
    assert nfc(original) == nfc(WATER)
    citizen.analyze()
    field = citizen.visible("#review-description")
    field.clear()
    corrected = "মিরপুর ১০ নম্বরে তিন দিন ধরে পানি আসছে না।"
    field.send_keys(corrected)
    citizen.button("Analyze again").click()
    assert citizen.field("Location") == "মিরপুর ১০"
    tracking, _ = citizen.submit()
    browser.refresh()
    citizen.button("My complaints").click()
    card = citizen.wait.until(wait_for.visibility_of_element_located((
        By.XPATH, f"//p[.='{tracking}']/ancestor::div[.//button[.='View details']][1]"
    )))
    assert nfc(corrected) in nfc(card.text)
    assert "Assigned" in card.text
    assert "Water Supply Department" in card.text
    card.find_element(By.XPATH, ".//button[.='View details']").click()
    assert citizen.field("Location") == "মিরপুর ১০"
    assert nfc(original) in nfc(card.text)


def test_15_invalid_input_validation(citizen, tmp_path):
    assert not citizen.button("Analyze complaint").is_enabled()
    citizen.visible("#complaint-text").send_keys("  না  ")
    assert not citizen.button("Analyze complaint").is_enabled()
    silence = tmp_path / "silent.wav"
    with wave.open(str(silence), "wb") as audio:
        audio.setparams((1, 2, 16000, 0, "NONE", ""))
        audio.writeframes(bytes(32000))
    citizen.upload(silence)
    assert nfc("কথা বোঝা যায়নি") in nfc(citizen.visible("[role=alert]").text)
    assert not citizen.button("Analyze complaint").is_enabled()
