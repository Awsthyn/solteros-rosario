"""Tests del pipeline. Cada test declara su tarjeta: protects / fails_when / no_claim."""

from __future__ import annotations

import datetime as dt
import json
import sys
from pathlib import Path

import pandas as pd
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import build_data as bd  # noqa: E402


def hogar(filas: list[dict], trimestre: str = "2026-T2", codusu: str = "H1") -> pd.DataFrame:
    df = pd.DataFrame(filas)
    df["trimestre"] = trimestre
    df["CODUSU"] = codusu
    df["NRO_HOGAR"] = 1
    return df


# ---------------------------------------------------------------------------
# derive_fields() — 1 hogar sintético por caso
# ---------------------------------------------------------------------------

def test_hijo_en_casa_de_padres_propietarios_no_es_propietario():
    """protects=propietario solo cuenta a jefe/cónyuge; fails_when=un hijo (CH03=3) de un hogar con II7=1 queda propietario=1;
    no_claim=no prueba que II7 sea la tenencia real de la vivienda."""
    df = bd.derive_fields(hogar([
        {"CH03": 1, "II7": 1},
        {"CH03": 2, "II7": 1},
        {"CH03": 3, "II7": 1},
    ]))
    assert df["propietario"].tolist() == [1, 1, 0]


def test_inquilino_jefe_no_es_propietario():
    """protects=II7 ∉ {1,2} no es propietario; fails_when=un jefe inquilino (II7=3) queda propietario=1;
    no_claim=no cubre los códigos de ocupación de hecho."""
    df = bd.derive_fields(hogar([{"CH03": 1, "II7": 3}, {"CH03": 2, "II7": 3}]))
    assert df["propietario"].tolist() == [0, 0]


def test_hijos_convivientes_marca_solo_a_jefe_y_conyuge():
    """protects=hijos_conv=1 para jefe/cónyuge si hay un CH03=3 en el hogar, 0 para el resto;
    fails_when=el propio hijo o un otro familiar quedan con hijos_conv=1, o el jefe con 0;
    no_claim=no detecta hijos que no conviven (limitación documentada)."""
    df = bd.derive_fields(hogar([
        {"CH03": 1, "II7": 1}, {"CH03": 2, "II7": 1}, {"CH03": 3, "II7": 1}, {"CH03": 5, "II7": 1},
    ]))
    assert df["hijos_conv"].tolist() == [1, 1, 0, 0]


def test_hogar_sin_hijos_no_contamina_a_otro_hogar():
    """protects=el hijo se busca dentro del mismo hogar y trimestre; fails_when=un CH03=3 de otro hogar
    (u otro trimestre del mismo CODUSU) marca hijos_conv=1; no_claim=no prueba la unión con la base de hogares."""
    a = hogar([{"CH03": 1, "II7": 1}], codusu="A")
    b = hogar([{"CH03": 1, "II7": 1}, {"CH03": 3, "II7": 1}], codusu="B")
    a_otro_trim = hogar([{"CH03": 3, "II7": 1}], codusu="A", trimestre="2026-T1")
    df = bd.derive_fields(pd.concat([a, b, a_otro_trim], ignore_index=True))
    assert df["hijos_conv"].tolist() == [0, 1, 0, 0]


def test_sin_pareja_es_ch07_3_4_5():
    """protects=sin pareja = separado/divorciado, viudo, soltero; fails_when=unido (1) o casado (2) cuentan como sin pareja,
    o un soltero queda afuera; no_claim=no valida cómo la EPH codifica uniones informales."""
    assert bd.sin_pareja(pd.Series([1, 2, 3, 4, 5, 9])).tolist() == [False, False, True, True, True, False]


def test_ingreso_sin_respuesta_es_menos_uno():
    """protects=P47T=-9 se publica como ingreso=-1 y el resto se deflacta y redondea;
    fails_when=-9 (o un P47T vacío) se multiplica por el deflactor o un ingreso válido no se redondea;
    no_claim=no prueba que P47T sea ingreso neto."""
    out = bd.ingreso_hoy(pd.Series([-9, 0, 1000, float("nan")]), 1.5)
    assert out.tolist() == [-1, 0, 1500, -1]


