from app.errors import validation_message


def test_validation_message_names_each_field() -> None:
    errors = [
        {"loc": ["body", "email"], "msg": "enter a valid email address"},
        {"loc": ["body", "password"], "msg": "too short"},
    ]

    assert validation_message(errors) == "email: enter a valid email address; password: too short"


def test_validation_message_without_field() -> None:
    assert validation_message([{"loc": ["body"], "msg": "bad JSON"}]) == "bad JSON"
    assert validation_message([]) == "Invalid request"
