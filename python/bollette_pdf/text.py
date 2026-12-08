"""Plain text of a PDF (OCR for scanned pages when given the data folder) or of a DOCX.

Used by the app to recognise which form a file is a copy of. Errors carry constant messages,
never text read from the file.
"""

from __future__ import annotations

import io
import zipfile
from pathlib import Path
from typing import Any
from xml.etree import ElementTree

from .reader import PdfReadError, read_pdf

MAX_DOCX_BYTES = 10 * 1024 * 1024
MAX_DOCUMENT_XML_BYTES = 20 * 1024 * 1024  # zip bomb guard on word/document.xml
UNSUPPORTED = "Formato non supportato: servono file PDF o DOCX."
DOCX_ERROR = "Il file non è un DOCX leggibile."
_W = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"


class TextError(Exception):
    """The message is constant and generic."""


def _docx_text(path: Path) -> str:
    try:
        with path.open("rb") as file:
            data = file.read(MAX_DOCX_BYTES + 1)
        if len(data) > MAX_DOCX_BYTES:
            raise TextError(DOCX_ERROR)
        with zipfile.ZipFile(io.BytesIO(data)) as archive:
            if archive.getinfo("word/document.xml").file_size > MAX_DOCUMENT_XML_BYTES:
                raise TextError(DOCX_ERROR)
            with archive.open("word/document.xml") as member:
                xml = member.read(MAX_DOCUMENT_XML_BYTES + 1)  # declared size may lie
        if len(xml) > MAX_DOCUMENT_XML_BYTES:
            raise TextError(DOCX_ERROR)
        root = ElementTree.fromstring(xml)
    except TextError:
        raise
    except Exception:
        raise TextError(DOCX_ERROR) from None
    paragraphs = []
    for paragraph in root.iter(f"{_W}p"):
        parts = []
        for node in paragraph.iter():
            if node.tag == f"{_W}t":
                parts.append(node.text or "")
            elif node.tag == f"{_W}tab":
                parts.append("\t")
            elif node.tag in (f"{_W}br", f"{_W}cr"):
                parts.append("\n")
        paragraphs.append("".join(parts))
    return "\n".join(paragraphs)


def read_text(path: Path, ocr_data: str | None = None) -> dict[str, Any]:
    """`{"text", "source"}` of a .pdf or .docx file; raises TextError (constant message)."""
    suffix = path.suffix.lower()
    if suffix == ".docx":
        return {"text": _docx_text(path), "source": "docx"}
    if suffix != ".pdf":
        raise TextError(UNSUPPORTED)
    try:
        doc = read_pdf(path, ocr_data=ocr_data)
    except PdfReadError:
        raise TextError("Il file non è un PDF leggibile.") from None
    source = "pdf" if doc.text_source == "pdf" else "ocr"  # "mixed" counts as OCR
    return {"text": "\n".join(line.text for line in doc.lines), "source": source}