# ---------------------------------------------------------------------------
# Deflactor IPC
# ---------------------------------------------------------------------------

IPC = {"2026-04": 100.0, "2026-05": 110.0, "2026-06": 120.0, "2026-10": 150.0}


def test_deflactor_trimestre_completo():
    """protects=ingreso = P47T × IPC_último / mean(IPC del trimestre) (criterio 3 de #2); fails_when=se usa otro mes base
    o el promedio está mal; no_claim=no prueba la serie real de datos.gob.ar."""
    f = bd.deflactor(IPC, 2026, 2)
    assert f == pytest.approx(150.0 / 110.0)
    assert bd.ingreso_hoy(pd.Series([1_000_000]), f).iloc[0] == pytest.approx(1_000_000 * 150 / 110, abs=1)


def test_deflactor_falla_si_falta_un_mes():
    """protects=si falta un mes del trimestre el script falla; fails_when=deflacta con 2 meses en silencio;
    no_claim=no prueba el mensaje que ve el dueño en GitHub."""
    ipc = dict(IPC)
    del ipc["2026-05"]
    with pytest.raises(bd.PipelineError, match="2026-05"):
        bd.deflactor(ipc, 2026, 2)


# ---------------------------------------------------------------------------
# Selección de trimestres (HTTP simulado)
# ---------------------------------------------------------------------------

def test_seleccion_de_trimestres_salta_el_hueco():
    """protects=se juntan los 8 trimestres más recientes que existen, en orden cronológico, aunque falte uno en el medio;
    fails_when=se corta en el hueco, se incluye el trimestre faltante o se devuelven 7/9;
    no_claim=no prueba que INDEC siga usando el mismo patrón de URL."""
    faltan = {bd.eph_url(2026, 3), bd.eph_url(2026, 4), bd.eph_url(2025, 2)}
    trims = bd.elegir_trimestres(dt.date(2026, 11, 29), lambda u: u not in faltan)
    assert trims == [(2024, 2), (2024, 3), (2024, 4), (2025, 1), (2025, 3), (2025, 4), (2026, 1), (2026, 2)]


def test_seleccion_falla_si_no_hay_8_en_4_anios():
    """protects=si en 4 años no hay 8 trimestres el script falla; fails_when=publica con menos de 8 o busca indefinidamente;
    no_claim=no prueba la detección de soft-404 de INDEC (ver test de url_existe)."""
    existentes = {bd.eph_url(2026, 2), bd.eph_url(2024, 1)}
    with pytest.raises(bd.PipelineError, match="Solo se encontraron 2"):
        bd.elegir_trimestres(dt.date(2026, 11, 29), lambda u: u in existentes)


class _Resp:
    def __init__(self, status: int, ctype: str):
        self.status_code = status
        self.headers = {"Content-Type": ctype}


class _Session:
    def __init__(self, resp: _Resp):
        self.resp = resp

    def head(self, url, **kw):
        return self.resp


def test_url_existe_rechaza_soft_404_html():
    """protects=INDEC responde 200 + HTML para archivos inexistentes y eso cuenta como 'no existe' (verificado el 2026-11-29);
    fails_when=un 200 con text/html se toma como trimestre publicado; no_claim=no prueba la red real."""
    assert bd.url_existe(_Session(_Resp(200, "application/x-zip-compressed")), "u") is True
    assert bd.url_existe(_Session(_Resp(200, "text/html; charset=utf-8")), "u") is False
    assert bd.url_existe(_Session(_Resp(404, "application/zip")), "u") is False


# ---------------------------------------------------------------------------
# Otros invariantes del armado
# ---------------------------------------------------------------------------

