"""UAV Route Planning Algorithm.

Implements the route optimization algorithm as described in instructions.md.
All geometric calculations happen in internal meters coordinate system.

Performance:
- dist_point_to_segment, route_length, compute_covered_set → C native library
- nearest_point_on_segment, geometric_shift, remove_redundant → NumPy accelerated
"""

from __future__ import annotations

import ctypes
import math
import platform
from dataclasses import dataclass
from pathlib import Path

import numpy as np


# Floating point tolerance for geometric comparisons (meters)
EPS = 1e-6


# ---------------------------------------------------------------------------
# Native C library loading
# ---------------------------------------------------------------------------

_LIB_DIR = Path(__file__).parent
_LIB_EXT = ".dylib" if platform.system() == "Darwin" else ".so"
_lib = ctypes.CDLL(str(_LIB_DIR / f"uav_native{_LIB_EXT}"))

# dist_point_to_segment(px, py, ax, ay, bx, by) -> double
_lib.dist_point_to_segment.restype = ctypes.c_double
_lib.dist_point_to_segment.argtypes = [
    ctypes.c_double, ctypes.c_double,
    ctypes.c_double, ctypes.c_double,
    ctypes.c_double, ctypes.c_double,
]

# route_length(route_xy, n_points) -> double
_lib.route_length.restype = ctypes.c_double
_lib.route_length.argtypes = [
    ctypes.POINTER(ctypes.c_double),
    ctypes.c_int,
]

# compute_covered_set(route_xy, n_route, objects_xy, n_objects, r, out_covered) -> int
_lib.compute_covered_set.restype = ctypes.c_int
_lib.compute_covered_set.argtypes = [
    ctypes.POINTER(ctypes.c_double),
    ctypes.c_int,
    ctypes.POINTER(ctypes.c_double),
    ctypes.c_int,
    ctypes.c_double,
    ctypes.POINTER(ctypes.c_int),
]


# ---------------------------------------------------------------------------
# Data structures
# ---------------------------------------------------------------------------

@dataclass
class Point:
    x: float
    y: float

    def dist_to(self, other: Point) -> float:
        dx = self.x - other.x
        dy = self.y - other.y
        return math.sqrt(dx * dx + dy * dy)

    def copy(self) -> Point:
        return Point(self.x, self.y)


@dataclass
class ObjectInfo:
    """An object on the map."""
    id: str
    center: Point  # internal meters


@dataclass
class AlgorithmInput:
    start: Point  # base A in internal meters
    end: Point  # base B in internal meters
    objects: list[ObjectInfo]
    r: float  # discovery radius in meters
    L: float  # max flight distance in meters


@dataclass
class WaypointInfo:
    """A waypoint in the optimized route."""
    point: Point
    primary_object: ObjectInfo | None  # None for A and B


@dataclass
class AlgorithmResult:
    waypoints: list[Point]  # ordered [A, w1, ..., wk, B]
    covered_ids: set[str]
    uncovered_ids: set[str]
    total_distance: float


# ---------------------------------------------------------------------------
# Coordinate conversion
# ---------------------------------------------------------------------------

@dataclass
class CoordConverter:
    lat_ref: float
    lon_ref: float
    min_x: float = 0.0
    min_y: float = 0.0

    @staticmethod
    def from_inputs(a_lat: float, a_lon: float,
                    all_lats: list[float], all_lons: list[float]) -> CoordConverter:
        conv = CoordConverter(lat_ref=a_lat, lon_ref=a_lon)
        xs = [(lon - conv.lon_ref) * 111320 * math.cos(math.radians(conv.lat_ref)) for lon in all_lons]
        ys = [(lat - conv.lat_ref) * 110540 for lat in all_lats]
        conv.min_x = min(xs)
        conv.min_y = min(ys)
        return conv

    def to_internal(self, lat: float, lon: float) -> Point:
        x = (lon - self.lon_ref) * 111320 * math.cos(math.radians(self.lat_ref)) - self.min_x
        y = (lat - self.lat_ref) * 110540 - self.min_y
        return Point(x, y)

    def to_latlon(self, p: Point) -> tuple[float, float]:
        lon = self.lon_ref + (p.x + self.min_x) / (111320 * math.cos(math.radians(self.lat_ref)))
        lat = self.lat_ref + (p.y + self.min_y) / 110540
        return lat, lon


