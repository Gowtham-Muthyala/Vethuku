"""Part 8: encrypt the site's data so only the right email and code can open it.

GitHub Pages has no server to check a password, so the data itself is locked. The key is
made from the email and code together (PBKDF2-SHA256), and the data is sealed with AES-256-GCM.
The browser repeats the same steps in site/js/lock.js. Nothing secret is written to the site.

File layout: b"JF1" | salt (16) | iterations (4, big-endian) | nonce (12) | encrypted gzip of the JSON
"""
from __future__ import annotations

import gzip
import hashlib
import json
import os
import unicodedata
import zlib

MAGIC, ITERATIONS, HEADER = b"JF1", 1_000_000, 23


class LockError(RuntimeError):
    """The data can't be locked or opened. Messages never include the email or code."""


def credentials(environment=os.environ):
    """Read and check both secrets. Weak codes are refused because the locked file is public."""
    email, code = environment.get("SITE_EMAIL", "").strip(), environment.get("SITE_CODE", "").strip()
    if not email or not code:
        raise LockError("Add both SITE_EMAIL and SITE_CODE under Settings > Secrets and variables > Actions.")
    if "@" not in email:
        raise LockError("SITE_EMAIL is not an email address.")
    if len(code) < 16 or len(set(code)) < 8:
        raise LockError("SITE_CODE is too easy to guess. Use at least 16 characters with 8 or more different ones.")
    return email, code


def _secret(email, code):
    return unicodedata.normalize("NFKC", f"{email.strip().lower()}\n{code.strip()}").encode()


def _cipher(email, code, salt, iterations):
    from cryptography.hazmat.primitives.ciphers.aead import AESGCM
    return AESGCM(hashlib.pbkdf2_hmac("sha256", _secret(email, code), salt, iterations, 32))


def seal(value, email, code, site_name):
    """Lock any JSON value. The salt stays the same for one site, so a remembered sign-in keeps working."""
    salt, nonce = hashlib.sha256(f"job-finder|{site_name}".encode()).digest()[:16], os.urandom(12)
    header = MAGIC + salt + ITERATIONS.to_bytes(4, "big")
    plain = gzip.compress(json.dumps(value, ensure_ascii=False, separators=(",", ":")).encode(), mtime=0)
    return header + nonce + _cipher(email, code, salt, ITERATIONS).encrypt(nonce, plain, header)


def unseal(data, email, code):
    from cryptography.exceptions import InvalidTag
    if data[:3] != MAGIC or len(data) < HEADER + 28:
        raise LockError("not a locked data file")
    header, nonce, body = data[:HEADER], data[HEADER:HEADER + 12], data[HEADER + 12:]
    iterations = int.from_bytes(header[19:23], "big")
    if not 100_000 <= iterations <= 5_000_000:
        raise LockError("not a locked data file")
    try:
        return json.loads(gzip.decompress(_cipher(email, code, header[3:19], iterations).decrypt(nonce, body, header)))
    except (InvalidTag, OSError, EOFError, ValueError, zlib.error):
        raise LockError("the email or code doesn't match") from None