def test_quintiles_ponderados_y_sin_dato():
    """protects=el quintil es ponderado y vale 0 sin IPCF; fails_when=se ignoran los pesos o un hogar sin ingreso cae en un quintil;
    no_claim=no prueba que los quintiles coincidan con los publicados por INDEC."""
    valor = pd.Series([10, 20, 30, 40, 50, 0])
    peso = pd.Series([1, 1, 1, 1, 6, 5])
    valido = pd.Series([True] * 5 + [False])
    q = bd.quintiles_ponderados(valor, peso, valido)
    # Pesos acumulados 1,2,3,4,10 de 10: el 50 concentra el 60% superior.
    assert q.tolist() == [1, 1, 2, 2, 5, 0]


def test_censo_faltante_falla_con_mensaje_claro(tmp_path):
    """protects=sin el CSV del censo el pipeline falla y apunta a FUENTES.md; fails_when=genera data.json con población inventada o vacía;
    no_claim=no prueba el contenido del CSV real."""
    with pytest.raises(bd.PipelineError, match="FUENTES.md"):
        bd.cargar_censo(tmp_path / "no_existe.csv")


def test_censo_real_suma_el_total_publicado():
    """protects=la suma de censo.poblacion coincide con el total publicado por INDEC para el departamento Rosario
    (1.348.725, ver FUENTES.md) con ±0,5% (criterio 5 de #2); fails_when=se pierde una tabla (particulares o colectivas)
    o se duplica un sexo; no_claim=no prueba la distribución por edad simple."""
    censo = bd.cargar_censo(bd.STATIC_DIR / bd.CENSO_CSV)
    total = sum(censo["poblacion"]["1"]) + sum(censo["poblacion"]["2"])
    assert total == pytest.approx(1_348_725, rel=0.005)
    assert censo["geografia"] == "departamento Rosario"


def _data_minima() -> dict:
    reg = {k: [0] for k in bd.REG_CAMPOS}
    reg.update(sexo=[1], edad=[35], ingreso=[100], pondera=[1.0], pondii=[1.0])
    return {
        "version": 1, "generado": "x",
        "ipc": {"serie": bd.IPC_SERIE, "ultimo_mes": "2026-10", "valor": 1.0, "valor_2026_10": 1.0},
        "usd": {"fuente": "f", "fecha": "2026-11-27", "ars_por_usd": 1600.0},
        "eph": {"trimestres": [f"T{i}" for i in range(8)], "n_hogares": 1, "reg": reg},
        "censo": {"geografia": "g", "anio": 2022, "poblacion": {"1": [1] * 111, "2": [1] * 111}},
        "altura": {"fuente": "f", "1": {"media": 175, "sd": 7, "se_media": 0.5}, "2": {"media": 160, "sd": 7, "se_media": 0.5}},
        "orientacion": {"fuente": "f", "het": {"p": .9, "min": .8, "max": .95}, "hom": {"p": .02, "min": 0, "max": .04},
                        "bi": {"p": .05, "min": .03, "max": .07}},
        "vehiculo": {"metodo": "engho_quintil", "p_auto": [{"p": .5, "se": .02}] * 5, "p_auto_fijo": None,
                     "p_modelo": {"cualquier": {"p": 1, "min": 1, "max": 1}, "2006": {"p": .7, "min": .65, "max": .75},
                                  "2011": {"p": .55, "min": .5, "max": .6}, "2016": {"p": .3, "min": .25, "max": .35},
                                  "2021": {"p": .14, "min": .09, "max": .19}},
                     "fuentes": ["f"]},
    }


def test_validate_rechaza_largos_distintos_edades_y_trimestres():
    """protects=el validador del esquema v1 rechaza columnas de distinto largo, edades fuera de 18-80 y != 8 trimestres;
    fails_when=alguno de esos data.json pasa como válido; no_claim=no es un validador JSON Schema completo."""
    bd.validate(_data_minima())
    d = _data_minima(); d["eph"]["reg"]["edad"] = [35, 40]
    with pytest.raises(bd.PipelineError, match="largos distintos"):
        bd.validate(d)
    d = _data_minima(); d["eph"]["reg"]["edad"] = [17]
    with pytest.raises(bd.PipelineError, match="18 a 80"):
        bd.validate(d)
    d = _data_minima(); d["eph"]["trimestres"] = d["eph"]["trimestres"][:7]
    with pytest.raises(bd.PipelineError, match="exactamente 8"):
        bd.validate(d)