# ---------------------------------------------------------------------------
# Geometric primitives — C native
# ---------------------------------------------------------------------------

def dist_point_to_segment(p: Point, seg_a: Point, seg_b: Point) -> float:
    """Distance from point P to segment SegA-SegB. (C native)"""
    return _lib.dist_point_to_segment(p.x, p.y, seg_a.x, seg_a.y, seg_b.x, seg_b.y)


def route_length(route: list[Point]) -> float:
    """Total route length. (C native)"""
    n = len(route)
    if n < 2:
        return 0.0
    arr = np.empty(n * 2, dtype=np.float64)
    for i, pt in enumerate(route):
        arr[i * 2] = pt.x
        arr[i * 2 + 1] = pt.y
    return _lib.route_length(
        arr.ctypes.data_as(ctypes.POINTER(ctypes.c_double)),
        ctypes.c_int(n),
    )


def compute_covered_set(route: list[Point], objects: list[ObjectInfo], r: float) -> set[str]:
    """Compute set of object IDs covered by route. (C native)"""
    n_route = len(route)
    n_obj = len(objects)
    if n_route < 2 or n_obj == 0:
        return set()

    # Pack route into flat array
    route_arr = np.empty(n_route * 2, dtype=np.float64)
    for i, pt in enumerate(route):
        route_arr[i * 2] = pt.x
        route_arr[i * 2 + 1] = pt.y

    # Pack objects into flat array
    obj_arr = np.empty(n_obj * 2, dtype=np.float64)
    for i, obj in enumerate(objects):
        obj_arr[i * 2] = obj.center.x
        obj_arr[i * 2 + 1] = obj.center.y

    # Output buffer
    out = np.zeros(n_obj, dtype=np.int32)

    _lib.compute_covered_set(
        route_arr.ctypes.data_as(ctypes.POINTER(ctypes.c_double)),
        ctypes.c_int(n_route),
        obj_arr.ctypes.data_as(ctypes.POINTER(ctypes.c_double)),
        ctypes.c_int(n_obj),
        ctypes.c_double(r),
        out.ctypes.data_as(ctypes.POINTER(ctypes.c_int)),
    )

    # Convert mask to set of IDs
    return {objects[i].id for i in range(n_obj) if out[i]}


# ---------------------------------------------------------------------------
# Geometric primitives — NumPy accelerated
# ---------------------------------------------------------------------------

def nearest_point_on_segment(p: Point, seg_a: Point, seg_b: Point) -> Point:
    """Nearest point on segment SegA-SegB to point P. (NumPy)"""
    a = np.array([seg_a.x, seg_a.y])
    b = np.array([seg_b.x, seg_b.y])
    pt = np.array([p.x, p.y])

    ab = b - a
    dot_ab = float(np.dot(ab, ab))
    if dot_ab < 1e-12:
        return seg_a.copy()
    t = float(np.clip(np.dot(pt - a, ab) / dot_ab, 0.0, 1.0))
    closest = a + t * ab
    return Point(float(closest[0]), float(closest[1]))


# ---------------------------------------------------------------------------
# Step 2 — Greedy Route Construction
# ---------------------------------------------------------------------------

def greedy_construction(inp: AlgorithmInput) -> tuple[list[ObjectInfo], list[Point]]:
    """Build initial order + route by greedily inserting objects."""
    order: list[ObjectInfo] = []
    route: list[Point] = [inp.start.copy(), inp.end.copy()]

    while True:
        covered_set = compute_covered_set(route, inp.objects, inp.r)
        candidates = [obj for obj in inp.objects if obj.id not in covered_set]
        if not candidates:
            break

        best_score = -1.0
        best_obj: ObjectInfo | None = None
        best_pos: int | None = None
        best_new_covered: set[str] = set()

        for obj in candidates:
            for p in range(1, len(route)):
                # Length increase
                d_prev_obj = route[p - 1].dist_to(obj.center)
                d_obj_next = obj.center.dist_to(route[p])
                d_prev_next = route[p - 1].dist_to(route[p])
                length_increase = d_prev_obj + d_obj_next - d_prev_next

                # New coverage
                temp_route = route[:p] + [obj.center] + route[p:]
                new_covered = compute_covered_set(temp_route, inp.objects, inp.r) - covered_set

                if not new_covered:
                    continue

                if length_increase < 0.001:
                    score = len(new_covered) * 1_000_000.0
                else:
                    score = len(new_covered) / length_increase

                if score > best_score:
                    best_score = score
                    best_obj = obj
                    best_pos = p
                    best_new_covered = new_covered

        if best_obj is None:
            break

        route.insert(best_pos, best_obj.center.copy())
        order.append(best_obj)

        free_objs = sorted(
            [o for o in inp.objects if o.id in best_new_covered and o.id != best_obj.id],
            key=lambda o: best_obj.center.dist_to(o.center),
        )
        n_free = len(free_objs)
        if n_free:
            c = round(math.sqrt(n_free))
            squares = [i * i for i in range(1, c + 1)]
            seen_idx: set[int] = set()
            for sq in squares:
                idx = min(sq - 1, n_free - 1)
                if idx not in seen_idx:
                    seen_idx.add(idx)
                    extra = free_objs[idx]
                    route.insert(best_pos + len(seen_idx), extra.center.copy())
                    order.append(extra)

    return order, route


