"""Genera los parámetros estáticos de data/static/. Se corre a mano, una sola vez.

Subcomandos (los zips se bajan a mano; ver data/static/FUENTES.md):

    python pipeline/static_params.py altura ENFR2018_baseusuario.zip base_replicas_enfr2018.zip
    python pipeline/static_params.py vehiculo engho2018_hogares.zip engho2018_replicas.zip
    python pipeline/static_params.py orientacion
    python pipeline/static_params.py censo particulares.xlsx colectivas.xlsx

Los archivos descargados se tratan como datos: solo se leen, nunca se ejecutan.
"""

from __future__ import annotations

import argparse
import csv
import io
import json
import sys
import zipfile
from pathlib import Path

import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parent.parent
STATIC_DIR = ROOT / "data" / "static"

ENFR_PROVINCIA_SANTA_FE = 82
ENFR_EDAD = (25, 59)
ENGHO_REGION_PAMPEANA = 2
REDATAM_AREA_ROSARIO = "AREA # 82084"


def _leer_zip_txt(path: Path, sep: str, usecols=None) -> pd.DataFrame:
    with zipfile.ZipFile(path) as z:
        nombres = [n for n in z.namelist() if n.lower().endswith(".txt")]
        if len(nombres) != 1:
            raise SystemExit(f"{path}: se esperaba un único .txt, hay {nombres}")
        with z.open(nombres[0]) as f:
            return pd.read_csv(io.TextIOWrapper(f, encoding="latin-1"), sep=sep, usecols=usecols, low_memory=False)


def media_sd_ponderadas(x: np.ndarray, w: np.ndarray) -> tuple[float, float]:
    m = float(np.sum(w * x) / np.sum(w))
    sd = float(np.sqrt(np.sum(w * (x - m) ** 2) / np.sum(w)))
    return m, sd


def se_replicas(estimacion: float, replicas: np.ndarray) -> float:
    """Error estándar bootstrap: raíz del promedio de los desvíos cuadráticos de
    las réplicas respecto de la estimación con el peso completo."""
    return float(np.sqrt(np.mean((replicas - estimacion) ** 2)))


# ---------------------------------------------------------------------------

def altura(base_zip: Path, replicas_zip: Path) -> dict:
    cols = ["id", "cod_provincia", "bhch03", "bhch04", "bima07", "wf2p"]
    b = _leer_zip_txt(base_zip, "|", usecols=cols)
    b = b[(b["cod_provincia"] == ENFR_PROVINCIA_SANTA_FE)
          & b["bhch04"].between(*ENFR_EDAD)
          & b["bima07"].between(100, 230)
          & (b["wf2p"] > 0)]
    rep = _leer_zip_txt(replicas_zip, "|")
    rep_cols = [c for c in rep.columns if c.startswith("wf2p_rep")]
    if not rep_cols:
        raise SystemExit("La base de réplicas no trae columnas wf2p_rep*")
    b = b.merge(rep[["id"] + rep_cols], on="id", how="left", validate="one_to_one")
    salida = {"fuente": "ENFR 2018, Santa Fe, 25-59 años"}
    for sexo in (1, 2):
        s = b[b["bhch03"] == sexo]
        x, w = s["bima07"].to_numpy(float), s["wf2p"].to_numpy(float)
        media, sd = media_sd_ponderadas(x, w)
        reps = np.array([np.sum(s[c].to_numpy(float) * x) / np.sum(s[c].to_numpy(float)) for c in rep_cols])
        salida[str(sexo)] = {"media": round(media, 2), "sd": round(sd, 2),
                             "se_media": round(se_replicas(media, reps), 3), "n": int(len(s))}
    salida["replicas"] = len(rep_cols)
    return salida


# AFAC/Promotive, "Flota vehicular circulante en Argentina 2025" (abril 2026), lámina 10 "Parque circulante por edad"
# (fuente DNRPA). Fracción del parque nacional por tramo de año de modelo; total 15.784.385 vehículos.
AFAC_TRAMOS = {"2021": 0.1384, "2016": 0.1899, "2011": 0.2349, "2006": 0.1626}  # "Hasta 2006": 0.2741
P_MODELO_MARGEN = 0.05
FUENTES_VEHICULO = [
    "INDEC, ENGHo 2017-18, base de hogares (propauto) y réplicas bootstrap, región Pampeana, por quintil regional de ingreso per cápita (qinpch_r)",
    "AFAC, Flota vehicular circulante en Argentina 2025 (abril 2026), parque circulante por edad: 2021-2025 13,84%, 2016-2020 18,99%, 2011-2015 23,49%, 2006-2010 16,26%",
]


def p_modelo_desde() -> dict:
    """Fracción acumulada del parque con modelo desde cada año (± 5 pp, recortado a [0, 1]); "cualquier" = 1."""
    out = {"cualquier": {"p": 1.0, "min": 1.0, "max": 1.0}}
    acum = 0.0
    for anio in ("2021", "2016", "2011", "2006"):
        acum += AFAC_TRAMOS[anio]
        p = round(acum, 4)
        out[anio] = {"p": p, "min": round(max(0.0, p - P_MODELO_MARGEN), 4), "max": round(min(1.0, p + P_MODELO_MARGEN), 4)}
    return {k: out[k] for k in ("cualquier", "2006", "2011", "2016", "2021")}


