import re

import pytest
from rows import NOW, process

from mipyme_etl import alerts
from mipyme_etl.alert_email import TEXT, write_email
from mipyme_etl.alerts import Profile, build_alerts, new_processes
from mipyme_etl.daily import build_daily
from mipyme_etl.ses import deliver, send

SITE = "https://mipymes.example"
# The signature was computed with openssl; the web app's tests expect the same one.
SECRET = "0123456789abcdef0123456789abcdef"
USER_1_SIGNATURE = "MvOOYiJy5_zVOVWGgwCShwYIHz9yngrkxnVy6u-9Bwc"
PROFILE = Profile(
    account="a1",
    email="ana@empresa.example",
    category="471317",
    region="Valle del Cauca",
    amount="s",
    low_only=False,
    lang="es",
)


def profile(**overrides) -> Profile:
    return Profile(**{**vars(PROFILE), **overrides})


def alerts_for(rows: list[dict], who: Profile = PROFILE, previous: set[str] | None = None, levels: dict | None = None):
    new = new_processes(build_daily(rows, NOW).open_processes, {"an older process"} if previous is None else previous)
    return build_alerts(new, [who], levels or {})


def announced(*args, **kwargs) -> list[str]:
    return [p.id for alert in alerts_for(*args, **kwargs) for p in alert.processes]


def test_announces_only_the_processes_the_previous_load_did_not_have():
    rows = [process(), process(id_del_proceso="CO1.REQ.2")]
    assert announced(rows, previous={"CO1.REQ.1"}) == ["CO1.REQ.2"]


def test_the_first_load_announces_nothing_since_everything_in_it_is_new():
    assert announced([process()], previous=set()) == []


def test_a_profile_without_matches_gets_no_alert():
    assert alerts_for([process(codigo_principal_de_categoria="V1.72103300")]) == []


@pytest.mark.parametrize(
    ("region", "order", "found"),
    [
        ("Valle del Cauca", "Territorial", True),
        ("Antioquia", "Territorial", False),
        ("Antioquia", "Nacional", True),
        ("", "Territorial", True),
    ],
)
def test_matches_the_region_and_national_entities_match_any(region, order, found):
    assert bool(announced([process(ordenentidad=order)], profile(region=region))) is found


@pytest.mark.parametrize(
    ("amount", "price", "found"),
    [
        ("s", "99999999", True),
        ("s", "100000000", False),
        ("m", "100000000", True),
        ("m", "500000000", False),
        ("l", "500000000", True),
        ("s", "0", False),
        ("", "0", True),
    ],
)
def test_matches_the_amount_ranges_of_the_search(amount, price, found):
    row = process(precio_base=price, modalidad_de_contratacion="Licitación pública")
    assert bool(announced([row], profile(amount=amount))) is found


@pytest.mark.parametrize(("level", "found"), [("low", True), ("some", False), (None, False)])
def test_low_only_keeps_entities_with_low_competition(level, found):
    levels = {"700000001": level} if level else {}
    assert bool(announced([process()], profile(low_only=True), levels=levels)) is found


def test_lists_the_newest_first():
    rows = [
        process(id_del_proceso="older", fecha_de_publicacion_del="2026-12-13T09:00:00.000"),
        process(id_del_proceso="undated", fecha_de_publicacion_del=None),
        process(id_del_proceso="newer", fecha_de_publicacion_del="2026-12-16T09:00:00.000"),
    ]
    assert announced(rows) == ["newer", "older", "undated"]


NAMES = {"471317": {"es": "Suministros para aseos", "en": "Restroom supplies"}}


def email_for(rows: list[dict], who: Profile = PROFILE, levels: dict | None = None):
    [alert] = alerts_for(rows, who, levels=levels)
    return write_email(alert, levels or {}, NAMES, SITE, SECRET, NOW)


def many(count: int) -> list[dict]:
    return [
        process(id_del_proceso=f"CO1.REQ.{i}", nombre_del_procedimiento=f"Compra {i}.") for i in range(1, count + 1)
    ]


def test_the_subject_says_how_many_of_what_and_where():
    assert email_for(many(3)).subject == "3 contratos nuevos de suministros para aseos en Valle del Cauca"
    assert email_for(many(1)).subject == "1 contrato nuevo de suministros para aseos en Valle del Cauca"
    assert (
        email_for(many(2), profile(region="")).subject == "2 contratos nuevos de suministros para aseos en todo el país"
    )


def test_the_subject_in_english():
    english = profile(lang="en")
    assert email_for(many(3), english).subject == "3 new contracts for restroom supplies in Valle del Cauca"
    assert (
        email_for(many(1), profile(lang="en", region="")).subject
        == "1 new contract for restroom supplies in all of Colombia"
    )


