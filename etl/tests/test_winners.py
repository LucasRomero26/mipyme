from rows import contract, contracts_won

from mipyme_etl.weekly import build_weekly


def winners(rows: list[dict]) -> dict[tuple[str, str], tuple[int, list[tuple[str, int]]]]:
    return {
        (w.entity, w.family): (w.contracts, [(c.company, c.contracts) for c in w.winners])
        for w in build_weekly([], contract_rows=rows).winners
    }


def test_ranks_the_three_companies_that_won_most_contracts_of_a_family_with_an_entity():
    rows = (
        contracts_won("ASEO TOTAL SAS", "900000001", 4)
        + contracts_won("LIMPIEZA DEL VALLE SAS", "900000002", 2, codigo_de_categoria_principal="V1.47131700")
        + contracts_won("BRILLO LTDA", "900000003", 3)
        + contracts_won("ULTIMO SAS", "900000004", 1)
    )
    assert winners(rows) == {
        ("700000001", "4713"): (10, [("ASEO TOTAL SAS", 4), ("BRILLO LTDA", 3), ("LIMPIEZA DEL VALLE SAS", 2)])
    }


def test_never_counts_natural_persons_even_with_a_nit():
    rows = contracts_won("ASEO TOTAL SAS", "900000001", 5) + [
        contract(id_contrato="id", tipodocproveedor="Cédula de Ciudadanía", proveedor_adjudicado="JUAN PEREZ"),
        # A trader's NIT is their cédula: 10 digits starting with 1, or 7 or 8 digits.
        *contracts_won("ANDERSON ROLON", "1090512703", 3),
        *contracts_won("LEONARDO ZAMORA", "80747896", 3),
        *contracts_won("CARLOS RUIZ", "8074789", 3),
    ]
    assert winners(rows)[("700000001", "4713")] == (5, [("ASEO TOTAL SAS", 5)])


def test_keeps_entities_families_and_years_apart_and_leaves_out_direct_awards():
    rows = (
        contracts_won("ASEO TOTAL SAS", "900000001", 5)
        + contracts_won("OTRA ENTIDAD SAS", "900000005", 5, codigo_entidad="700000002")
        + contracts_won("PAPELERIA SAS", "900000006", 5, codigo_de_categoria_principal="V1.44121600")
        + contracts_won("VIEJO SAS", "900000007", 5, fecha_de_firma="2023-12-30T10:00:00.000")
        + contracts_won("DIRECTO SAS", "900000008", 5, modalidad_de_contratacion="Contratación directa")
    )
    assert set(winners(rows)) == {("700000001", "4713"), ("700000002", "4713"), ("700000001", "4412")}


def test_counts_a_company_once_per_contract_and_by_its_nit_whatever_the_spelling():
    rows = contracts_won("ASEO TOTAL SAS", "900000001", 3) + [
        contract(id_contrato="a", documento_proveedor="900.000.001-7", proveedor_adjudicado="Aseo Total S.A.S."),
        contract(id_contrato="b", documento_proveedor="9000000017"),
        contract(id_contrato="b", documento_proveedor="900000001"),
    ]
    assert winners(rows)[("700000001", "4713")] == (5, [("ASEO TOTAL SAS", 5)])


def test_breaks_ties_by_name_and_drops_rows_without_a_nit_or_name():
    rows = (
        contracts_won("ZETA SAS", "900000009", 2)
        + contracts_won("ALFA SAS", "900000002", 2)
        + contracts_won("MEDIO SAS", "900000005", 2)
        + contracts_won("BETA SAS", "900000003", 2)
        + [
            contract(id_contrato="no-nit", documento_proveedor=None),
            contract(id_contrato="no-name", proveedor_adjudicado=" "),
        ]
    )
    assert winners(rows)[("700000001", "4713")] == (8, [("ALFA SAS", 2), ("BETA SAS", 2), ("MEDIO SAS", 2)])


def test_gives_no_winners_under_five_contracts_of_the_family_with_the_entity():
    assert winners(contracts_won("ASEO TOTAL SAS", "900000001", 4)) == {}
