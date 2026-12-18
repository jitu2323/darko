import os, sys, tempfile, unittest, subprocess
from unittest.mock import patch
sys.path.insert(0, os.path.dirname(__file__))
import darko_companion as c


class CompanionTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.mkdtemp()
        self.root = os.path.realpath(os.path.join(self.tmp, "proj"))
        os.makedirs(self.root)
        self.cfg = {"allowed_roots": [self.root], "enabled_ops": list(c.DEFAULT_ENABLED)}
        self.f = os.path.join(self.root, "a.txt")
        open(self.f, "w").write("hello")

    def test_reads_inside_root(self):
        self.assertEqual(c.execute({"op": "read_file", "params": {"path": self.f}}, self.cfg)["content"], "hello")

    def test_dotdot_escape_blocked(self):
        with self.assertRaises(PermissionError):
            c.execute({"op": "read_file", "params": {"path": os.path.join(self.root, "..", "x.txt")}}, self.cfg)

    def test_symlink_escape_blocked(self):
        outside = os.path.join(self.tmp, "outside.txt"); open(outside, "w").write("secret")
        link = os.path.join(self.root, "link.txt")
        try:
            os.symlink(outside, link)
        except (OSError, NotImplementedError):
            self.skipTest("symlinks not available")
        with self.assertRaises(PermissionError):
            c.execute({"op": "read_file", "params": {"path": link}}, self.cfg)

    def test_relative_path_rejected(self):
        with self.assertRaises(ValueError):
            c.execute({"op": "read_file", "params": {"path": "a.txt"}}, self.cfg)

    def test_secret_files_protected(self):
        env = os.path.join(self.root, ".env"); open(env, "w").write("KEY=1")
        with self.assertRaises(PermissionError):
            c.execute({"op": "read_file", "params": {"path": env}}, self.cfg)

    def test_write_disabled_by_default(self):
        with self.assertRaises(PermissionError):
            c.execute({"op": "write_file", "params": {"path": self.f, "content": "x"}}, self.cfg)
        self.assertEqual(open(self.f).read(), "hello")

    def test_write_makes_backup_when_enabled(self):
        self.cfg["enabled_ops"].append("write_file")
        r = c.execute({"op": "write_file", "params": {"path": self.f, "content": "new"}}, self.cfg)
        self.assertEqual(open(self.f).read(), "new")
        self.assertTrue(r["backup"].startswith(self.f + ".darko."))
        self.assertEqual(open(r["backup"]).read(), "hello")

    def test_write_cannot_touch_git_or_secrets(self):
        self.cfg["enabled_ops"].append("write_file")
        os.makedirs(os.path.join(self.root, ".git"))
        with self.assertRaises(PermissionError):
            c.execute({"op": "write_file", "params": {"path": os.path.join(self.root, ".git", "config"), "content": "x"}}, self.cfg)

    def test_unknown_op_and_extra_params_rejected(self):
        with self.assertRaises(PermissionError):
            c.execute({"op": "run_command", "params": {"cmd": "dir"}}, self.cfg)
        with self.assertRaises(ValueError):
            c.execute({"op": "read_file", "params": {"path": self.f, "extra": "1"}}, self.cfg)

    def test_no_roots_means_no_file_access(self):
        self.cfg["allowed_roots"] = []
        with self.assertRaises(PermissionError):
            c.execute({"op": "list_dir", "params": {"path": self.root}}, self.cfg)

    def test_plain_http_refused_except_localhost(self):
        with self.assertRaises(SystemExit):
            c.check_server("http://example.com")
        self.assertEqual(c.check_server("http://localhost:3000/"), "http://localhost:3000")
        self.assertEqual(c.check_server("https://darko.example.com"), "https://darko.example.com")


    def test_write_does_not_follow_preexisting_backup_symlink(self):
        self.cfg["enabled_ops"].append("write_file")
        outside = os.path.join(self.tmp, "outside.txt")
        open(outside, "w").write("do not overwrite")
        backup_link = self.f + ".darko.bak"
        try:
            os.symlink(outside, backup_link)
        except (OSError, NotImplementedError):
            self.skipTest("symlinks not available")
        c.execute({"op": "write_file", "params": {"path": self.f, "content": "new"}}, self.cfg)
        self.assertEqual(open(outside).read(), "do not overwrite")
        self.assertEqual(open(self.f).read(), "new")

    def test_write_rejects_large_existing_file_before_backup(self):
        self.cfg["enabled_ops"].append("write_file")
        with open(self.f, "wb") as fh:
            fh.write(b"x" * (c.MAX_BACKUP + 1))
        with self.assertRaises(ValueError):
            c.execute({"op": "write_file", "params": {"path": self.f, "content": "new"}}, self.cfg)
        self.assertEqual(os.path.getsize(self.f), c.MAX_BACKUP + 1)


    @patch("darko_companion.subprocess.run")
    def test_git_status_disables_external_helpers_and_ambient_config(self, run):
        run.return_value = subprocess.CompletedProcess(args=["git"], returncode=0, stdout="", stderr="")
        c.op_git_status(self.cfg, {"path": self.root})
        self.assertEqual(run.call_count, 2)
        for call in run.call_args_list:
            command = call.args[0]
            self.assertIn("core.fsmonitor=false", command)
            self.assertIn("core.untrackedCache=false", command)
            self.assertIn("log.showSignature=false", command)
            self.assertFalse(call.kwargs["shell"])
            env = call.kwargs["env"]
            self.assertEqual(env["GIT_CONFIG_NOSYSTEM"], "1")
            self.assertEqual(env["GIT_CONFIG_GLOBAL"], os.devnull)
            self.assertEqual(env["GIT_OPTIONAL_LOCKS"], "0")
            self.assertEqual(env["GIT_TERMINAL_PROMPT"], "0")

if __name__ == "__main__":
    unittest.main()