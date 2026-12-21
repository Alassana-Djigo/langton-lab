import pytest
from django.contrib.staticfiles import finders
from django.urls import reverse

pytestmark = pytest.mark.django_db


def test_home_page_renders_the_simulator(client):
    response = client.get(reverse("home"))
    html = response.content.decode()

    assert response.status_code == 200
    assert "Langton Lab" in html
    assert 'id="board"' in html
    assert 'id="zoom-in"' in html
    assert 'id="follow"' in html
    assert 'id="narration"' in html
    assert 'id="highway"' in html
    assert 'id="life"' in html
    assert 'id="account"' in html
    assert "csrftoken" in response.cookies


@pytest.mark.parametrize(
    "path",
    [
        "css/app.css",
        "js/app.js",
        "js/ant.js",
        "js/engine.js",
        "js/highway.js",
        "js/life.js",
        "js/api.js",
        "js/account.js",
        "js/palettes.js",
        "js/renderer.js",
        "img/ant.svg",
        "fonts/YoungSerif-Regular.woff2",
        "fonts/AtkinsonHyperlegible-Regular.woff2",
        "fonts/AtkinsonHyperlegible-Bold.woff2",
    ],
)
def test_frontend_assets_are_found_by_staticfiles(path):
    assert finders.find(path) is not None
