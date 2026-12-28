import time
from pathlib import Path
from selenium import webdriver
from selenium.webdriver.chrome.service import Service
from selenium.webdriver.common.by import By


def wait_for(xpath):
    for i in range(120):
        items = driver.find_elements(By.XPATH, xpath)
        if items:
            return items[0]
        time.sleep(0.5)
    raise AssertionError("Could not find " + xpath)


def click_button(name):
    wait_for("//button[normalize-space(.)='" + name + "' and not(@disabled)]").click()


def analyze(text):
    driver.find_element(By.ID, "complaint-text").send_keys(text)
    click_button("Analyze complaint")
    return wait_for("//section[@aria-label='AI analysis']").text


def start_again():
    click_button("Back")
    click_button("মুছে ফেলুন")


audio = Path("backend/tests/fixtures/mirpur-water.wav").resolve()
assert audio.is_file(), "Run this file from the VoiceDesk project folder"
port = int(input("Demo port (example 5174): "))
driver = webdriver.Chrome(service=Service())

try:
    driver.maximize_window()
    driver.get("http://127.0.0.1:" + str(port) + "/login")
    wait_for("//input[@type='tel']").send_keys("01000000000")
    driver.find_element(By.CSS_SELECTOR, "input[type='password']").send_keys("BanglaDemo01")
    click_button("Sign in")
    wait_for("//textarea[@id='complaint-text']")
    assert driver.current_url.endswith("/dashboard")
    print("01 PASS  Citizen login")

    result = analyze("তিন দিন ধরে পানি আসছে না")
    assert "তিন দিন ধরে পানি আসছে না" in result
    print("02 PASS  Bengali text input")
    start_again()

    time.sleep(1)
    driver.find_element(By.XPATH, "//option[@value='standard']").click()
    driver.find_element(By.CSS_SELECTOR, "input[type='file']").send_keys(str(audio))
    wait_for("//audio[@controls]")
    assert driver.find_elements(By.CSS_SELECTOR, "audio[controls]")
    print("03 PASS  Audio upload")

    click_button("Analyze complaint")
    original = wait_for("//p[.='মূল ভয়েস ট্রান্সক্রিপ্ট']/following-sibling::p").text
    assert "মিরপুরে তিন দিন ধরে পানি আসছে না" in original
    print("04 PASS  Speech to text")
    start_again()

    result = analyze("মিরপুরে তিন দিন ধইরা পানি নাই")
    print(result)
    assert "মিরপুরে তিন দিন ধরে পানি নেই" in result
    print("05 PASS  Regional Bengali text")

    category = driver.find_element(By.XPATH, "//dt[.='Category']/following-sibling::dd").text
    assert category == "পানি সরবরাহ"
    print("06 PASS  Complaint category")

    location = driver.find_element(By.XPATH, "//dt[.='Location']/following-sibling::dd").text
    assert location == "মিরপুর"
    print("07 PASS  Location")

    severity = driver.find_element(By.XPATH, "//dt[.='Severity']/following-sibling::dd").text
    assert severity == "HIGH"
    print("08 PASS  Severity")

    assert "Water Supply Department" in result
    print("09 PASS  Department recommendation")

    score = driver.find_element(By.CSS_SELECTOR, "section strong").text
    assert score.endswith("%") and 85 <= int(score[:-1]) <= 100
    print("10 PASS  Routing score", score)

    assert "AI analysis" in result and "Duration" in result and "তিন দিন" in result
    print("11 PASS  Analysis panel")
    time.sleep(2)

    click_button("Submit complaint")
    receipt = wait_for("//div[@role='status'][.//h3[.='Complaint submitted']]")
    tracking = receipt.find_element(By.XPATH, "./p[1]").text
    assert tracking.startswith("VD-") and "Assigned to Water Supply Department" in receipt.text
    print("12 PASS  Complaint submitted", tracking)

    click_button("Report another problem")
    result = analyze("পানি নাই কারেন্টও নাই")
    assert "Human review" in result
    click_button("Submit complaint")
    wait_for("//p[.='Pending human review']")
    print("13 PASS  Human review")

    driver.refresh()
    click_button("My complaints")
    saved = wait_for("//p[.='" + tracking + "']/..")
    assert "Water Supply Department" in saved.text
    print("14 PASS  Saved complaint after refresh")

    click_button("Report a problem")
    wait_for("//textarea[@id='complaint-text']").send_keys("না")
    assert driver.find_elements(By.XPATH, "//button[.='Analyze complaint' and @disabled]")
    print("15 PASS  Short input blocked")
    print("All 15 checks passed in one browser session.")
    time.sleep(2)
finally:
    driver.quit()