# ---------------------------------------------------------------------------
# Step 3 — 2-opt Local Search
# ---------------------------------------------------------------------------

def two_opt(inp: AlgorithmInput, order: list[ObjectInfo]) -> list[ObjectInfo]:
    """Apply 2-opt with first-improvement to reorder objects.

    For each pair (i, j) reverses the sub-sequence order[i..j] and accepts
    the change if it shortens the route without losing coverage.
    """
    if len(order) < 2:
        return order

    current_route = build_and_optimize(inp, order)
    current_length = route_length(current_route)
    current_covered = compute_covered_set(current_route, inp.objects, inp.r)

    improved = True
    while improved:
        improved = False
        n = len(order)
        for i in range(n - 1):
            for j in range(i + 1, n):
                variant = order[:i] + order[i:j + 1][::-1] + order[j + 1:]
                v_route = build_and_optimize(inp, variant)
                v_length = route_length(v_route)
                v_covered = compute_covered_set(v_route, inp.objects, inp.r)

                if len(v_covered) >= len(current_covered) and v_length < current_length - 0.01:
                    order = variant
                    current_route = v_route
                    current_length = v_length
                    current_covered = v_covered
                    improved = True
                    break  # first improvement — restart
            if improved:
                break

    return order


# ---------------------------------------------------------------------------
# Step 4 — Geometric Shift (NumPy accelerated)
# ---------------------------------------------------------------------------

@dataclass
class _WP:
    """Internal waypoint with object association."""
    point: Point
    obj: ObjectInfo | None  # None for A and B


def geometric_shift(inp: AlgorithmInput, order: list[ObjectInfo]) -> tuple[list[Point], list[ObjectInfo | None]]:
    """Shift waypoints from object centers to circle boundaries. (NumPy accelerated)
    Returns (route_points, associated_objects_per_point).
    """
    # Build route: A + object centers + B
    wps: list[_WP] = [_WP(inp.start.copy(), None)]
    for obj in order:
        wps.append(_WP(obj.center.copy(), obj))
    wps.append(_WP(inp.end.copy(), None))

    i = 1
    while i < len(wps) - 1:
        wp = wps[i]
        cj = np.array([wp.obj.center.x, wp.obj.center.y])
        prev = np.array([wps[i - 1].point.x, wps[i - 1].point.y])
        nxt = np.array([wps[i + 1].point.x, wps[i + 1].point.y])

        # Nearest point on segment prev→nxt to cj (inline NumPy)
        ab = nxt - prev
        dot_ab = float(np.dot(ab, ab))
        if dot_ab < 1e-12:
            nearest = prev.copy()
        else:
            t = float(np.clip(np.dot(cj - prev, ab) / dot_ab, 0.0, 1.0))
            nearest = prev + t * ab

        diff = cj - nearest
        dist = float(np.sqrt(np.dot(diff, diff)))

        if dist <= inp.r + EPS:
            # Object covered by segment Prev→Next, remove waypoint
            wps.pop(i)
            # don't increment — next element shifts into this index
        else:
            # Shift toward direct path
            direction = (nearest - cj) / dist
            shifted = cj + direction * inp.r
            wp.point = Point(float(shifted[0]), float(shifted[1]))
            i += 1

    route = [wp.point for wp in wps]
    assoc = [wp.obj for wp in wps]
    return route, assoc


