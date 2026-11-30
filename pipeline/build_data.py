"""Genera web/public/data/data.json (esquema v1) a partir de:

- EPH (INDEC), últimos 8 trimestres publicados, aglomerado Gran Rosario (AGLOMERADO=4)
- IPC nacional (datos.gob.ar, serie 148.3_INIVELNAL_DICI_M_26) para llevar ingresos a pesos de hoy
- Dólar oficial minorista vendedor (BCRA, API Monetarias v4.0, variable 4)
- Parámetros estáticos de data/static/ (Censo 2022, ENFR 2018, ENGHo 2017-18, Ipsos 2023)

Uso:
    python pipeline/build_data.py [--out RUTA] [--cache-dir DIR]
    python pipeline/build_data.py --validate RUTA   # solo valida un data.json existente
"""

from __future__ import annotations

import argparse
import csv
import datetime as dt
import io
import json
import math
import os
import sys
import zipfile
from pathlib import Path
from typing import Callable, Iterable

import numpy as np
import pandas as pd
import requests

ROOT = Path(__file__).resolve().parent.parent
STATIC_DIR = ROOT / "data" / "static"
DEFAULT_OUT = ROOT / "web" / "public" / "data" / "data.json"
DEFAULT_CACHE = ROOT / ".cache" / "eph"

EPH_URL = "https://www.indec.gob.ar/ftp/cuadros/menusuperior/eph/EPH_usu_{q}_Trim_{y}_txt.zip"
IPC_SERIE = "148.3_INIVELNAL_DICI_M_26"
IPC_URL = f"https://apis.datos.gob.ar/series/api/series/?ids={IPC_SERIE}&format=json&limit=5000"
BCRA_URL = "https://api.bcra.gob.ar/estadisticas/v4.0/Monetarias/4"

AGLOMERADO_GRAN_ROSARIO = 4
N_TRIMESTRES = 8
MAX_TRIMESTRES_ATRAS = 16  # 4 años
EDAD_MIN, EDAD_MAX = 18, 80
CENSO_CSV = "censo2022_rosario_sexo_edad.csv"
CENSO_COLUMNAS = ["sexo", "edad", "poblacion", "geografia"]

COLS_PERSONAS = [
    "CODUSU", "NRO_HOGAR", "AGLOMERADO", "CH03", "CH04", "CH06", "CH07",
    "P47T", "PONDERA", "PONDII", "IPCF", "PONDIH",
]
COLS_HOGAR = ["CODUSU", "NRO_HOGAR", "II7"]
REG_CAMPOS = [
    "hogar", "sexo", "edad", "conyugal", "jefe_conyuge", "propietario",
    "hijos_conv", "ingreso", "quintil", "pondera", "pondii",
]

TIMEOUT = 60


class PipelineError(RuntimeError):
    """Error esperado del pipeline: se informa con un mensaje claro y código de salida 1."""


# ---------------------------------------------------------------------------
# Trimestres
# ---------------------------------------------------------------------------

def eph_url(anio: int, trimestre: int) -> str:
    return EPH_URL.format(q=trimestre, y=anio)


def trimestre_actual(hoy: dt.date) -> tuple[int, int]:
    return hoy.year, (hoy.month - 1) // 3 + 1


def trimestre_anterior(anio: int, trim: int) -> tuple[int, int]:
    return (anio, trim - 1) if trim > 1 else (anio - 1, 4)


def url_existe(session: requests.Session, url: str) -> bool:
    """INDEC responde 200 con una página HTML para los archivos que no existen
    (soft 404), así que además del status se exige que no sea HTML."""
    r = session.head(url, allow_redirects=True, timeout=TIMEOUT)
    if r.status_code != 200:
        return False
    ctype = r.headers.get("Content-Type", "").lower()
    return "text/html" not in ctype