@pytest.mark.parametrize(
    ("lang", "facts"),
    [
        (
            "es",
            [
                "Suministro de elementos de aseo",
                "ALCALDIA MUNICIPIO DE EJEMPLO",
                "Buga, Valle del Cauca",
                "Mínima cuantía",
                "$45 M",
                "Cierra en 4 días",
                "Poca competencia",
                "https://mipymes.example/proceso/CO1-REQ-1",
                "https://mipymes.example/buscar?c=471317&r=Valle+del+Cauca&a=s",
                "https://mipymes.example/perfil",
                "Fuente: Colombia Compra Eficiente – SECOP II, datos.gov.co",
                "Los requisitos para ofertar están en los pliegos de cada proceso",
            ],
        ),
        (
            "en",
            [
                "Suministro de elementos de aseo",
                "Buga, Valle del Cauca",
                "Minimum amount",
                "COP 45M",
                "Closes in 4 days",
                "Low competition",
                "https://mipymes.example/en/proceso/CO1-REQ-1",
                "https://mipymes.example/en/buscar?c=471317&r=Valle+del+Cauca&a=s",
                "https://mipymes.example/en/perfil",
                "Source: Colombia Compra Eficiente – SECOP II, datos.gov.co",
                "The requirements to bid are in each process's documents",
            ],
        ),
    ],
)
def test_both_versions_of_the_email_carry_every_fact(lang, facts):
    email = email_for([process()], profile(lang=lang), levels={"700000001": "low"})
    unescaped = email.html.replace("&amp;", "&").replace("&#x27;", "'")
    for fact in facts:
        assert fact in email.text
        assert fact in unescaped
    assert f'<html lang="{lang}">' in email.html


def test_shows_at_most_ten_processes_and_says_how_many_there_are():
    email = email_for(many(14))
    assert email.subject.startswith("14 contratos nuevos")
    assert len(re.findall(r"Compra \d+\.", email.text)) == 10
    assert len(re.findall(r"Compra \d+\.", email.html)) == 10
    assert "Aquí están los 10 más recientes" in email.text
    assert "más recientes" not in email_for(many(10)).text


def test_a_national_entity_is_named_as_one_instead_of_a_town():
    email = email_for([process(ordenentidad="Nacional", ciudad_entidad="Bogotá")])
    assert "Entidad nacional" in email.text
    assert "Bogotá" not in email.text


@pytest.mark.parametrize(
    ("deadline", "label"),
    [
        ("2026-12-18T23:00:00.000", "Cierra hoy"),
        ("2026-12-19T00:30:00.000", "Cierra mañana"),
        ("2026-12-20T08:00:00.000", "Cierra en 2 días"),
    ],
)
def test_counts_the_days_left_on_bogotas_calendar(deadline, label):
    assert label in email_for([process(fecha_de_recepcion_de=deadline)]).text


@pytest.mark.parametrize(
    ("deadline", "colours"),
    [
        ("2026-12-18T23:00:00.000", "background:#FBE4E2;color:#B3261E"),
        ("2026-12-21T23:00:00.000", "background:#FBE4E2;color:#B3261E"),
        ("2026-12-22T00:30:00.000", "background:#F6F8FA;color:#2C3A47"),
    ],
)
def test_only_the_last_three_days_look_urgent_as_on_the_web(deadline, colours):
    html = email_for([process(fecha_de_recepcion_de=deadline)]).html
    assert re.search(r'<span style="([^"]*)">Cierra', html)[1].endswith(colours)


@pytest.mark.parametrize(
    ("level", "label", "colours"),
    [
        ("low", "Poca competencia", "background:#FCF1DC;color:#8A5A00"),
        ("some", "Competencia media", "background:#E3EEF7;color:#1F4E75"),
        ("high", "Mucha competencia", "background:#F6F8FA;color:#2C3A47"),
        ("insufficient", "Datos insuficientes", "background:#F6F8FA;color:#2C3A47"),
    ],
)
def test_each_competition_level_has_the_webs_colours(level, label, colours):
    html = email_for([process()], levels={"700000001": level}).html
    assert re.search(rf'<span style="([^"]*)">{label}', html)[1].endswith(colours)


