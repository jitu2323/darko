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

    def test_cloud_and_developer_credential_stores_protected(self):
        protected = [
            os.path.join(self.root, ".aws", "credentials"),
            os.path.join(self.root, ".kube", "config"),
            os.path.join(self.root, ".docker", "config.json"),
            os.path.join(self.root, ".config", "gcloud", "application_default_credentials.json"),
            os.path.join(self.root, ".config", "gh", "hosts.yml"),
            os.path.join(self.root, "terraform.tfstate"),
        ]
        for path in protected:
            with self.subTest(path=path):
                os.makedirs(os.path.dirname(path), exist_ok=True)
                with open(path, "w", encoding="utf-8") as fh:
                    fh.write("sensitive")
                with self.assertRaises(PermissionError):
                    c.execute({"op": "read_file", "params": {"path": path}}, self.cfg)

    def test_ordinary_config_json_is_not_misclassified_as_secret(self):
        config = os.path.join(self.root, "config.json")
        with open(config, "w", encoding="utf-8") as fh:
            fh.write('{"theme":"light"}')
        result = c.execute({"op": "read_file", "params": {"path": config}}, self.cfg)
        self.assertEqual(result["content"], '{"theme":"light"}')

    def test_cloud_credential_directories_cannot_be_listed(self):
        aws = os.path.join(self.root, ".aws")
        os.makedirs(aws)
        with self.assertRaises(PermissionError):
            c.execute({"op": "list_dir", "params": {"path": aws}}, self.cfg)

    def test_directory_listing_hides_secret_entries(self):
        os.makedirs(os.path.join(self.root, ".aws"))
        with open(os.path.join(self.root, ".env"), "w", encoding="utf-8") as fh:
            fh.write("secret")
        with open(os.path.join(self.root, "visible.txt"), "w", encoding="utf-8") as fh:
            fh.write("visible")
        result = c.execute({"op": "list_dir", "params": {"path": self.root}}, self.cfg)
        names = [entry["name"] for entry in result["entries"]]
        self.assertIn("visible.txt", names)
        self.assertNotIn(".aws", names)
        self.assertNotIn(".env", names)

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

    @patch("darko_companion.tempfile.mkstemp", side_effect=OSError("disk unavailable"))
    def test_write_cleans_backup_when_temp_creation_fails(self, mkstemp):
        self.cfg["enabled_ops"].append("write_file")
        with self.assertRaisesRegex(OSError, "disk unavailable"):
            c.execute({"op": "write_file", "params": {"path": self.f, "content": "new"}}, self.cfg)
        self.assertEqual(open(self.f, encoding="utf-8").read(), "hello")
        leftovers = [name for name in os.listdir(self.root) if ".darko." in name or name.startswith(".darko-")]
        self.assertEqual(leftovers, [])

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

    def test_config_save_is_atomic_and_round_trips(self):
        config_dir = os.path.join(self.tmp, "config")
        config_file = os.path.join(config_dir, "config.json")
        old_home, old_file = c.HOME, c.CONFIG_FILE
        try:
            c.HOME, c.CONFIG_FILE = c.Path(config_dir), c.Path(config_file)
            cfg = {
                "server": "https://darko.example.com",
                "token": "t" * 43,
                "allowed_roots": [self.root],
                "enabled_ops": list(c.DEFAULT_ENABLED),
            }
            c.save_config(cfg)
            self.assertEqual(c.load_config(), cfg)
            self.assertEqual(os.listdir(config_dir), ["config.json"])
        finally:
            c.HOME, c.CONFIG_FILE = old_home, old_file

    def test_corrupt_config_fails_with_recovery_message(self):
        config_dir = os.path.join(self.tmp, "broken-config")
        os.makedirs(config_dir)
        config_file = os.path.join(config_dir, "config.json")
        with open(config_file, "w", encoding="utf-8") as fh:
            fh.write("{not valid json")
        old_home, old_file = c.HOME, c.CONFIG_FILE
        try:
            c.HOME, c.CONFIG_FILE = c.Path(config_dir), c.Path(config_file)
            with self.assertRaisesRegex(SystemExit, "config is unreadable"):
                c.load_config()
        finally:
            c.HOME, c.CONFIG_FILE = old_home, old_file


if __name__ == "__main__":
    unittest.main()