def elegir_trimestres(hoy: dt.date, existe: Callable[[str], bool]) -> list[tuple[int, int]]:
    """Desde el trimestre actual hacia atrás, junta los 8 más recientes que existan.
    Devuelve la lista en orden cronológico. Falla si en 4 años no se juntan 8."""
    encontrados: list[tuple[int, int]] = []
    anio, trim = trimestre_actual(hoy)
    for _ in range(MAX_TRIMESTRES_ATRAS):
        if existe(eph_url(anio, trim)):
            encontrados.append((anio, trim))
            if len(encontrados) == N_TRIMESTRES:
                return sorted(encontrados)
        anio, trim = trimestre_anterior(anio, trim)
    raise PipelineError(
        f"Solo se encontraron {len(encontrados)} trimestres de EPH en los últimos 4 años "
        f"(se necesitan {N_TRIMESTRES}): {encontrados}"
    )


def etiqueta_trimestre(anio: int, trim: int) -> str:
    return f"{anio}-T{trim}"


# ---------------------------------------------------------------------------
# Lectura de EPH
# ---------------------------------------------------------------------------

def descargar(session: requests.Session, url: str, cache_dir: Path | None) -> bytes:
    if cache_dir is not None:
        destino = cache_dir / url.rsplit("/", 1)[-1]
        if destino.exists() and destino.stat().st_size > 0:
            return destino.read_bytes()
    r = session.get(url, timeout=300)
    r.raise_for_status()
    if "text/html" in r.headers.get("Content-Type", "").lower():
        raise PipelineError(f"La descarga de {url} devolvió HTML en lugar de un zip")
    if cache_dir is not None:
        cache_dir.mkdir(parents=True, exist_ok=True)
        destino.write_bytes(r.content)
    return r.content


def _leer_txt(data: bytes) -> pd.DataFrame:
    ultimo_error: Exception | None = None
    for enc in ("latin-1", "utf-8"):
        try:
            return pd.read_csv(
                io.BytesIO(data), sep=";", encoding=enc, decimal=",", low_memory=False
            )
        except UnicodeDecodeError as e:  # pragma: no cover - latin-1 decodifica todo
            ultimo_error = e
    raise PipelineError(f"No se pudo leer el archivo de EPH: {ultimo_error}")


def leer_zip_eph(contenido: bytes, url: str) -> tuple[pd.DataFrame, pd.DataFrame]:
    """Devuelve (personas, hogares) del zip de un trimestre."""
    with zipfile.ZipFile(io.BytesIO(contenido)) as z:
        nombres = [n for n in z.namelist() if n.lower().endswith(".txt")]
        ind = [n for n in nombres if "individual" in n.lower()]
        hog = [n for n in nombres if "hogar" in n.lower()]
        if len(ind) != 1 or len(hog) != 1:
            raise PipelineError(f"{url}: no se encontró un único archivo de personas y de hogares en {nombres}")
        personas = _leer_txt(z.read(ind[0]))
        hogares = _leer_txt(z.read(hog[0]))
    return personas, hogares


def exigir_columnas(df: pd.DataFrame, columnas: Iterable[str], origen: str) -> None:
    for c in columnas:
        if c not in df.columns:
            raise PipelineError(f"Falta la columna {c} en {origen}")


def preparar_trimestre(personas: pd.DataFrame, hogares: pd.DataFrame, etiqueta: str) -> pd.DataFrame:
    exigir_columnas(personas, COLS_PERSONAS, f"personas {etiqueta}")
    exigir_columnas(hogares, COLS_HOGAR, f"hogares {etiqueta}")
    p = personas.loc[personas["AGLOMERADO"] == AGLOMERADO_GRAN_ROSARIO, COLS_PERSONAS].copy()
    h = hogares[COLS_HOGAR].drop_duplicates(["CODUSU", "NRO_HOGAR"])
    p = p.merge(h, on=["CODUSU", "NRO_HOGAR"], how="left", validate="many_to_one")
    p["trimestre"] = etiqueta
    return p


# ---------------------------------------------------------------------------
# Campos derivados
# ---------------------------------------------------------------------------

def derive_fields(df: pd.DataFrame) -> pd.DataFrame:
    """Calcula jefe_conyuge, propietario e hijos_conv.

    Espera columnas CODUSU, NRO_HOGAR, trimestre, CH03 e II7. El hogar es
    (trimestre, CODUSU, NRO_HOGAR)."""
    out = df.copy()
    out["jefe_conyuge"] = out["CH03"].isin([1, 2]).astype(int)
    out["propietario"] = (out["II7"].isin([1, 2]) & (out["jefe_conyuge"] == 1)).astype(int)
    clave = ["trimestre", "CODUSU", "NRO_HOGAR"]
    tiene_hijo = out.assign(_h=(out["CH03"] == 3)).groupby(clave)["_h"].transform("any")
    out["hijos_conv"] = ((out["jefe_conyuge"] == 1) & tiene_hijo).astype(int)
    return out


