from datetime import date

import pytest

from bachatcopilot.common import ROOT, load_corpus, read_json


@pytest.fixture
def corpus():
    return load_corpus()


@pytest.fixture
def day():
    return date(2026, 12, 25)


@pytest.fixture
def bike():
    return read_json(ROOT / "fixtures/activa-service.json")


@pytest.fixture
def ac():
    return read_json(ROOT / "fixtures/ac-refill.json")


@pytest.fixture
def pg():
    return read_json(ROOT / "fixtures/pg-agreement.json")
