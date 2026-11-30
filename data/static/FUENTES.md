# Fuentes de los archivos estáticos

Fecha de consulta de todo lo que sigue: **2026-11-29**. Los archivos descargados se tratan como datos:
solo se leen con `pipeline/static_params.py`, nunca se ejecutan.

Las fuentes dinámicas (EPH, IPC y dólar) las baja `pipeline/build_data.py` en cada corrida mensual;
sus URL están al principio de ese script.

---

## `censo2022_rosario_sexo_edad.csv` — Censo 2022, sexo × edad simple

- **Fuente:** INDEC, Censo Nacional de Población, Hogares y Viviendas 2022, resultados definitivos,
  procesamiento online REDATAM: <https://redatam.indec.gob.ar/binarg/RpWebEngine.exe/Portal?BASE=CPV2022&lang=ESP>
- **Geografía:** **departamento Rosario** (código de área REDATAM `82084`). REDATAM online solo permite
  cortar por país, provincia, departamento, fracción y radio: no hay corte por municipio, así que se usa el
  departamento, como prevé la especificación. El departamento incluye al municipio de Rosario y a las
  localidades vecinas del departamento (Funes, Villa Gobernador Gálvez, Pérez, etc.).
- **Variables:** `PERSONA.SEXO` (sexo registrado al nacer) × `PERSONA.EDAD` (edad simple).
- **Columnas del CSV:** `sexo` (1 = varón, 2 = mujer, igual que `CH04` de la EPH), `edad` (0..110),
  `poblacion`, `geografia`.

### Pasos para reproducirlo

1. Abrir el portal REDATAM CPV2022 (URL de arriba) → "Viviendas particulares" → **Cruces → Población**
   (`RpWebStats.exe/CrossTab?BASE=CPV2022&ITEM=CRUZPOBPART&lang=ESP`).
2. Fila: **Edad**. Columna: **Sexo registrado al nacer**. Desagregación (área): **Departamento**.
   Selección: **Santa Fe**. Ejecutar y descargar el Excel (`.xlsx`) → `particulares.xlsx`.
3. Repetir en "Viviendas colectivas y población en situación de calle" → **Cruces → Población**
   (`ITEM=CRUZPOBCOL`) con las mismas opciones → `colectivas.xlsx`.
4. `python pipeline/static_params.py censo particulares.xlsx colectivas.xlsx`
   El script toma el bloque `AREA # 82084 Rosario` de cada archivo y suma ambas tablas.

Notas del cuadro exportado: REDATAM rotula la edad 0 como "edad" y agrega una última fila "valido hasta"
(2 personas en particulares), que se asigna a la edad 110. Ninguna de las dos afecta al rango 18-80.

### Total de referencia (criterio 5 de la #2)

| Componente (departamento Rosario) | Personas |
|---|---|
| Viviendas particulares (REDATAM) | 1.337.958 |
| Viviendas colectivas (REDATAM) | 10.494 |
| **Suma en el CSV** | **1.348.452** |
| Población en situación de calle (REDATAM, "No Aplica" en el universo de colectivas, sin sexo/edad en el cuadro) | 273 |
| **Total publicado por INDEC para el departamento Rosario** | **1.348.725** |

El total publicado (1.348.725 habitantes: 705.163 mujeres y 643.562 varones) es el de los resultados
definitivos del Censo 2022, informado por INDEC y citado en
<https://www.lacapital.com.ar/la-ciudad/segun-los-datos-definitivos-del-censo-el-departamento-rosario-tiene-1348725-habitantes-n10103043.html>;
coincide exactamente con particulares + colectivas + situación de calle en REDATAM. La suma del CSV
difiere en 273 personas (−0,02%), dentro del margen de ±0,5%.

---

## `params_altura.json` — ENFR 2018, altura medida

- **Fuente:** INDEC, 4ª Encuesta Nacional de Factores de Riesgo 2018.
  - Base usuario: <https://www.indec.gob.ar/ftp/cuadros/menusuperior/enfr/ENFR2018_baseusuario.zip>
  - Réplicas bootstrap: <https://www.indec.gob.ar/ftp/cuadros/menusuperior/enfr/base_replicas_enfr2018.zip>
- **Filtros:** `cod_provincia = 82` (Santa Fe), edad `bhch04` de 25 a 59, altura medida `bima07`
  entre 100 y 230 cm (sin dato = vacío), peso `wf2p > 0` (peso de la submuestra con mediciones físicas).
- **Cálculo:** media y desvío ponderados con `wf2p` por sexo (`bhch03`); `se_media` con las 200 réplicas
  `wf2p_rep1..200`: raíz del promedio de (media_réplica − media)².
- **Verificación de variables:** el diccionario de la ENFR no se pudo descargar en esta corrida (el FTP de
  INDEC devuelve una página HTML para los nombres probados). El significado se verificó con los datos:
  `bhch03` toma solo los valores 1 y 2, con altura media 171,7 cm para 1 y 158,7 cm para 2 (1 = varón,
  2 = mujer); `bhch04` va de 18 a 104 (edad en años); `wf2p` es positivo solo en los 16.577 registros con
  mediciones, y `bima07` está informado en 16.491 (114 a 201 cm). **Pendiente:** confirmar contra el
  diccionario oficial.
