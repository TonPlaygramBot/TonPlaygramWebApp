import unittest
from verify_android_startup import GateError, verify, resumed

PKG = "com.tonplaygram.app.privateqa.fullcompile"
ACT = "com.tonplaygram.app.MainActivity"
SHA = "a" * 64
DUMP = f"topResumedActivity=ActivityRecord{{f u0 {PKG}/{ACT} t33}}"


class Device:
    def __init__(self, pids=("", "321", "321"), dumps=(DUMP, DUMP), old="", new="",
                 digest=SHA, start="Status: ok\nTotalTime: 416\n"):
        self.pids = iter(pids)
        self.dumps = iter(dumps)
        self.logs = iter((old, new))
        self.digest = digest
        self.start = start
        self.called = []

    def __call__(self, *cmd, **_):
        self.called.append(cmd)
        if cmd == ("get-state",):
            return "device"
        if cmd[:3] == ("shell", "pm", "path"):
            return "package:/data/app/~~b5=/" + PKG + "-7==/base.apk"
        if cmd[:2] == ("shell", "sha256sum"):
            return f"{self.digest}  base.apk\n"
        if cmd[:2] == ("shell", "pidof"):
            return next(self.pids)
        if cmd[:2] == ("shell", "am"):
            return self.start
        if cmd[:2] == ("shell", "dumpsys"):
            return next(self.dumps)
        if cmd[:3] == ("logcat", "-d", "-b"):
            return next(self.logs)
        raise AssertionError(cmd)


def fatal(pkg=PKG, ts="01.100"):
    return (f"12-05 06:32:{ts} 123 123 E AndroidRuntime: FATAL EXCEPTION: main\n"
            f"12-05 06:32:{ts} 123 123 E AndroidRuntime: Process: {pkg}, PID: 123\n"
            f"12-05 06:32:{ts} 123 123 E AndroidRuntime: java.lang.IllegalStateException: private text\n")


class StartupTest(unittest.TestCase):
    def check(self, device):
        return verify(device, PKG, ACT, SHA, sleep=lambda _: None)

    def test_live_and_visible_but_not_gameplay(self):
        d = Device()
        self.assertEqual(self.check(d)["webview_and_gameplay"], "not tested")
        self.assertIn(("shell", "am", "start", "-W", "-a", "android.intent.action.MAIN", "-c",
                       "android.intent.category.LAUNCHER", "-n", f"{PKG}/{ACT}"), d.called)

    def test_refuses_production_and_wrong_bytes(self):
        d = Device()
        with self.assertRaisesRegex(GateError, "isolated private QA"):
            verify(d, "com.tonplaygram.app", ACT, SHA)
        self.assertEqual(d.called, [])
        d = Device(digest="b" * 64)
        with self.assertRaisesRegex(GateError, "does not match"):
            self.check(d)
        self.assertFalse(any(x[:2] == ("shell", "am") for x in d.called))

    def test_requires_a_cold_start(self):
        with self.assertRaisesRegex(GateError, "already running"):
            self.check(Device(pids=("123",)))

    def test_new_exact_process_crash_is_reported_without_raw_message(self):
        with self.assertRaisesRegex(GateError, r"^New fatal exception: java.lang.IllegalStateException$"):
            self.check(Device(old=fatal(), new=fatal() + fatal(ts="12.000")))

    def test_old_and_other_app_failures_do_not_count(self):
        self.check(Device(old=fatal(), new=fatal() + fatal(pkg=PKG + ".other", ts="12.000")))

    def test_restarts_and_background_only_fail(self):
        for d in (Device(pids=("", "321", "322")), Device(dumps=(DUMP, "no resumed app"))):
            with self.assertRaisesRegex(GateError, "same QA process"):
                self.check(d)
        self.assertFalse(resumed(DUMP.replace(PKG + "/", PKG + ".other/"), PKG))

    def test_warning_is_not_a_cold_launch(self):
        with self.assertRaisesRegex(GateError, "did not confirm"):
            self.check(Device(start="Warning: Activity not started\nStatus: ok\n"))


if __name__ == "__main__":
    unittest.main()
