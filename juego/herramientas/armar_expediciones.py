# Arma juego/datos/expediciones.js con datos reales y públicos de NOAA. El juego no lo necesita para
# funcionar: sirve para agregar expediciones nuevas.
#   pip install numpy scipy h5py eccodes
#   python3 armar_expediciones.py
# - Pronóstico: modelo GFS, tal como salió horas ANTES de las tormentas (noaa-gfs-bdp-pds, desde 2021).
# - Rayos: sensor GLM de los satélites GOES (noaa-goes16 / noaa-goes19). Solo cubre América.
import hashlib, io, json, os, re, tempfile, time, urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from pathlib import Path
import eccodes, h5py, numpy as np
from scipy.ndimage import gaussian_filter, maximum_filter

AQUI = Path(__file__).resolve().parent
CACHE = Path(os.environ.get("CACHE_EXPEDICIONES", Path(tempfile.gettempdir()) / "expediciones")); CACHE.mkdir(parents=True, exist_ok=True)
HORAS = 4

# id: nombre, dificultad, satélite, pronóstico hecho a las (UTC), empieza a las (UTC), diferencia con la hora local, límites lat/lon, paisaje
CASOS = {
  "florida": ("Tormentas de la tarde en Florida", 1, "goes16", "2024-07-12 12", "2024-07-12 17", -4, (25.5, 30, -83, -79.8), "verde"),
  "santafe": ("Verano en Santa Fe y Córdoba", 1, "goes19", "2026-01-15 12", "2026-01-15 19", -3, (-35, -29, -66, -59), "pampa"),
  "alberta": ("Canada Day en Alberta", 2, "goes16", "2023-07-01 12", "2023-07-01 18", -6, (49.5, 54, -116, -110), "trigo"),
  "sierras": ("Las tormentas de las sierras de Córdoba", 2, "goes19", "2025-11-29 12", "2025-11-29 20", -3, (-35, -29, -66, -59), "pampa"),
  "oklahoma": ("Primavera en Oklahoma", 3, "goes16", "2024-04-30 12", "2024-04-30 21", -5, (32.5, 37.5, -101, -95.5), "trigo"),
}
VARIABLES = ["CAPE:surface", "CIN:surface", "DPT:2 m above ground", "TMP:2 m above ground", "PRATE:surface"] + \
  [f"{c}:{n}" for c in ("UGRD", "VGRD") for n in ("10 m above ground", "850 mb", "700 mb", "500 mb")]


def bajar(url, rango=None):
    f = CACHE / hashlib.md5((url + str(rango)).encode()).hexdigest()
    if f.exists(): return f.read_bytes()
    for intento in range(4):
        try:
            r = urllib.request.Request(url, headers={"Range": "bytes=%s-%s" % rango} if rango else {})
            b = urllib.request.urlopen(r, timeout=60).read(); f.write_bytes(b); return b
        except Exception:
            if intento == 3: raise
            time.sleep(1 + intento)


def gfs(cuando, hora):
    base = f"https://noaa-gfs-bdp-pds.s3.amazonaws.com/gfs.{cuando:%Y%m%d}/{cuando:%H}/atmos/gfs.t{cuando:%H}z.pgrb2.0p25.f{hora:03d}"
    indice = [l.split(":") for l in bajar(base + ".idx").decode().splitlines() if l]
    campos = {}
    for i, l in enumerate(indice):
        clave = l[3] + ":" + l[4]
        if clave in VARIABLES and clave not in campos:
            fin = int(indice[i + 1][1]) - 1 if i + 1 < len(indice) else ""
            h = eccodes.codes_new_from_message(bajar(base, (l[1], fin)))
            campos[clave] = eccodes.codes_get_values(h).reshape(721, 1440); eccodes.codes_release(h)
    return campos


def rayos(sat, inicio, b):
    claves = []
    for h in range(HORAS):
        t = inicio + timedelta(hours=h)
        x = bajar(f"https://noaa-{sat}.s3.amazonaws.com/?list-type=2&prefix=GLM-L2-LCFA/{t:%Y/%j/%H}/").decode()
        claves += re.findall(r"<Key>([^<]+)</Key>", x)
    def leer(k):
        t = datetime.strptime(re.search(r"_s(\d{13})", k)[1], "%Y%j%H%M%S").replace(tzinfo=timezone.utc)
        with h5py.File(io.BytesIO(bajar(f"https://noaa-{sat}.s3.amazonaws.com/{k}")), "r") as f:
            la, lo = f["flash_lat"][:], f["flash_lon"][:]
        q = (la > b[0]) & (la < b[1]) & (lo > b[2]) & (lo < b[3]); n = q.sum()
        return np.c_[(t - inicio).total_seconds() + 20 * np.arange(n) / max(1, n), la[q], lo[q]]
    with ThreadPoolExecutor(24) as ex: return np.vstack(list(ex.map(leer, claves)))


