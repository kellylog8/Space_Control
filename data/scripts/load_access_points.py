"""한강공원 나들목 CSV를 정리해서 PostGIS의 access_points 테이블에 넣는다.

실행 (저장소 맨 위 폴더에서, DB가 켜져 있어야 한다):
    python data/scripts/load_access_points.py

처리 순서
1. 원본 CSV(data/raw)를 읽어 검사·정리하고 data/processed/access_points.csv로 쓴다. 원본은 읽기만 한다.
2. GDAL(ogr2ogr, Docker 컨테이너)로 정리한 CSV를 임시 테이블 access_points_staging에 넣는다.
   이때 좌표계를 지정하고 점(Point) geometry를 만든다.
3. 한 트랜잭션 안에서 access_points를 비우고 임시 테이블 내용으로 다시 채운다.
   몇 번을 실행해도 결과가 같다(중복이 생기지 않는다).

Python 표준 라이브러리만 쓴다. GDAL과 psql은 Docker 컨테이너 안의 것을 쓴다.
"""

import csv
import os
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]  # 저장소 맨 위 폴더
RAW_CSV = ROOT / "data" / "raw" / "한강공원 접근시설(나들목) 현황.csv"
PROCESSED_CSV = ROOT / "data" / "processed" / "access_points.csv"
SERVER_ENV = ROOT / "server" / ".env"
SCHEMA_SQL = ROOT / "server" / "db" / "schema.sql"

# 원본 좌표의 좌표계. 원본 값은 WGS84 경위도(도 단위)다.
# 다른 자료가 TM 좌표(예: EPSG:5186)로 오면 이 값만 바꾸면 GDAL이 EPSG:4326으로 변환한다.
SOURCE_SRS = "EPSG:4326"
TARGET_SRS = "EPSG:4326"

# 좌표가 이 범위(서울 한강 주변) 밖이면 잘못된 값으로 본다. (위도, 경도)
LAT_RANGE = (37.40, 37.72)
LON_RANGE = (126.75, 127.20)

# 원본 컬럼(한글) → 정리한 CSV 컬럼(영문). DB 컬럼 이름과 같다.
COLUMNS = {
    "일련번호": "id",
    "시설명": "name",
    "공원명": "park",
    "구": "district",
    "지번주소": "address",
    "위치특징": "location_note",
    "현상태": "status",
    "이용기간": "usage_period",
    "기준일": "base_date",
}
REQUIRED = ["id", "name", "park", "district"]


def log(message: str) -> None:
    print(message, flush=True)


def clean_text(value: str) -> str:
    # "여의도동  83-6"처럼 공백이 겹치거나 끝에 공백이 붙은 값이 있어 하나로 정리한다.
    return " ".join(value.split())


def dms_to_decimal(value: float) -> float:
    """37.303031처럼 '도.분분초초xx'로 적힌 값을 십진수 도로 바꾼다. (37도 30분 30.31초 → 37.50842)"""
    digits = f"{value:.6f}"
    degrees, rest = digits.split(".")
    minutes, seconds = int(rest[:2]), int(rest[2:]) / 100
    return int(degrees) + minutes / 60 + seconds / 3600


def in_range(lat: float, lon: float) -> bool:
    return LAT_RANGE[0] <= lat <= LAT_RANGE[1] and LON_RANGE[0] <= lon <= LON_RANGE[1]