# ---------------------------------------------------------------------------
# Integración real (red)
# ---------------------------------------------------------------------------

@pytest.mark.network
def test_corrida_real_contra_indec_bcra_y_datos_gob(tmp_path):
    """protects=una corrida real produce un data.json válido v1 con 8 trimestres y, si el T2-2026 está en la ventana,
    las cantidades verificadas de Gran Rosario (1.764 personas, 193 varones 30-45) y el ingreso de P47T=1.000.000;
    fails_when=cambian columnas/formatos de INDEC, la API del BCRA o datos.gob.ar, o el filtro de aglomerado;
    no_claim=no prueba que la definición de 'neto' de P47T sea la correcta (supuesto documentado)."""
    out = tmp_path / "data.json"
    cache = Path(bd.os.environ.get("EPH_CACHE_DIR", bd.DEFAULT_CACHE))
    data = bd.build(out, cache)
    bd.validate(json.loads(out.read_text(encoding="utf-8")))
    assert len(data["eph"]["trimestres"]) == 8
    if "2026-T2" in data["eph"]["trimestres"]:
        session = bd.requests.Session()
        personas, hogares = bd.leer_zip_eph(bd.descargar(session, bd.eph_url(2026, 2), cache), "T2-2026")
        t = bd.preparar_trimestre(personas, hogares, "2026-T2")
        assert len(t) == 1764
        assert ((t["CH04"] == 1) & t["CH06"].between(30, 45)).sum() == 193
        ipc = bd.parse_ipc(bd.get_json(session, bd.IPC_URL))
        esperado = 1_000_000 * ipc[max(ipc)] / ((ipc["2026-04"] + ipc["2026-05"] + ipc["2026-06"]) / 3)
        assert bd.ingreso_hoy(pd.Series([1_000_000]), bd.deflactor(ipc, 2026, 2)).iloc[0] == pytest.approx(esperado, abs=1)


def test_p_modelo_desde_acumula_los_tramos_de_afac():
    """protects=la fracción del parque "desde año X" es la suma de los tramos AFAC 2025 de X en adelante, con ±5 pp
    recortados a [0, 1], y "cualquier" vale 1 sin incertidumbre;
    fails_when=un tramo se suma mal (p. ej. 2016 ≠ 13,84% + 18,99%), el margen no se aplica o se sale de [0, 1];
    no_claim=no verifica las cifras contra el PDF de AFAC (se transcribieron de la lámina 10)."""
    import static_params as sp
    pm = sp.p_modelo_desde()
    assert list(pm) == ["cualquier", "2006", "2011", "2016", "2021"]
    assert pm["cualquier"] == {"p": 1.0, "min": 1.0, "max": 1.0}
    assert pm["2021"] == {"p": 0.1384, "min": 0.0884, "max": 0.1884}
    assert pm["2016"] == {"p": 0.3283, "min": 0.2783, "max": 0.3783}
    assert pm["2011"]["p"] == 0.5632
    assert pm["2006"] == {"p": 0.7258, "min": 0.6758, "max": 0.7758}


def test_validate_rechaza_p_modelo_incompleto_o_desordenado():
    """protects=el validador exige las 5 opciones de año y que la fracción crezca hacia años más viejos;
    fails_when=pasa un data.json sin "2021" o con 2021 > 2016; no_claim=no prueba que los valores sean los de AFAC."""
    d = _data_minima()
    del d["vehiculo"]["p_modelo"]["2021"]
    with pytest.raises(bd.PipelineError):
        bd.validate(d)
    d = _data_minima()
    d["vehiculo"]["p_modelo"]["2021"] = {"p": .5, "min": .45, "max": .55}
    with pytest.raises(bd.PipelineError):
        bd.validate(d)