def km(a, b, c, d):  # distancia aproximada, buena para menos de 500 km
    return np.hypot((np.asarray(c) - a) * 111.2, (np.asarray(d) - b) * 111.2 * np.cos(np.radians(a)))


# Junta los rayos cercanos en "celdas" y las sigue cada 5 minutos
def celdas(F, b):
    activas, todas = [], []
    for m in range(0, HORAS * 60 + 1, 5):
        G = F[abs(F[:, 0] / 60 - m) <= 5]
        H, ys, xs = np.histogram2d(G[:, 1], G[:, 2], bins=(np.arange(b[0], b[1] + .05, .05), np.arange(b[2], b[3] + .05, .05)))
        S = gaussian_filter(H, 1.6)
        picos = np.argwhere((S == maximum_filter(S, 7)) & (S > .12))
        nuevas = []
        if len(picos):
            P = np.c_[ys[picos[:, 0]] + .025, xs[picos[:, 1]] + .025]
            D = np.array([km(p[0], p[1], G[:, 1], G[:, 2]) for p in P])
            de = D.argmin(0)
            for i in range(len(P)):
                q = (de == i) & (D[i] < 22)
                if q.sum() >= 4:
                    la, lo = G[q, 1].mean(), G[q, 2].mean()
                    nuevas.append([m, la, lo, int(q.sum()), float(np.clip(np.sqrt(np.mean(km(la, lo, G[q, 1], G[q, 2]) ** 2)) * 1.3, 4, 16))])
        libres, siguen = list(nuevas), []
        for t in sorted(activas, key=lambda t: -t[-1][3]):
            if not libres: break
            u = t[-1]; dd = [km(u[1], u[2], n[1], n[2]) for n in libres]; j = int(np.argmin(dd))
            if dd[j] < 16: t.append(libres.pop(j)); siguen.append(t)
        for n in libres: t = [n]; todas.append(t); siguen.append(t)
        activas = siguen
    r = []
    for t in todas:
        if len(t) < 5: continue
        A = np.array(t)
        for c in (1, 2, 4):  # suaviza el recorrido
            v = np.pad(A[:, c], 2, mode="edge"); A[:, c] = np.convolve(v, np.ones(5) / 5, "valid")
        r.append([[int(x[0]), round(x[1], 3), round(x[2], 3), int(x[3]), round(x[4], 1)] for x in A])
    return r