def sin_pareja(conyugal: pd.Series) -> pd.Series:
    """CH07 ∈ {3,4,5}: separado/divorciado, viudo, soltero."""
    return conyugal.isin([3, 4, 5])


def ingreso_hoy(p47t: pd.Series, factor: pd.Series | float) -> pd.Series:
    """P47T × IPC_último / IPC_promedio(trimestre); P47T = -9 (sin respuesta) → -1.
    Unos pocos registros traen P47T vacío; también se tratan como sin dato (-1)."""
    sin_dato = (p47t == -9) | p47t.isna()
    valores = np.round(p47t.astype(float).fillna(0) * factor)
    return pd.Series(np.where(sin_dato, -1, valores), index=p47t.index).astype("int64")


def quintiles_ponderados(valor: pd.Series, peso: pd.Series, valido: pd.Series) -> pd.Series:
    """Quintil (1..5) ponderado de `valor` con `peso` sobre los registros válidos; 0 si no es válido.
    quintil = ceil(5 × F(v)), con F la distribución acumulada ponderada (incluidos los empates),
    así que valores iguales caen siempre en el mismo quintil."""
    resultado = pd.Series(0, index=valor.index, dtype="int64")
    v = valor[valido].astype(float).to_numpy()
    w = peso[valido].astype(float).to_numpy()
    if len(v) == 0 or w.sum() <= 0:
        return resultado
    orden = np.argsort(v, kind="mergesort")
    vs, ws = v[orden], w[orden]
    acum = np.cumsum(ws) / ws.sum()
    f = acum[np.searchsorted(vs, v, side="right") - 1]
    q = np.ceil(5 * f - 1e-9).astype(int)
    resultado.loc[valido[valido].index] = np.clip(q, 1, 5)
    return resultado


# ---------------------------------------------------------------------------
# IPC y dólar
# ---------------------------------------------------------------------------

def parse_ipc(payload: dict) -> dict[str, float]:
    serie = {}
    for fecha, valor in payload["data"]:
        if valor is None:
            continue
        serie[fecha[:7]] = float(valor)
    if not serie:
        raise PipelineError("La serie de IPC vino vacía")
    return serie


def meses_trimestre(anio: int, trim: int) -> list[str]:
    return [f"{anio}-{m:02d}" for m in range(3 * trim - 2, 3 * trim + 1)]


def ipc_ultimo(ipc: dict[str, float]) -> tuple[str, float]:
    mes = max(ipc)
    return mes, ipc[mes]


def deflactor(ipc: dict[str, float], anio: int, trim: int) -> float:
    """Factor para llevar pesos del trimestre a pesos del último mes publicado."""
    meses = meses_trimestre(anio, trim)
    faltan = [m for m in meses if m not in ipc]
    if faltan:
        raise PipelineError(f"Falta el IPC de {', '.join(faltan)} para el trimestre {anio}-T{trim}")
    _, ultimo = ipc_ultimo(ipc)
    return ultimo / (sum(ipc[m] for m in meses) / 3.0)


def parse_bcra(payload: dict) -> tuple[str, float]:
    detalle = payload["results"][0]["detalle"]
    if not detalle:
        raise PipelineError("La API del BCRA no devolvió cotizaciones")
    ultimo = max(detalle, key=lambda d: d["fecha"])
    return ultimo["fecha"], float(ultimo["valor"])


def get_json(session: requests.Session, url: str) -> dict:
    r = session.get(url, timeout=TIMEOUT)
    r.raise_for_status()
    return r.json()


# ---------------------------------------------------------------------------
# Estáticos
# ---------------------------------------------------------------------------

