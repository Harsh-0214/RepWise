"""Password hashing and session tokens, using only Python's standard library.

Passwords: scrypt is a slow, memory-hard hash, so guessing passwords from a stolen database
is expensive. Each password gets its own random salt, so equal passwords hash differently.

Sessions: the browser gets a long random token in an httpOnly cookie. The database stores only
the token's SHA-256 hash. A fast hash is fine here because the token is random and 256 bits long,
so it can't be guessed the way a password can.
"""

import hashlib
import hmac
import secrets

# scrypt cost settings: N (CPU/memory cost), r (block size), p (parallelism).
# N=2**14, r=8 uses 16 MB of memory per hash, the commonly recommended minimum.
SCRYPT_N = 2**14
SCRYPT_R = 8
SCRYPT_P = 1
KEY_LENGTH = 64


def hash_password(password: str) -> str:
    """Return a string that stores the algorithm, cost settings, salt and hash together."""
    salt = secrets.token_bytes(16)
    digest = hashlib.scrypt(
        password.encode(), salt=salt, n=SCRYPT_N, r=SCRYPT_R, p=SCRYPT_P, dklen=KEY_LENGTH
    )
    return f"scrypt${SCRYPT_N}${SCRYPT_R}${SCRYPT_P}${salt.hex()}${digest.hex()}"


def verify_password(password: str, stored: str) -> bool:
    """Check a password against a stored hash. Uses the settings saved in the hash itself."""
    try:
        algorithm, n, r, p, salt_hex, digest_hex = stored.split("$")
    except ValueError:
        return False
    if algorithm != "scrypt":
        return False
    expected = bytes.fromhex(digest_hex)
    actual = hashlib.scrypt(
        password.encode(),
        salt=bytes.fromhex(salt_hex),
        n=int(n),
        r=int(r),
        p=int(p),
        dklen=len(expected),
    )
    # compare_digest takes the same time whether the first or last byte differs,
    # so response timing doesn't leak how close a guess was.
    return hmac.compare_digest(actual, expected)


# A real hash of a random password. Login checks against it when the email doesn't exist,
# so "no such user" takes as long as "wrong password" and timing can't reveal who has an account.
DUMMY_PASSWORD_HASH = hash_password(secrets.token_urlsafe(16))


def new_session_token() -> str:
    """A random 256-bit token, URL-safe so it fits in a cookie."""
    return secrets.token_urlsafe(32)


def hash_token(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()