def vehiculo(hogares_zip: Path, replicas_zip: Path) -> dict:
    h = _leer_zip_txt(hogares_zip, "|", usecols=["id", "region", "pondera", "propauto", "qinpch_r"])
    h = h[h["region"] == ENGHO_REGION_PAMPEANA]
    rep = _leer_zip_txt(replicas_zip, "|")
    rep_cols = [c for c in rep.columns if c.startswith("whog_rep")]
    if not rep_cols:
        raise SystemExit("La base de réplicas no trae columnas whog_rep*")
    h = h.merge(rep[["id"] + rep_cols], on="id", how="left", validate="one_to_one")
    tiene = h["propauto"].isin([2, 3]).to_numpy(float)
    p_auto = []
    for q in range(1, 6):
        m = (h["qinpch_r"] == q).to_numpy()
        w = h["pondera"].to_numpy(float)[m]
        p = float(np.sum(w * tiene[m]) / np.sum(w))
        reps = np.array([np.sum(h[c].to_numpy(float)[m] * tiene[m]) / np.sum(h[c].to_numpy(float)[m]) for c in rep_cols])
        p_auto.append({"p": round(p, 4), "se": round(se_replicas(p, reps), 4), "n": int(m.sum())})
    return {
        "metodo": "engho_quintil",
        "p_auto": p_auto,
        "p_auto_fijo": None,
        "p_modelo": p_modelo_desde(),
        "fuentes": FUENTES_VEHICULO,
    }


def orientacion() -> dict:
    """Ipsos LGBT+ Pride 2023, Argentina (gráfico 'Sexual Orientation By Country', p. 5).
    Ipsos Pride 2026 no publica orientación por país, así que se usa 2023."""
    hom, bi, lgb_total = 0.02, 0.05, 0.08
    het = round(1 - lgb_total, 2)  # complemento del total LGB+ publicado
    return {
        "fuente": "Ipsos LGBT+ Pride 2023, Argentina",
        "het": {"p": het, "min": round(het - 0.04, 2), "max": round(het + 0.04, 2)},
        "hom": {"p": hom, "min": round(max(hom - 0.02, 0), 2), "max": round(hom + 0.02, 2)},
        "bi": {"p": bi, "min": round(bi - 0.02, 2), "max": round(bi + 0.02, 2)},
    }


def _tabla_redatam(xlsx: Path) -> dict[tuple[int, int], int]:
    """Lee el cuadro Edad × Sexo exportado por REDATAM y devuelve {(sexo, edad): población}
    del departamento Rosario. sexo: 1 = varón, 2 = mujer (como CH04 de la EPH)."""
    import openpyxl

    filas = list(openpyxl.load_workbook(xlsx, read_only=True).active.iter_rows(values_only=True))
    ini = next(i for i, f in enumerate(filas) if f[1] == REDATAM_AREA_ROSARIO)
    encabezado = filas[ini + 3]
    col = {"Mujer/Femenino": 2, "Varón/Masculino": 1}
    idx = {col[v]: j for j, v in enumerate(encabezado) if v in col}
    tabla: dict[tuple[int, int], int] = {}
    for f in filas[ini + 4:]:
        etiqueta = f[1]
        if isinstance(etiqueta, str) and etiqueta.strip() == "Total":
            break
        if isinstance(etiqueta, int):
            edad = etiqueta
        elif isinstance(etiqueta, str) and etiqueta.strip() == "edad":
            edad = 0  # REDATAM rotula la edad 0 como "edad"
        elif isinstance(etiqueta, str) and etiqueta.strip() == "valido hasta":
            edad = 110  # última categoría abierta del cuadro
        else:
            raise SystemExit(f"{xlsx}: fila inesperada {f}")
        for sexo, j in idx.items():
            v = f[j]
            tabla[(sexo, min(edad, 110))] = tabla.get((sexo, min(edad, 110)), 0) + (0 if v in ("-", None) else int(v))
    return tabla


def censo(particulares: Path, colectivas: Path) -> list[dict]:
    total: dict[tuple[int, int], int] = {}
    for xlsx in (particulares, colectivas):
        for k, v in _tabla_redatam(xlsx).items():
            total[k] = total.get(k, 0) + v
    return [{"sexo": s, "edad": e, "poblacion": total.get((s, e), 0), "geografia": "departamento Rosario"}
            for s in (1, 2) for e in range(0, 111)]


def _escribir_json(nombre: str, datos: dict) -> None:
    path = STATIC_DIR / nombre
    path.write_text(json.dumps(datos, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"escrito {path}")


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    a = sub.add_parser("altura"); a.add_argument("base", type=Path); a.add_argument("replicas", type=Path)
    v = sub.add_parser("vehiculo"); v.add_argument("hogares", type=Path); v.add_argument("replicas", type=Path)
    sub.add_parser("orientacion")
    c = sub.add_parser("censo"); c.add_argument("particulares", type=Path); c.add_argument("colectivas", type=Path)
    args = ap.parse_args(argv)

    if args.cmd == "altura":
        _escribir_json("params_altura.json", altura(args.base, args.replicas))
    elif args.cmd == "vehiculo":
        _escribir_json("params_vehiculo.json", vehiculo(args.hogares, args.replicas))
    elif args.cmd == "orientacion":
        _escribir_json("params_orientacion.json", orientacion())
    elif args.cmd == "censo":
        filas = censo(args.particulares, args.colectivas)
        path = STATIC_DIR / "censo2022_rosario_sexo_edad.csv"
        with path.open("w", encoding="utf-8", newline="") as f:
            w = csv.DictWriter(f, fieldnames=["sexo", "edad", "poblacion", "geografia"], lineterminator="\n")
            w.writeheader(); w.writerows(filas)
        print(f"escrito {path}: total {sum(r['poblacion'] for r in filas)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