def cargar_censo(path: Path) -> dict:
    if not path.exists():
        raise PipelineError(
            f"Falta {path}. Es el cuadro sexo × edad simple del Censo 2022 (REDATAM); "
            "ver los pasos en data/static/FUENTES.md."
        )
    poblacion = {"1": [0] * 111, "2": [0] * 111}
    geografias = set()
    with path.open(encoding="utf-8", newline="") as f:
        lector = csv.DictReader(f)
        if lector.fieldnames != CENSO_COLUMNAS:
            raise PipelineError(f"{path.name}: columnas {lector.fieldnames}, se esperaban {CENSO_COLUMNAS}")
        for fila in lector:
            sexo, edad, pob = fila["sexo"], int(fila["edad"]), int(fila["poblacion"])
            if sexo not in poblacion or not 0 <= edad <= 110 or pob < 0:
                raise PipelineError(f"{path.name}: fila inválida {fila}")
            poblacion[sexo][edad] += pob
            geografias.add(fila["geografia"])
    if len(geografias) != 1:
        raise PipelineError(f"{path.name}: debe haber una sola geografía, hay {sorted(geografias)}")
    if sum(poblacion["1"]) == 0 or sum(poblacion["2"]) == 0:
        raise PipelineError(f"{path.name}: población vacía para algún sexo")
    return {"geografia": geografias.pop(), "anio": 2022, "poblacion": poblacion}


def cargar_json_estatico(nombre: str) -> dict:
    path = STATIC_DIR / nombre
    if not path.exists():
        raise PipelineError(f"Falta {path}; ver data/static/FUENTES.md")
    datos = json.loads(path.read_text(encoding="utf-8"))
    if datos.get("pendiente"):
        raise PipelineError(f"{path.name} todavía es un marcador pendiente: {datos['pendiente']}")
    return datos


# ---------------------------------------------------------------------------
# Armado
# ---------------------------------------------------------------------------

def armar_registros(trimestres: list[tuple[int, int]], tablas: list[pd.DataFrame], ipc: dict[str, float]) -> tuple[dict, int]:
    df = pd.concat(tablas, ignore_index=True)
    df = derive_fields(df)
    factores = {etiqueta_trimestre(a, t): deflactor(ipc, a, t) for a, t in trimestres}
    factor = df["trimestre"].map(factores).astype(float)
    df["ingreso"] = ingreso_hoy(df["P47T"], factor)
    # Quintil de IPCF (en pesos de hoy) ponderado con PONDIH sobre la muestra unida.
    # IPCF sin dato: NaN o hogares con ingresos no declarados (PONDIH = 0).
    ipcf_hoy = df["IPCF"].astype(float) * factor
    valido = df["IPCF"].notna() & (df["PONDIH"] > 0)
    df["quintil"] = quintiles_ponderados(ipcf_hoy, df["PONDIH"], valido)
    df = df[(df["CH06"] >= EDAD_MIN) & (df["CH06"] <= EDAD_MAX)].copy()
    codigos = {c: i for i, c in enumerate(sorted(df["CODUSU"].unique()))}
    reg = {
        "hogar": df["CODUSU"].map(codigos).astype(int).tolist(),
        "sexo": df["CH04"].astype(int).tolist(),
        "edad": df["CH06"].astype(int).tolist(),
        "conyugal": df["CH07"].astype(int).tolist(),
        "jefe_conyuge": df["jefe_conyuge"].astype(int).tolist(),
        "propietario": df["propietario"].astype(int).tolist(),
        "hijos_conv": df["hijos_conv"].astype(int).tolist(),
        "ingreso": df["ingreso"].astype(int).tolist(),
        "quintil": df["quintil"].astype(int).tolist(),
        "pondera": [round(x / N_TRIMESTRES, 2) for x in df["PONDERA"].astype(float)],
        "pondii": [round(x / N_TRIMESTRES, 2) for x in df["PONDII"].astype(float)],
    }
    return reg, len(codigos)


