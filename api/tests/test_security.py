from app.security import hash_password, hash_token, new_session_token, verify_password


def test_hash_password_round_trip() -> None:
    stored = hash_password("correct-horse")

    assert stored.startswith("scrypt$")
    assert "correct-horse" not in stored
    assert verify_password("correct-horse", stored)
    assert not verify_password("wrong-horse", stored)


def test_same_password_hashes_differently_each_time() -> None:
    # Different random salts, so two users with the same password don't share a hash.
    assert hash_password("same-password") != hash_password("same-password")


def test_verify_password_rejects_malformed_hash() -> None:
    assert not verify_password("anything", "not-a-real-hash")
    assert not verify_password("anything", "md5$1$2$3$aa$bb")


def test_session_tokens_are_random_and_hash_is_stable() -> None:
    first, second = new_session_token(), new_session_token()

    assert first != second
    assert len(first) >= 40
    assert hash_token(first) == hash_token(first)
    assert hash_token(first) != first
