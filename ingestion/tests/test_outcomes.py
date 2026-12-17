"""Unit tests for the CO-PO/PSO table parser."""

from app.parser.outcomes import parse_outcomes


def test_typical_rows():
    lines = [
        "CO1 Explain the meaning of derivative.",
        "---",
        "---",
        "CO2 Apply differentiation techniques.",
        "PO1(3)",
        "PSO1(2)",
        "PSO2(2)",
    ]
    outcomes = parse_outcomes(lines)
    assert [o.code for o in outcomes] == ["CO1", "CO2"]
    assert outcomes[0].description == "Explain the meaning of derivative."
    assert outcomes[0].mappings == []
    assert [(m.outcome_code, m.weight) for m in outcomes[1].mappings] == [
        ("PO1", 3),
        ("PSO1", 2),
        ("PSO2", 2),
    ]
    assert "Apply differentiation techniques." in outcomes[1].description


def test_mapping_token_with_ampersand():
    outcomes = parse_outcomes(["CO4 Communicate appropriately.", "PO9(3)&", "PO11(1)"])
    assert [(m.outcome_code, m.weight) for m in outcomes[0].mappings] == [("PO9", 3), ("PO11", 1)]


def test_description_spread_over_lines():
    lines = ["CO3 Analyze the behavior of single", "and multivariable functions.", "PO2(3)"]
    outcomes = parse_outcomes(lines)
    assert outcomes[0].description == "Analyze the behavior of single and multivariable functions."
    assert outcomes[0].mappings[0].outcome_code == "PO2"


def test_duplicate_mappings_are_deduplicated():
    outcomes = parse_outcomes(["CO1 Do things.", "PO1(3)", "PO1(3)"])
    assert len(outcomes[0].mappings) == 1


def test_empty_input():
    assert parse_outcomes([]) == []
    assert parse_outcomes(["random text without rows"]) == []