def build(out: Path, cache_dir: Path | None, hoy: dt.date | None = None) -> dict:
    hoy = hoy or dt.date.today()
    session = requests.Session()
    session.headers["User-Agent"] = "solteros-rosario-pipeline/1.0"

    # Primero los estáticos: si falta algo manual, fallar antes de descargar.
    censo = cargar_censo(STATIC_DIR / CENSO_CSV)
    altura = cargar_json_estatico("params_altura.json")
    vehiculo = cargar_json_estatico("params_vehiculo.json")
    orientacion = cargar_json_estatico("params_orientacion.json")

    ipc = parse_ipc(get_json(session, IPC_URL))
    mes_ipc, valor_ipc = ipc_ultimo(ipc)
    if "2026-10" not in ipc:
        raise PipelineError("La serie de IPC no trae 2026-10 (base del umbral de ingreso por defecto)")
    fecha_usd, ars_por_usd = parse_bcra(get_json(session, BCRA_URL))

    trimestres = elegir_trimestres(hoy, lambda u: url_existe(session, u))
    tablas = []
    for anio, trim in trimestres:
        url = eph_url(anio, trim)
        personas, hogares = leer_zip_eph(descargar(session, url, cache_dir), url)
        tablas.append(preparar_trimestre(personas, hogares, etiqueta_trimestre(anio, trim)))
    reg, n_hogares = armar_registros(trimestres, tablas, ipc)

    data = {
        "version": 1,
        "generado": dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "ipc": {"serie": IPC_SERIE, "ultimo_mes": mes_ipc, "valor": round(valor_ipc, 2),
                "valor_2026_10": round(ipc["2026-10"], 2)},
        "usd": {"fuente": "BCRA Monetarias var 4", "fecha": fecha_usd, "ars_por_usd": round(ars_por_usd, 2)},
        "eph": {"trimestres": [etiqueta_trimestre(a, t) for a, t in trimestres],
                "n_hogares": n_hogares, "reg": reg},
        "censo": censo,
        "altura": altura,
        "orientacion": orientacion,
        "vehiculo": vehiculo,
    }
    validate(data)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    return data


# ---------------------------------------------------------------------------
# Validación del esquema v1
# ---------------------------------------------------------------------------

def _es_num(x) -> bool:
    return isinstance(x, (int, float)) and not isinstance(x, bool) and math.isfinite(x)