- **Resultado:** varones media 173,81 cm, desvío 7,92, se 0,711 (n = 302); mujeres media 160,23, desvío
  7,04, se 0,49 (n = 382).

Reproducir: `python pipeline/static_params.py altura ENFR2018_baseusuario.zip base_replicas_enfr2018.zip`

---

## `params_vehiculo.json` — ENGHo 2017-18 + parque automotor

### Tenencia de auto por quintil (método A, `engho_quintil`)

- **Fuente:** INDEC, Encuesta Nacional de Gastos de los Hogares 2017-2018.
  - Base de hogares: <https://www.indec.gob.ar/ftp/cuadros/menusuperior/engho/engho2018_hogares.zip>
  - Réplicas bootstrap: <https://www.indec.gob.ar/ftp/cuadros/menusuperior/engho/engho2018_replicas.zip>
  - Manual de uso (diccionario): <https://www.indec.gob.ar/ftp/cuadros/menusuperior/engho/engho2017_18_manual_uso_bases.pdf>
- **Variable:** `propauto` ("Hogar propietario de automóvil": 1 no propietario, 2 de 1 automóvil, 3 de 2 o
  más). Está en la **base de hogares**, no en `engho2018_equipamiento.zip` (el equipamiento solo trae
  artefactos del hogar, artículos 5411xx-5417xx). El diccionario habla de "automóvil"; no aclara si incluye
  camionetas.
- **Filtros y cálculo:** `region = 2` (Pampeana); proporción ponderada con `pondera` de hogares con
  `propauto ∈ {2,3}` por quintil regional de ingreso per cápita del hogar (`qinpch_r`); `se` con las réplicas
  `whog_rep*` (misma fórmula que la altura).
- **Resultado:** p_auto por quintil 1..5 = 0,301 / 0,399 / 0,524 / 0,609 / 0,702.

Reproducir: `python pipeline/static_params.py vehiculo engho2018_hogares.zip engho2018_replicas.zip`

### Año de modelo (`p_modelo`)

- **Fuente:** AFAC (Asociación de Fábricas Argentinas de Componentes) y Promotive, "Flota vehicular
  circulante en Argentina 2025", abril 2026, lámina 10 "Parque circulante por edad" (fuente DNRPA). Copia
  consultada: <https://autoblog.com.ar/wp-content/uploads/2026/04/AFAC_INFORME_FLOTACIRCULANTE_2025.pdf>
- **Tramos:**

  | Período | Vehículos | % | Acumulado "desde" |
  |---|---|---|---|
  | 2021-2025 | 2.185.022 | 13,84% | desde 2021: **13,84%** |
  | 2016-2020 | 2.997.087 | 18,99% | desde 2016: **32,83%** |
  | 2011-2015 | 3.708.069 | 23,49% | desde 2011: **56,32%** |
  | 2006-2010 | 2.566.959 | 16,26% | desde 2006: **72,58%** |
  | Hasta 2006 | 4.327.248 | 27,41% | — |
  | Total | 15.784.385 | | |

- Cada opción usa min/max = ±5 pp, recortado a [0, 1]. "cualquier" = 1 sin incertidumbre (solo pide tener auto).
- El informe agrupa en tramos de 5 años: por eso el filtro solo ofrece el año de inicio de cada tramo, sin
  interpolar años intermedios.
- Es la flota nacional completa (incluye comerciales livianos y pesados), no solo autos de Rosario.
- Los tramos están en `AFAC_TRAMOS` de `pipeline/static_params.py`.

---

## `params_orientacion.json` — Ipsos LGBT+ Pride 2023, Argentina

- **Fuente:** Ipsos, "LGBT+ Pride 2023 Global Survey", gráfico "Sexual Orientation By Country", p. 5:
  <https://www.ipsos.com/sites/default/files/ct/news/documents/2023-05/Ipsos%20LGBT%2B%20Pride%202023%20Global%20Survey%20Report%20-%20rev.pdf>
  Encuesta online (Global Advisor), 17-feb a 3-mar de 2023, ~500 adultos de 16 a 74 años en Argentina.
- **Cifras para Argentina:** lesbiana/gay/homosexual **2%**, bisexual **5%**, total LGB+ (incluye
  pansexual y asexual) **8%**.
- **Heterosexual:** Ipsos no publica el porcentaje heterosexual por país. Se usa el **complemento del total
  LGB+: 92%**. Ese valor incluye a quienes eligieron "prefiero no decir" o "no sé", así que es una cota
  alta. Esto se aparta del esquema de ejemplo (que asumía una cifra publicada) y está rotulado como
  supuesto.
- **Ipsos 2026:** el "Ipsos Pride Report 2026" (<https://www.ipsos.com/sites/default/files/ct/news/documents/2026-07/Ipsos%20Pride%20Report%202026_ESP.pdf>)
  no trae orientación sexual por país, así que se mantiene 2023.
- **Rangos:** heterosexual ±4 pp (88% – 96%); homosexual ±2 pp (0% – 4%); bisexual ±2 pp (3% – 7%).
- Sin datos por sexo: la misma proporción se aplica a varones y mujeres.

Reproducir: `python pipeline/static_params.py orientacion`
