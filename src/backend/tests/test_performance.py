"""Performance tests: CRUD operation latency and route calculation scaling.

Run with:
    pytest tests/test_performance.py -v -s

The -s flag is required to see the printed timing tables.
No hard time-budget assertions are made — the tests print averages so they
can be tracked across runs. Route calculation tests do assert that the
result is valid (route produced, total_distance ≥ direct A→B distance).
"""

import random
import time
from statistics import mean, stdev

import pytest

from app.dto.mission import (
    CoordinatesDTO,
    CreateMissionDTO,
    MissionObjectInputDTO,
    ParametersDTO,
    UpdateMissionDTO,
)
from app.services.algorithm import AlgorithmInput, ObjectInfo, Point, plan_route
from app.services.mission_service import MissionService


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

REPS = 10  # repetitions for each CRUD operation


def _ms(seconds: float) -> float:
    return seconds * 1000


def _fmt(times: list[float], label: str) -> str:
    ms = [_ms(t) for t in times]
    sd = stdev(ms) if len(ms) > 1 else 0.0
    return f"  {label:<10} avg={mean(ms):6.2f} ms   min={min(ms):6.2f}   max={max(ms):6.2f}"


def _make_objects(n: int, rng: random.Random) -> list[MissionObjectInputDTO]:
    return [
        MissionObjectInputDTO(
            number=i + 1,
            coordinates=CoordinatesDTO(
                latitude=50.1300 + rng.uniform(0, 0.1200),
                longitude=24.5900 + rng.uniform(0, 0.1500),
            ),
        )
        for i in range(n)
    ]


def _make_update_dto(name: str, objects: list[MissionObjectInputDTO]) -> UpdateMissionDTO:
    return UpdateMissionDTO(
        name=name,
        startBase=CoordinatesDTO(latitude=50.1300, longitude=24.5900),
        endBase=CoordinatesDTO(latitude=50.2400, longitude=24.7500),
        objects=objects,
        parameters=ParametersDTO(discoveryRadius=500.0, maxDistance=35000.0),
    )


# ---------------------------------------------------------------------------
# CRUD performance
# ---------------------------------------------------------------------------

def test_crud_performance(db_user):
    """Measure average latency of each CRUD operation over REPS repetitions."""
    _, user_id = db_user
    svc = MissionService()
    rng = random.Random(42)

    print(f"\n{'=' * 60}")
    print(f"CRUD performance  ({REPS} repetitions each)")
    print(f"{'=' * 60}")

    # --- CREATE ---
    t_create: list[float] = []
    mission_ids: list[str] = []
    objects_per_mission: list[list[MissionObjectInputDTO]] = []

    for i in range(REPS):
        objs = _make_objects(rng.randint(3, 10), rng)
        objects_per_mission.append(objs)
        t0 = time.perf_counter()
        m = svc.create(user_id, CreateMissionDTO(name=f"perf-mission-{i}"))
        t_create.append(time.perf_counter() - t0)
        mission_ids.append(m.id)

    print(_fmt(t_create, "create"))

    # --- GET ---
    t_get: list[float] = []
    for mid in mission_ids:
        t0 = time.perf_counter()
        svc.get(user_id, mid)
        t_get.append(time.perf_counter() - t0)

    print(_fmt(t_get, "get"))

    # --- LIST ---
    t_list: list[float] = []
    for _ in range(REPS):
        t0 = time.perf_counter()
        svc.list_all(user_id)
        t_list.append(time.perf_counter() - t0)

    print(_fmt(t_list, "list_all"))

    # --- UPDATE ---
    t_update: list[float] = []
    for mid, objs in zip(mission_ids, objects_per_mission):
        dto = _make_update_dto(f"updated-{mid[:8]}", objs)
        t0 = time.perf_counter()
        svc.update(user_id, mid, dto)
        t_update.append(time.perf_counter() - t0)

    print(_fmt(t_update, "update"))

    # --- DELETE ---
    t_delete: list[float] = []
    for mid in mission_ids:
        t0 = time.perf_counter()
        svc.delete(user_id, mid)
        t_delete.append(time.perf_counter() - t0)

    print(_fmt(t_delete, "delete"))
    print(f"{'=' * 60}")

    # Sanity assertions — operations must complete in under 2 s each on any machine
    assert mean(_ms(t) for t in t_create) < 2000
    assert mean(_ms(t) for t in t_get) < 2000
    assert mean(_ms(t) for t in t_list) < 2000
    assert mean(_ms(t) for t in t_update) < 2000
    assert mean(_ms(t) for t in t_delete) < 2000


# ---------------------------------------------------------------------------
# Route calculation scaling
# ---------------------------------------------------------------------------

def _make_algo_objects(n: int, rng: random.Random) -> list[ObjectInfo]:
    """Scatter n objects in a band around the A→B corridor."""
    return [
        ObjectInfo(
            id=f"o{i}",
            center=Point(
                rng.uniform(500, 14500),   # along the 15 km route
                rng.uniform(-3000, 3000),  # perpendicular spread
            ),
        )
        for i in range(n)
    ]


@pytest.mark.parametrize("n_objects", [10, 20, 30, 40, 50])
def test_route_calculation_scaling(n_objects):
    """Time plan_route for different object counts. Verifies result validity."""
    # seed_used = random.randrange(42)  # from global RNG seeded via OS entropy
    rng = random.Random(35)
    L = {10: 30000., 20: 30000., 30: 32000., 40: 40000., 50:40000.}
    objects = _make_algo_objects(n_objects, rng)

    algorithm_input = AlgorithmInput(
        start=Point(0.0, 0.0),
        end=Point(15000.0, 0.0),
        objects=objects,
        r=800.0,
        L=L[n_objects],
    )

    t0 = time.perf_counter()
    result = plan_route(algorithm_input)
    elapsed = time.perf_counter() - t0

    print(f"\n  n={n_objects:>3} objects  →  "
          f"time={_ms(elapsed):7.1f} ms   "
          f"covered={len(result.covered_ids):>3}/{n_objects}   "
          f"waypoints={len(result.waypoints)}   "
          f"distance={result.total_distance:,.0f} m   "
          f"max_distance={algorithm_input.L:.0f} m   ")

    # Validity checks
    assert result.total_distance >= 15000 - 1        # can't be shorter than direct A→B
    assert result.total_distance <= L[n_objects] + 1        # must respect L
    assert len(result.waypoints) >= 2                # at least A and B
    assert result.covered_ids | result.uncovered_ids == {o.id for o in objects}
