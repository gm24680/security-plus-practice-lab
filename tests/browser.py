from playwright.sync_api import sync_playwright, expect
from test_api import Lab, json, storage, unittest


class Browser(Lab):
    def test_offline(self):
        with sync_playwright() as pw:
            browser = pw.chromium.launch()
            context = browser.new_context()
            url = f'http://127.0.0.1:{self.port}/'
            page = context.new_page()
            page.goto(url)
            expect(page.locator('#saveStatus')).to_have_text('Synced')
            context.set_offline(True)
            page.locator('[data-act="start:mixed"]').click()
            expect(page.locator('#saveStatus')).to_have_text('Unsaved')
            page.keyboard.press('1')
            page.locator('[data-act="grade"]').click()
            expect(page.locator('#warning')).to_contain_text('Saved locally')
            context.set_offline(False)
            page.evaluate("window.dispatchEvent(new Event('online'))")
            expect(page.locator('#saveStatus')).to_have_text('Synced')
            self.assertEqual(len(json.loads(self.request()[1])['practice']['history']), 1)
            context.set_offline(True)
            page.locator('[data-act^="mark:"]').click()
            expect(page.locator('#warning')).to_contain_text('Saved locally')
            page.close()
            context.set_offline(False)
            page = context.new_page()
            page.goto(url)
            expect(page.locator('#saveStatus')).to_have_text('Synced')
            p = json.loads(self.request()[1])['practice']
            self.assertEqual(len(p['history']), 1)
            self.assertEqual(len(p['bookmarks']), 1)
            browser.close()

    def test_two_devices(self):
        with sync_playwright() as pw:
            browser = pw.chromium.launch()
            a, b = [browser.new_context().new_page() for _ in range(2)]
            errors = []
            url = f'http://127.0.0.1:{self.port}/'
            for page in (a, b):
                page.on('pageerror', lambda e: errors.append(str(e)))
                page.set_default_timeout(5000)
                page.goto(url)
                expect(page.locator('#saveStatus')).to_have_text('Synced')
            def saved(page):
                expect(page.locator('#saveStatus')).to_have_text('Synced')
            def click(page, action):
                page.locator(f'[data-act="{action}"]').first.click()
                saved(page)
            click(a, 'start:mixed')
            b.locator('[data-act="theme"]').click()
            expect(b.locator('#saveStatus')).to_have_text('Conflict')
            b.locator('#warning button').last.click()
            expect(b.locator('#question')).to_have_text(a.locator('#question').inner_text())
            b.keyboard.press('1')
            saved(b)
            click(b, 'grade')
            b.locator('[data-act^="mark:"]').click()
            saved(b)
            expect(a.locator('#feedback')).to_be_visible(timeout=12000)
            expect(a.locator('[data-act^="mark:"]')).to_contain_text('Bookmarked')
            click(a, 'go:flashcards')
            click(a, 'flash-flip')
            click(a, 'flash-mark:known')
            with a.expect_download() as event:
                a.locator('#export').click()
            path = event.value.path()
            data = json.loads(path.read_bytes())
            p = data['practice']
            self.assertEqual(len(p['history']), 1)
            self.assertEqual(len(p['flash']['known']), 1)
            self.assertEqual(len(p['bookmarks']), 1)
            click(a, 'go:progress')
            a.once('dialog', lambda d: d.accept())
            with a.expect_response(lambda r: r.url.endswith('/api/state') and r.request.method == 'POST') as response:
                a.locator('#restore').set_input_files(path)
            self.assertTrue(response.value.ok)
            self.assertEqual(json.loads(self.request()[1]), data)
            b.reload()
            expect(b.locator('.flashStats strong').first).to_have_text('1')
            click(b, 'go:exams')
            expect(b.locator('[data-exam-file]').first).to_be_attached()
            from fixture import pdf
            b.locator('[data-exam-file]').first.set_input_files(
                {'name':'test.pdf', 'mimeType':'application/pdf', 'buffer':pdf()})
            expect(b.locator('.exam-file')).to_contain_text('Saved on your private server')
            a.reload()
            expect(a.locator('.exam-file')).to_contain_text('Saved on your private server')
            self.assertEqual(self.request('/api/book')[1], pdf())
            import time
            now = int(time.time()*1000)
            _, raw, revision = self.request()
            state = json.loads(raw)
            attempt = dict(id=str(now), started=now, deadline=now+5400000, number=6,
                           responses={"1":"example","6":"A"}, flags={"6":True}, grades={}, finished=None)
            state["exams"]["A"]["active"] = attempt
            headers = {"X-Lab":"1","Content-Type":"application/json","If-Match":revision}
            status, _, revision = self.request(body=json.dumps(state), **headers)
            self.assertEqual(status, 200)
            a.reload()
            expect(a.locator('[data-exam-action="prepare:A"]')).to_have_text("Resume")
            attempt.update(finished=now, timedOut=False, grades={"1":0.5},
                           correct={str(i):i==6 for i in range(6,91)})
            state["exams"]["A"] = dict(active=None, history=[attempt])
            headers["If-Match"] = revision
            self.assertEqual(self.request(body=json.dumps(state), **headers)[0], 200)
            self.assertEqual(self.request(body=json.dumps(state), **headers)[0], 409)
            b.reload()
            b.locator('[data-exam-action^="results:A:"]').first.click()
            expect(b.locator('[data-exam-action="review:1"]').first).to_be_enabled()
            self.assertEqual(errors, [])
            browser.close()


if __name__ == '__main__':
    unittest.main()
