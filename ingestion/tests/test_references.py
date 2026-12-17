"""Unit tests for reference / e-resource list parsing."""

from app.parser.references import parse_eresources, parse_references


def test_numbered_references_merge_wrapped_lines():
    lines = [
        "1. Anton, H., Bivens, I. C., & Davis, S. (2021). Calculus: Early transcendentals. John",
        "Wiley & Sons.",
        "2. Stewart, J. (2019). Calculus.",
    ]
    resources = parse_references(lines)
    assert len(resources) == 2
    assert resources[0].kind == "BOOK"
    assert resources[0].title.endswith("Wiley & Sons.")
    assert resources[1].title == "Stewart, J. (2019). Calculus."


def test_marker_alone_on_line():
    resources = parse_references(["1.", "Author, A. (2020). Book title. Publisher."])
    assert len(resources) == 1
    assert resources[0].title == "Author, A. (2020). Book title. Publisher."


def test_bullet_list_and_urls():
    lines = [
        "• https://nptel.ac.in/courses/106102064",
        "• https://leetcode.com/",
        "1. Cambridge English – https://www.cambridgeenglish.org/learning-",
        "english/grammar-and-vocabulary/",
    ]
    resources = parse_eresources(lines)
    assert len(resources) == 3
    assert all(r.kind == "LINK" for r in resources)
    assert resources[0].url == "https://nptel.ac.in/courses/106102064"
    # Wrapped URL is merged before matching.
    assert "learning- english" in resources[2].title


def test_non_url_e_resource():
    resources = parse_eresources(["1. SCILAB textbook companion"])
    assert resources[0].kind == "OTHER"
    assert resources[0].url is None
