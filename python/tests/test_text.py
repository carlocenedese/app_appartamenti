"""Tests for the `text` command. Every file and text here is invented."""

from __future__ import annotations

import io
import json
import sys
import tempfile
import unittest
import zipfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
sys.path.insert(0, str(Path(__file__).resolve().parent))

import pdfmaker  # noqa: E402
from bollette_pdf.__main__ import main  # noqa: E402

W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main"


def make_docx(path: Path, paragraphs: list[str], xml: str | None = None) -> None:
    body = "".join(f"<w:p><w:r><w:t>{t}</w:t></w:r></w:p>" for t in paragraphs)
    xml = xml or f'<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="{W}"><w:body>{body}</w:body></w:document>'
    with zipfile.ZipFile(path, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr("word/document.xml", xml)


class TextCommand(unittest.TestCase):
    def setUp(self) -> None:
        self._tmp = tempfile.TemporaryDirectory()
        self.dir = Path(self._tmp.name)
        self.addCleanup(self._tmp.cleanup)

    def run_text(self, path: Path) -> tuple[int, str, str]:
        out, err = io.StringIO(), io.StringIO()
        code = main(["text", "--file", str(path)], out, err)
        return code, out.getvalue(), err.getvalue()

    def test_pdf(self) -> None:
        pdf = self.dir / "a.pdf"
        pdfmaker.make_pdf(pdf, [[(50, 100, "Persona uno firma"), (50, 130, "Seconda riga")]])
        code, out, _ = self.run_text(pdf)
        self.assertEqual(code, 0)
        data = json.loads(out)
        self.assertEqual(data["source"], "pdf")
        self.assertEqual(data["text"], "Persona uno firma\nSeconda riga")

    def test_docx(self) -> None:
        docx = self.dir / "a.docx"
        make_docx(docx, ["Persona uno", "Riga è due"])
        code, out, _ = self.run_text(docx)
        self.assertEqual(code, 0)
        self.assertEqual(json.loads(out), {"text": "Persona uno\nRiga è due", "source": "docx"})

    def test_doc_unsupported(self) -> None:
        doc = self.dir / "a.doc"
        doc.write_bytes(b"Segreto")
        code, out, err = self.run_text(doc)
        self.assertEqual((code, out), (2, ""))
        self.assertNotIn("Segreto", err)

    def test_broken_files_leak_no_text(self) -> None:
        for name in ("b.pdf", "b.docx"):
            path = self.dir / name
            path.write_bytes(b"Segreto non valido")
            code, out, err = self.run_text(path)
            self.assertEqual((code, out), (2, ""))
            self.assertNotIn("Segreto", err)
        bad = self.dir / "c.docx"
        make_docx(bad, [], xml="<w:document>Segreto")
        code, out, err = self.run_text(bad)
        self.assertEqual((code, out), (2, ""))
        self.assertNotIn("Segreto", err)

    def test_missing_file(self) -> None:
        self.assertEqual(self.run_text(self.dir / "nope.pdf")[0], 2)

    def test_docx_xml_too_big(self) -> None:
        big = self.dir / "big.docx"
        with zipfile.ZipFile(big, "w", zipfile.ZIP_DEFLATED) as z:
            z.writestr("word/document.xml", b"0" * (21 * 1024 * 1024))
        self.assertEqual(self.run_text(big)[0], 2)

    def test_docx_file_too_big(self) -> None:
        big = self.dir / "huge.docx"
        make_docx(big, ["Persona uno"])  # valid, so only the file size can reject it
        with zipfile.ZipFile(big, "a", zipfile.ZIP_STORED) as z:
            z.writestr("padding.bin", b"0" * (11 * 1024 * 1024))
        code, out, err = self.run_text(big)
        self.assertEqual((code, out), (2, ""))
        self.assertEqual(err, "Il file non è un DOCX leggibile.\n")


if __name__ == "__main__":
    unittest.main()