def read_and_clean() -> list[dict[str, str]]:
    # utf-8-sig: 원본이 BOM이 붙은 UTF-8이다. 그냥 utf-8로 읽으면 첫 컬럼 이름 앞에 '﻿'가 붙는다.
    # 한글 깨짐을 막기 위해 인코딩을 추측하지 않고 지정하고, 다른 인코딩이면 바로 멈춘다.
    try:
        with RAW_CSV.open(encoding="utf-8-sig", newline="") as f:
            raw_rows = list(csv.DictReader(f))
    except UnicodeDecodeError as err:
        sys.exit(f"원본 CSV가 UTF-8이 아닙니다. 인코딩(예: CP949)을 확인하세요: {err}")

    rows: list[dict[str, str]] = []
    seen_ids: set[str] = set()
    for raw in raw_rows:
        row = {new: clean_text(raw.get(old) or "") for old, new in COLUMNS.items()}
        label = f"{row['id']} {row['name']}"

        missing = [key for key in REQUIRED if not row[key]]
        if missing:
            log(f"  제외: {label} — 필수 값 없음 {missing}")
            continue
        if row["id"] in seen_ids:
            log(f"  제외: {label} — 일련번호 중복")
            continue

        # 원본은 좌표X에 위도, 좌표Y에 경도가 들어 있다. (GIS의 보통 관례인 X=경도와 반대)
        # 값이 37.x / 126~127.x라서 어느 쪽이 위도인지 분명하다. 여기서 이름을 바로잡아 둔다.
        try:
            lat, lon = float(raw["좌표X"]), float(raw["좌표Y"])
        except ValueError:
            log(f"  제외: {label} — 좌표가 숫자가 아님")
            continue

        if not in_range(lat, lon):
            # 범위를 벗어난 값 중 '도분초'를 십진수처럼 적은 경우가 있다(일련번호 10093).
            # 도분초로 다시 읽었을 때 범위 안에 들어오면 그 값을 쓰고, 아니면 제외한다.
            fixed_lat, fixed_lon = dms_to_decimal(lat), dms_to_decimal(lon)
            if in_range(fixed_lat, fixed_lon):
                log(
                    f"  보정: {label} — ({lat}, {lon})을 도분초로 읽어 "
                    f"({fixed_lat:.6f}, {fixed_lon:.6f})로 바꿈"
                )
                lat, lon = fixed_lat, fixed_lon
            else:
                log(f"  제외: {label} — 좌표가 서울 범위 밖 ({lat}, {lon})")
                continue

        row["latitude"], row["longitude"] = f"{lat:.8f}", f"{lon:.8f}"
        seen_ids.add(row["id"])
        rows.append(row)

    log(f"원본 {len(raw_rows)}행 → 적재 대상 {len(rows)}행")
    return rows


def write_processed(rows: list[dict[str, str]]) -> None:
    PROCESSED_CSV.parent.mkdir(parents=True, exist_ok=True)
    fieldnames = [*COLUMNS.values(), "longitude", "latitude"]
    # BOM 없는 UTF-8로 쓴다. GDAL CSV 드라이버는 UTF-8을 기본으로 읽는다.
    with PROCESSED_CSV.open("w", encoding="utf-8", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=fieldnames)
        writer.writeheader()
        writer.writerows(rows)
    log(f"정리한 CSV: {PROCESSED_CSV.relative_to(ROOT).as_posix()}")


def read_env(path: Path) -> dict[str, str]:
    if not path.exists():
        sys.exit("server/.env가 없습니다. server/.env.example을 복사해서 만드세요")
    env: dict[str, str] = {}
    for line in path.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if line and not line.startswith("#") and "=" in line:
            key, value = line.split("=", 1)
            env[key.strip()] = value.strip()
    return env


def run(args: list[str], *, stdin: str | None = None, env: dict[str, str] | None = None) -> str:
    # 출력을 UTF-8로 받는다. 지정하지 않으면 Windows에서는 CP949로 해석해 한글이 깨진다.
    result = subprocess.run(
        args, cwd=ROOT, input=stdin, env=env, capture_output=True, text=True, encoding="utf-8"
    )
    if result.returncode != 0:
        sys.exit(f"명령 실패: {' '.join(args[:6])} ...\n{result.stderr.strip()}")
    return result.stdout


def psql(db: dict[str, str], sql: str) -> str:
    # DB 컨테이너 안의 psql을 쓴다. 컨테이너 내부 접속이라 비밀번호를 넘기지 않아도 된다.
    # ON_ERROR_STOP: SQL 하나가 실패하면 나머지를 실행하지 않고 실패로 끝낸다.
    return run(
        ["docker", "compose", "exec", "-T", "db",
         "psql", "-v", "ON_ERROR_STOP=1", "-X", "-q", "-At",
         "-U", db["POSTGRES_USER"], "-d", db["POSTGRES_DB"]],
        stdin=sql,
    )