def validate(data: dict) -> None:
    """Valida un data.json contra el esquema v1. Lanza PipelineError con el primer problema."""
    def falla(msg: str):
        raise PipelineError(f"data.json inválido: {msg}")

    for k in ["version", "generado", "ipc", "usd", "eph", "censo", "altura", "orientacion", "vehiculo"]:
        if k not in data:
            falla(f"falta la clave {k}")
    if data["version"] != 1:
        falla("version debe ser 1")
    ipc = data["ipc"]
    if ipc.get("serie") != IPC_SERIE or not _es_num(ipc.get("valor")) or not _es_num(ipc.get("valor_2026_10")):
        falla("bloque ipc incompleto")
    if not (isinstance(ipc.get("ultimo_mes"), str) and len(ipc["ultimo_mes"]) == 7):
        falla("ipc.ultimo_mes debe ser AAAA-MM")
    usd = data["usd"]
    if not _es_num(usd.get("ars_por_usd")) or usd["ars_por_usd"] <= 0 or not usd.get("fecha"):
        falla("bloque usd incompleto")
    eph = data["eph"]
    if len(eph.get("trimestres", [])) != N_TRIMESTRES:
        falla(f"eph.trimestres debe tener exactamente {N_TRIMESTRES} trimestres")
    reg = eph.get("reg", {})
    if sorted(reg) != sorted(REG_CAMPOS):
        falla(f"eph.reg debe tener los campos {REG_CAMPOS}")
    largos = {k: len(v) for k, v in reg.items()}
    if len(set(largos.values())) != 1:
        falla(f"las columnas de eph.reg tienen largos distintos: {largos}")
    n = largos["hogar"]
    if n == 0:
        falla("eph.reg está vacío")
    if any(e < EDAD_MIN or e > EDAD_MAX for e in reg["edad"]):
        falla("hay registros fuera de 18 a 80 años")
    if any(s not in (1, 2) for s in reg["sexo"]):
        falla("sexo debe ser 1 o 2")
    nh = eph.get("n_hogares")
    if not isinstance(nh, int) or nh <= 0 or min(reg["hogar"]) < 0 or max(reg["hogar"]) >= nh:
        falla("hogar debe ir de 0 a n_hogares - 1")
    if any(q not in range(6) for q in reg["quintil"]):
        falla("quintil debe ir de 0 a 5")
    if any(i < -1 for i in reg["ingreso"]):
        falla("ingreso debe ser >= 0 o -1")
    for campo in ("jefe_conyuge", "propietario", "hijos_conv"):
        if any(v not in (0, 1) for v in reg[campo]):
            falla(f"{campo} debe ser 0 o 1")
    censo = data["censo"]
    pob = censo.get("poblacion", {})
    if sorted(pob) != ["1", "2"] or any(len(pob[s]) < EDAD_MAX + 1 for s in pob):
        falla("censo.poblacion debe tener los sexos 1 y 2 con edades simples hasta al menos 80")
    if not censo.get("geografia"):
        falla("falta censo.geografia")
    alt = data["altura"]
    for s in ("1", "2"):
        b = alt.get(s, {})
        if not all(_es_num(b.get(k)) for k in ("media", "sd", "se_media")) or b["sd"] <= 0:
            falla(f"altura.{s} incompleta")
    if not alt.get("fuente"):
        falla("falta altura.fuente")
    ori = data["orientacion"]
    for k in ("het", "hom", "bi"):
        b = ori.get(k, {})
        if not all(_es_num(b.get(x)) for x in ("p", "min", "max")) or not (0 <= b["min"] <= b["p"] <= b["max"] <= 1):
            falla(f"orientacion.{k} inválida")
    if not ori.get("fuente"):
        falla("falta orientacion.fuente")
    veh = data["vehiculo"]
    pms = veh.get("p_modelo")
    if not isinstance(pms, dict) or set(pms) != {"cualquier", "2006", "2011", "2016", "2021"}:
        falla("vehiculo.p_modelo debe tener cualquier, 2006, 2011, 2016 y 2021")
    for anio, pm in pms.items():
        if not isinstance(pm, dict) or not all(_es_num(pm.get(x)) for x in ("p", "min", "max")) \
                or not (0 <= pm["min"] <= pm["p"] <= pm["max"] <= 1):
            falla(f"vehiculo.p_modelo.{anio} inválido")
    orden = [pms[a]["p"] for a in ("2021", "2016", "2011", "2006", "cualquier")]
    if orden != sorted(orden):
        falla("vehiculo.p_modelo debe crecer al ir a años más viejos (2021 ≤ 2016 ≤ 2011 ≤ 2006 ≤ cualquier)")
    if veh.get("metodo") == "engho_quintil":
        pa = veh.get("p_auto")
        if not isinstance(pa, list) or len(pa) != 5 or not all(_es_num(x.get("p")) and _es_num(x.get("se")) for x in pa):
            falla("vehiculo.p_auto debe tener 5 quintiles con p y se")
    elif veh.get("metodo") == "fijo":
        pf = veh.get("p_auto_fijo")
        if not isinstance(pf, dict) or not _es_num(pf.get("p")) or not _es_num(pf.get("se")):
            falla("vehiculo.p_auto_fijo debe tener p y se")
    else:
        falla("vehiculo.metodo debe ser engho_quintil o fijo")
    if not veh.get("fuentes"):
        falla("faltan vehiculo.fuentes")


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--out", type=Path, default=DEFAULT_OUT)
    ap.add_argument("--cache-dir", type=Path, default=Path(os.environ.get("EPH_CACHE_DIR", DEFAULT_CACHE)))
    ap.add_argument("--validate", type=Path, help="solo valida un data.json existente")
    args = ap.parse_args(argv)
    try:
        if args.validate:
            validate(json.loads(args.validate.read_text(encoding="utf-8")))
            print(f"{args.validate}: válido (esquema v1)")
            return 0
        data = build(args.out, args.cache_dir)
    except (PipelineError, requests.RequestException) as e:
        print(f"ERROR: {e}", file=sys.stderr)
        return 1
    reg = data["eph"]["reg"]
    print(
        f"OK {args.out}: {len(reg['hogar'])} registros, {data['eph']['n_hogares']} hogares, "
        f"trimestres {data['eph']['trimestres'][0]}..{data['eph']['trimestres'][-1]}, "
        f"IPC {data['ipc']['ultimo_mes']}, USD {data['usd']['fecha']}"
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