@pytest.mark.parametrize(
    ("price", "spanish", "english"),
    [
        ("1234567", "$1,2 M", "COP 1.2M"),
        ("1234500000", "$1.235 M", "COP 1.2B"),
        ("45250000", "$45,3 M", "COP 45.3M"),
        ("12350000", "$12,4 M", "COP 12.4M"),
        ("999950", "$1 M", "COP 1M"),
        ("999950000", "$1.000 M", "COP 1B"),
        ("1250000000000", "$1,3 billones", "COP 1.3T"),
        ("100000", "$0,1 M", "COP 100K"),
        ("2500000000000", "$2,5 billones", "COP 2.5T"),
        ("0", "Valor sin publicar", "Value not published"),
    ],
)
def test_writes_amounts_as_the_app_does(price, spanish, english):
    row = process(precio_base=price, modalidad_de_contratacion="Licitación pública")
    assert spanish in email_for([row], profile(amount="")).text
    assert english in email_for([row], profile(amount="", lang="en")).text


@pytest.mark.parametrize("label", ["Ver detalle", "Ver todas mis oportunidades"])
def test_the_buttons_fill_the_width_of_their_card(label):
    html = email_for([process()]).html
    button = re.search(rf'<a href="[^"]*" style="([^"]*)">{label}', html)[1]
    assert button.startswith("display:block")
    assert "text-align:center" in button


def test_what_secop_publishes_cannot_add_markup_to_the_email():
    email = email_for([process(nombre_del_procedimiento='<img src=x onerror="alert(1)"> & más')])
    assert "<img" not in email.html
    assert "&lt;img" in email.html


@pytest.mark.parametrize(("lang", "page"), [("es", f"{SITE}/dejar-alertas"), ("en", f"{SITE}/en/dejar-alertas")])
def test_every_alert_links_to_stop_them_signed_for_its_account(lang, page):
    email = email_for([process()], profile(account="user-1", lang=lang))
    link = f"cuenta=user-1&firma={USER_1_SIGNATURE}"
    assert f"{page}?{link}" in email.text
    assert f"{page}?{link}" in email.html.replace("&amp;", "&")
    assert email.unsubscribe_url == f"{SITE}/api/alerts/stop?{link}&idioma={lang}"


def test_the_email_client_can_unsubscribe_in_one_click(monkeypatch):
    requests = []

    class FakeSes:
        def send_email(self, **request):
            requests.append(request)

    monkeypatch.setattr("mipyme_etl.ses.boto3.client", lambda *args, **kwargs: FakeSes())
    email = email_for([process()])
    send("ana@empresa.example", email)
    headers = {h["Name"]: h["Value"] for h in requests[0]["Content"]["Simple"]["Headers"]}
    assert headers == {
        "List-Unsubscribe": f"<{email.unsubscribe_url}>",
        "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    }


def test_every_text_exists_in_both_languages():
    assert TEXT["es"].keys() == TEXT["en"].keys()


class FakeSender:
    def __init__(self, failing: str | None = None):
        self.failing = failing
        self.sent: list[str] = []

    def __call__(self, to: str, email) -> None:
        if to == self.failing:
            raise ConnectionError(f"{to} was rejected")
        self.sent.append(to)


def test_one_failed_send_is_counted_and_does_not_stop_the_others(capsys):
    people = [profile(account=f"a{i}", email=f"a{i}@empresa.example") for i in range(1, 4)]
    built = build_alerts(build_daily([process()], NOW).open_processes, people, {})
    sender, recorded = FakeSender(failing="a2@empresa.example"), []

    result = deliver(built, lambda alert: write_email(alert, {}, NAMES, SITE, SECRET, NOW), sender, recorded.append)

    assert result == {"matched": 3, "sent": 2, "failed": 1}
    assert sender.sent == ["a1@empresa.example", "a3@empresa.example"]
    assert recorded == ["a1", "a3"]
    assert "@" not in capsys.readouterr().out


def test_an_alert_that_went_out_counts_as_sent_even_if_its_date_could_not_be_recorded():
    def broken_record(account):
        raise ConnectionError("the database went away")

    built = alerts_for([process()])
    result = deliver(built, lambda alert: write_email(alert, {}, NAMES, SITE, SECRET, NOW), FakeSender(), broken_record)
    assert result == {"matched": 1, "sent": 1, "failed": 0}


def test_processes_that_disagree_about_their_entity_all_take_what_the_search_shows():
    rows = [
        process(id_del_proceso="territorial", fecha_de_recepcion_de="2026-12-22T09:00:00.000"),
        process(id_del_proceso="national", ordenentidad="Nacional", fecha_de_recepcion_de="2026-12-23T09:00:00.000"),
    ]
    assert sorted(announced(rows, profile(region="Antioquia"))) == ["national", "territorial"]


def test_the_amount_ranges_are_the_ones_a_profile_can_hold():
    assert set(alerts.AMOUNTS) == {"", "s", "m", "l"}