def load_with_gdal(db: dict[str, str]) -> None:
    # 비밀번호는 명령줄 인자에 넣지 않는다(프로세스 목록이나 로그에 보일 수 있다).
    # 'docker compose run -e PGPASSWORD'처럼 값 없이 쓰면 현재 프로세스의 환경변수를 넘긴다.
    env = {**os.environ, "PGPASSWORD": db["POSTGRES_PASSWORD"], "PGCLIENTENCODING": "UTF8"}
    connection = f"PG:host=db port=5432 dbname={db['POSTGRES_DB']} user={db['POSTGRES_USER']}"
    run(
        ["docker", "compose", "--profile", "tools", "run", "--rm", "-T",
         "-e", "PGPASSWORD", "-e", "PGCLIENTENCODING",
         "gdal", "ogr2ogr",
         "-f", "PostgreSQL", connection,
         "/data/processed/access_points.csv",
         "-nln", "access_points_staging",
         "-overwrite",  # 임시 테이블은 매번 새로 만든다.
         # CSV의 어느 컬럼이 X(경도)·Y(위도)인지 알려 주면 GDAL이 Point geometry를 만든다.
         "-oo", "X_POSSIBLE_NAMES=longitude",
         "-oo", "Y_POSSIBLE_NAMES=latitude",
         "-oo", "KEEP_GEOM_COLUMNS=NO",
         # -s_srs: 원본 좌표계, -t_srs: 저장할 좌표계. 둘이 다르면 GDAL이 좌표를 변환한다.
         "-s_srs", SOURCE_SRS,
         "-t_srs", TARGET_SRS,
         "-lco", "GEOMETRY_NAME=geom",
         "-nlt", "POINT"],
        env=env,
    )
    log("GDAL: access_points_staging에 적재함")


# 임시 테이블 → 실제 테이블. CSV에서 온 값은 모두 문자열이라 여기서 타입을 맞춘다.
MERGE_SQL = """
BEGIN;
-- 전체를 지우고 다시 넣는다. 원본이 '현재 현황' 자료라서, 원본에서 사라진 나들목도 DB에서 지워져야 한다.
-- 같은 트랜잭션 안이라 다른 접속자는 비어 있는 중간 상태를 보지 않는다.
DELETE FROM access_points;
INSERT INTO access_points
  (id, name, park, district, address, location_note, status, usage_period, base_date, geom)
SELECT
  id::integer, name, park, district,
  NULLIF(address, ''), NULLIF(location_note, ''), NULLIF(status, ''), NULLIF(usage_period, ''),
  NULLIF(base_date, '')::date,
  geom::geography  -- GDAL은 geometry로 만든다. 미터 단위 거리 계산을 위해 geography로 바꾼다.
FROM access_points_staging;
DROP TABLE access_points_staging;
COMMIT;
"""

CHECK_SQL = """
SELECT count(*) FROM access_points;
SELECT id || ' ' || name || ' (' || round(ST_Y(geom::geometry)::numeric, 5) || ', '
       || round(ST_X(geom::geometry)::numeric, 5) || ')'
FROM access_points WHERE id IN (9761, 10093) ORDER BY id;
"""


def main() -> None:
    # 콘솔이 CP949여도 한글 로그가 깨지지 않게 한다.
    sys.stdout.reconfigure(encoding="utf-8")

    db = read_env(SERVER_ENV)
    rows = read_and_clean()
    write_processed(rows)

    # 이미 만들어진 DB 볼륨에는 새 테이블이 없을 수 있다. schema.sql은 IF NOT EXISTS라 다시 실행해도 안전하다.
    psql(db, SCHEMA_SQL.read_text(encoding="utf-8"))
    load_with_gdal(db)
    psql(db, MERGE_SQL)

    count, *samples = psql(db, CHECK_SQL).splitlines()
    log(f"access_points: {count}행")
    for sample in samples:
        log(f"  확인: {sample}  (위도, 경도)")
    if int(count) != len(rows):
        sys.exit(f"적재 건수가 다릅니다: CSV {len(rows)}행, DB {count}행")


if __name__ == "__main__":
    main()