# ---------------------------------------------------------------------------
# Step 5 — Remove Redundant Waypoints (uses C native compute_covered_set)
# ---------------------------------------------------------------------------

def remove_redundant(route: list[Point], assoc: list[ObjectInfo | None],
                     objects: list[ObjectInfo], r: float) -> tuple[list[Point], list[ObjectInfo | None]]:
    """Remove waypoints that don't change the covered set."""
    current_covered = compute_covered_set(route, objects, r)

    i = 1
    while i < len(route) - 1:
        # Build temp route without this waypoint
        temp_route = route[:i] + route[i + 1:]
        temp_covered = compute_covered_set(temp_route, objects, r)

        if temp_covered == current_covered:
            route.pop(i)
            assoc.pop(i)
            current_covered = temp_covered
            # Step back to re-check previous with new neighbor
            if i > 1:
                i -= 1
        else:
            i += 1

    return route, assoc


# ---------------------------------------------------------------------------
# Helper: build_and_optimize
# ---------------------------------------------------------------------------

def build_and_optimize(inp: AlgorithmInput, order: list[ObjectInfo]) -> list[Point]:
    """Steps 4+5: geometric shift + remove redundant."""
    route, assoc = geometric_shift(inp, order)
    route, assoc = remove_redundant(route, assoc, inp.objects, inp.r)
    return route


# ---------------------------------------------------------------------------
# Step 7 — Constraint Check and Adjustment
# ---------------------------------------------------------------------------

def constraint_adjustment(inp: AlgorithmInput, order: list[ObjectInfo]) -> tuple[list[ObjectInfo], list[Point]]:
    """Iteratively remove worst objects from order until route fits within L.
    After each removal, re-runs 2-opt + optimization.
    """
    while True:
        # Optimize current order
        order = two_opt(inp, order)
        route = build_and_optimize(inp, order)
        length = route_length(route)

        if length <= inp.L:
            return order, route

        # Route too long — need to remove worst object
        if not order:
            # Only A→B left
            return order, route

        current_covered = compute_covered_set(route, inp.objects, inp.r)

        best_metric = -math.inf
        best_removal_idx = 0

        for idx in range(len(order)):
            temp_order = order[:idx] + order[idx + 1:]
            temp_route = build_and_optimize(inp, temp_order)
            temp_length = route_length(temp_route)
            length_saved = length - temp_length

            temp_covered = compute_covered_set(temp_route, inp.objects, inp.r)
            objects_lost = len(current_covered) - len(temp_covered)

            if objects_lost == 0:
                metric = length_saved * 1_000_000.0
            elif objects_lost > 0:
                metric = length_saved / objects_lost
            else:
                # Gained coverage somehow — very good
                metric = length_saved * 1_000_000.0

            if metric > best_metric:
                best_metric = metric
                best_removal_idx = idx

        order = order[:best_removal_idx] + order[best_removal_idx + 1:]
        # Loop back to 2-opt with reduced order


# ---------------------------------------------------------------------------
# Main entry point
# ---------------------------------------------------------------------------

def plan_route(inp: AlgorithmInput) -> AlgorithmResult:
    """Run the full route planning algorithm.

    Steps 0-7 as described in instructions.md.
    Step 0 (validation) and Step 1 (coordinate conversion) are handled by the caller.
    This function operates in internal meters.
    """
    # Step 2 — Greedy construction
    order, initial_route = greedy_construction(inp)

    if not order:
        # No objects reachable, return direct route
        direct = [inp.start.copy(), inp.end.copy()]
        covered = compute_covered_set(direct, inp.objects, inp.r)
        all_ids = {obj.id for obj in inp.objects}
        return AlgorithmResult(
            waypoints=direct,
            covered_ids=covered,
            uncovered_ids=all_ids - covered,
            total_distance=route_length(direct),
        )

    # Steps 3-7 — Optimize and enforce constraint
    order, route = constraint_adjustment(inp, order)

    # Step 6 — Final coverage
    covered = compute_covered_set(route, inp.objects, inp.r)
    all_ids = {obj.id for obj in inp.objects}

    return AlgorithmResult(
        waypoints=route,
        covered_ids=covered,
        uncovered_ids=all_ids - covered,
        total_distance=route_length(route),
    )

