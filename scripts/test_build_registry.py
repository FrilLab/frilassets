"""Regression tests for catalog release and integrity checks."""
import hashlib
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

from build_registry import build, portable, unique_paths


class CatalogTests(unittest.TestCase):
    def setUp(self):
        temporary = TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        self.root = Path(temporary.name)
        self.package = self.root / "icons" / "elements"
        self.package.mkdir(parents=True)
        (self.package / "fire.svg").write_bytes(b'<svg xmlns="http://www.w3.org/2000/svg"/>')
        self.manifest = {
            "id": "icon/elements",
            "name": "Elements",
            "category": "elements",
            "status": "draft",
            "version": "1.0.0",
            "files": {"deliverables": ["fire.svg"]},
            "members": [{"id": "icon/fire", "name": "Fire", "file": "fire.svg",
                         "tags": ["flame", "fire", "flame"]}],
            "provenance": [{"type": "original-vector"}],
            "validation": {"visualReview": True, "technicalReview": True, "rightsReview": False},
        }

    def generate(self):
        (self.package / "manifest.json").write_text(json.dumps(self.manifest), encoding="utf-8")
        return build(self.root)

    def test_draft_pack_searchable_internally_only(self):
        (self.root / "collections").mkdir()
        (self.root / "collections" / "elements.json").write_text(
            '{"id":"elements","name":"Elements","members":["icon/fire"]}', encoding="utf-8"
        )
        outputs = self.generate()
        self.assertEqual(outputs, self.generate())
        internal = json.loads(outputs["registry/assets-icons.json"])["assets"]
        self.assertEqual(internal[1]["tags"], ["fire", "flame"])
        self.assertEqual(internal[1]["collections"], ["elements"])
        self.assertEqual(json.loads(outputs["registry.json"])["items"], [])
        self.assertEqual(json.loads(outputs["registry/public/assets.json"])["collections"], [])

    def test_release_requires_review_and_explicit_license_scope(self):
        self.manifest.update(status="released", assetLicense="CC0-1.0")
        with self.assertRaisesRegex(ValueError, "rights review"):
            self.generate()
        self.manifest["validation"]["rightsReview"] = True
        with self.assertRaisesRegex(ValueError, "license scope"):
            self.generate()
        self.manifest["assetLicenseFiles"] = ["fire.svg"]
        items = json.loads(self.generate()["registry.json"])["items"]
        file = items[1]["files"][0]
        original = (self.package / "fire.svg").read_bytes()
        self.assertEqual(file, {
            "sha256": hashlib.sha256(original).hexdigest(),
            "size": len(original),
            "source": "icons/elements/fire.svg",
            "target": "public/frilassets/icon/fire/fire.svg",
        })

    def test_declared_fingerprint_rejects_changed_bytes_or_size(self):
        original = (self.package / "fire.svg").read_bytes()
        expected = {"sha256": hashlib.sha256(original).hexdigest(), "size": len(original)}
        self.manifest["integrity"] = {"fire.svg": expected}
        self.generate()
        expected["size"] -= 1
        with self.assertRaisesRegex(ValueError, "Size mismatch"):
            self.generate()
        (self.package / "fire.svg").write_bytes(original[::-1])
        with self.assertRaisesRegex(ValueError, "SHA-256 mismatch"):
            self.generate()

    def test_rejects_missing_files_symlinks_collisions_and_bad_paths(self):
        for value in ("../fire.svg", "imagery//fire.svg", "C:/fire.svg", "a%20b.svg",
                      "NUL.svg", ".git/file", "a./fire.svg", "a\\b.svg"):
            with self.subTest(value=value), self.assertRaisesRegex(ValueError, "Nonportable"):
                portable(value)
        for paths in (["img", "img/fire.svg"], ["img/fire.svg", "IMG/water.svg"]):
            with self.assertRaisesRegex(ValueError, "Path collision"):
                unique_paths(paths)
        self.manifest["aliases"] = ["icon/fire"]
        with self.assertRaisesRegex(ValueError, "Duplicate ID or alias"):
            self.generate()
        (self.package / "fire.svg").unlink()
        with self.assertRaisesRegex(ValueError, "Missing"):
            self.generate()
        (self.package / "fire.svg").symlink_to(self.root / "elsewhere")
        with self.assertRaisesRegex(ValueError, "Symlink"):
            self.generate()


if __name__ == "__main__":
    unittest.main()