def armar(id, ciudades):
    nombre, dif, sat, corrida, inicio, zona, b, paisaje = CASOS[id]
    corrida, inicio = [datetime.strptime(x, "%Y-%m-%d %H").replace(tzinfo=timezone.utc) for x in (corrida, inicio)]
    f0 = int((inicio - corrida).total_seconds() / 3600)
    with ThreadPoolExecutor(4) as ex: g = list(ex.map(lambda k: gfs(corrida, f0 + k), range(HORAS + 3)))
    F = rayos(sat, inicio, b)
    j0, j1 = int((90 - b[1]) * 4), int((90 - b[0]) * 4) + 1; i0, i1 = int((b[2] % 360) * 4), int((b[3] % 360) * 4) + 1
    C = {k: np.array([x[k][j0:j1, i0:i1] for x in g]) for k in VARIABLES}
    lats, lons = 90 - np.arange(j0, j1) / 4, np.arange(i0, i1) / 4 - 360
    def viento(n):
        u, v = C["UGRD:" + n], C["VGRD:" + n]
        return np.hypot(u, v) * 3.6, (np.degrees(np.arctan2(-u, -v)) + 360) % 360
    H = {"cape": C["CAPE:surface"], "convective_inhibition": -C["CIN:surface"], "dew_point_2m": C["DPT:2 m above ground"] - 273.15,
         "temperature_2m": C["TMP:2 m above ground"] - 273.15, "precipitation": C["PRATE:surface"] * 3600}
    for n, s in (("10 m above ground", "10m"), ("850 mb", "850hPa"), ("700 mb", "700hPa"), ("500 mb", "500hPa")):
        H["wind_speed_" + s], H["wind_direction_" + s] = viento(n)
    cizalla = np.hypot(C["UGRD:500 mb"] - C["UGRD:10 m above ground"], C["VGRD:500 mb"] - C["VGRD:10 m above ground"])
    lim = lambda v, x, y: np.clip((v - x) / (y - x), 0, 1)
    lluvia = np.maximum.reduce([H["precipitation"][k:k + HORAS] for k in range(3)])
    disp = lim(lluvia, 0, 1)
    # El mismo puntaje que Caza.puntaje, de día
    P = 10 * np.minimum(1, np.sqrt(H["cape"][:HORAS] / 4000)) * (.35 + .3 * lim(cizalla[:HORAS], 5, 20) + .35 * disp) \
        * np.maximum(1 - .7 * lim(H["convective_inhibition"][:HORAS], 50, 200), disp) * (.6 + .4 * lim(H["dew_point_2m"][:HORAS], 5, 16))
    P = P.max(0)
    cel = celdas(F, b)
    # Zonas para elegir: pueblos de verdad, algunos con tormentas y otros no
    cand = []
    for c in ciudades:
        la, lo = c[3], c[4]
        if not (b[0] + .5 < la < b[1] - .5 and b[2] + .5 < lo < b[3] - .5): continue
        j, i = int(round((lats[0] - la) * 4)), int(round((lo - lons[0]) * 4))
        cerca = [(p[0], p[3]) for t in cel for p in t if p[0] <= HORAS * 60 - 90 and km(la, lo, p[1], p[2]) < 55]
        real = sum(n for _, n in cerca)
        cand.append(dict(n=c[0], r=c[2] or c[1], la=la, lo=lo, j=j, i=i, p=float(P[j, i]), real=real, cape=float(H["cape"][:HORAS, j, i].max()),
                         m=min((m for m, _ in cerca), default=45)))
    elegidas = []
    def sumar(orden, cumple, cuantas):
        k = 0
        for z in sorted(cand, key=orden):
            if k < cuantas and cumple(z) and all(km(z["la"], z["lo"], e["la"], e["lo"]) > 75 for e in elegidas): elegidas.append(z); k += 1
    sumar(lambda z: -z["real"] * (1 + z["p"]), lambda z: z["real"] > 40, 3)
    sumar(lambda z: -z["p"], lambda z: z["real"] < 15, 2)
    sumar(lambda z: -z["cape"], lambda z: z["real"] < 15, 1)
    sumar(lambda z: z["p"], lambda z: z["real"] == 0, 1)
    elegidas = elegidas[:6]; elegidas.sort(key=lambda z: z["n"])
    print(id, len(F), "rayos,", len(cel), "celdas:", [(z["n"], round(z["p"], 1), z["real"], z["m"]) for z in elegidas], flush=True)
    t0 = int(inicio.timestamp()); zonas = []
    for z in elegidas:
        h = {k: [round(float(x), 1) for x in v[:, z["j"], z["i"]]] for k, v in H.items()}
        h["time"] = [t0 + 3600 * k for k in range(HORAS + 3)]; h["lat"], h["lon"] = z["la"], z["lo"]
        zonas.append(dict(nombre=z["n"], region=z["r"], lat=z["la"], lon=z["lo"], sale=int(max(0, min(z["m"] - 10, 120)) // 5 * 5), h=h))
    # Solo rayos cercanos a alguna zona, y no más de 6000
    q = np.any([km(z["la"], z["lo"], F[:, 1], F[:, 2]) < 110 for z in elegidas], 0); R = F[q]
    visto = len(R); R = R[np.sort(np.random.default_rng(7).permutation(len(R))[:6000])]
    planos = []; ant = 0
    for s, la, lo in R: planos += [int(s) - ant, round((la - b[0]) * 100), round((lo - b[2]) * 100)]; ant = int(s)
    # las 7 horas seguidas, fila por fila
    capa = lambda a, d=0: [round(float(x), d) if d else int(round(float(x))) for x in a.ravel()]
    return dict(id=id, nombre=nombre, dificultad=dif, inicio=t0, pronostico=int(corrida.timestamp()), horaLocal=zona, horas=HORAS, limites=b, paisaje=paisaje,
        satelite=sat.upper().replace("GOES", "GOES-"), rayosVistos=len(F), parteRayos=round(len(R) / max(1, visto), 3), zonas=zonas, celdas=cel, rayos=planos,
        grilla=dict(filas=len(lats), columnas=len(lons), norte=float(lats[0]), oeste=float(lons[0]), paso=.25,
            cape=capa(H["cape"]), cizalla=capa(cizalla), tapa=capa(H["convective_inhibition"]), rocio=capa(H["dew_point_2m"]), lluvia=capa(H["precipitation"], 1)))


if __name__ == "__main__":
    geo = (AQUI.parents[1] / "datos/geografia.js").read_text(encoding="utf-8").replace("CRrdoba", "Córdoba")
    ciudades = json.JSONDecoder().raw_decode(geo[geo.index('"ciudades":') + 11:])[0]
    ciudades.sort(key=lambda c: -c[5])
    salida = [armar(id, ciudades) for id in CASOS]
    (AQUI.parent / "datos/expediciones.js").write_text(encoding="utf-8", data=
        "// Expediciones reales. Lo arma herramientas/armar_expediciones.py: no hace falta tocar este archivo.\n"
        "// Pronóstico GFS y rayos GOES-R GLM: NOAA, datos de uso público.\nwindow.EXPEDICIONES=" + json.dumps(salida, ensure_ascii=False, separators=(",", ":")) + ";\n")
