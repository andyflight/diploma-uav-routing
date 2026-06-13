"""Route calculation service — real algorithm implementation."""

import json
import logging
import uuid
from abc import ABC, abstractmethod
from datetime import datetime, timezone

from app.database import get_connection
from app.dto.mission import (
    MissionDTO,
    RouteDTO,
    RouteObjectDTO,
    RouteStatsDTO,
    CoordinatesDTO,
)
from app.services.algorithm import (
    AlgorithmInput,
    ObjectInfo,
    CoordConverter,
    plan_route,
)
from app.services.mission_service import MissionService
from app.utils.exceptions import bad_request

logger = logging.getLogger("uav.routes")


class IRouteService(ABC):
    @abstractmethod
    def calculate(self, user_id: str, mission_id: str) -> MissionDTO:
        """Run the route optimisation algorithm and return updated mission."""
        ...


class RouteService(IRouteService):

    def __init__(self):
        self._mission_service = MissionService()

    def calculate(self, user_id: str, mission_id: str) -> MissionDTO:
        logger.info("Starting route calculation for mission %s (user ID: %s)", mission_id, user_id)
        mission = self._mission_service.get(user_id, mission_id)

        # --- Step 0: Validation ---
        if not mission.startBase:
            logger.warning("Validation failed for mission %s: Start base is required", mission_id)
            raise bad_request("mission", "База А обовʼязкова")
        if not mission.endBase:
            logger.warning("Validation failed for mission %s: End base is required", mission_id)
            raise bad_request("mission", "База Б обовʼязкова")
        if not mission.objects or len(mission.objects) == 0:
            logger.warning("Validation failed for mission %s: At least one object is required", mission_id)
            raise bad_request("mission", "Принаймні один обʼєкт обовʼязковий")
        if not mission.parameters:
            logger.warning("Validation failed for mission %s: Parameters are required", mission_id)
            raise bad_request("mission", "Параметри обовʼязкові")

        r = mission.parameters.discoveryRadius
        L = mission.parameters.maxDistance

        a_lat = mission.startBase.latitude
        a_lon = mission.startBase.longitude
        b_lat = mission.endBase.latitude
        b_lon = mission.endBase.longitude

        # Collect all lats/lons for coordinate conversion
        all_lats = [a_lat, b_lat] + [o.coordinates.latitude for o in mission.objects]
        all_lons = [a_lon, b_lon] + [o.coordinates.longitude for o in mission.objects]

        # --- Step 1: Coordinate conversion ---
        converter = CoordConverter.from_inputs(a_lat, a_lon, all_lats, all_lons)
        start = converter.to_internal(a_lat, a_lon)
        end = converter.to_internal(b_lat, b_lon)

        objects = [
            ObjectInfo(
                id=obj.id,
                center=converter.to_internal(obj.coordinates.latitude, obj.coordinates.longitude),
            )
            for obj in mission.objects
        ]

        # Validate distance A→B ≤ L
        if start.dist_to(end) > L:
            logger.warning(
                "Validation failed for mission %s: Direct distance %0.0fm exceeds max distance %0.0fm",
                mission_id,
                start.dist_to(end),
                L,
            )
            raise bad_request(
                "mission",
                "Пряма відстань від Бази А до Бази Б перевищуж обмження на дальність польоту",
                f"Пряма відстань: {start.dist_to(end):.0f}м, обмеження: {L:.0f}м",
            )

        logger.info(
            "Route planning input: start base = (%s, %s), end base = (%s, %s), radius = %sm, max distance = %sm, target objects count = %s",
            a_lat,
            a_lon,
            b_lat,
            b_lon,
            r,
            L,
            len(objects),
        )

        # --- Run algorithm (Steps 2-7) ---
        inp = AlgorithmInput(start=start, end=end, objects=objects, r=r, L=L)
        result = plan_route(inp)

        # --- Convert result back to lat/lon ---
        waypoints: list[RouteObjectDTO] = []
        for idx, wp in enumerate(result.waypoints):
            lat, lon = converter.to_latlon(wp)
            waypoints.append(RouteObjectDTO(
                id=str(uuid.uuid4()),
                order=idx,
                coordinates=CoordinatesDTO(latitude=round(lat, 8), longitude=round(lon, 8)),
            ))

        discovered = sorted(result.covered_ids)
        undiscovered = sorted(result.uncovered_ids)
        total_objects = len(mission.objects)
        coverage = round((len(discovered) / total_objects) * 100, 2) if total_objects > 0 else 0.0

        route_dto = RouteDTO(
            waypoints=waypoints,
            stats=RouteStatsDTO(
                totalDistance=round(result.total_distance, 1),
                coverage=coverage,
                discoveredObjects=discovered,
                undiscoveredObjects=undiscovered,
            ),
        )

        # Persist route
        conn = get_connection()
        now = datetime.now(timezone.utc).isoformat()
        try:
            conn.execute(
                "UPDATE missions SET route_json = ?, status = 'calculated', updated_at = ? WHERE id = ?",
                (json.dumps(route_dto.model_dump()), now, mission_id),
            )
            conn.commit()
        finally:
            conn.close()

        logger.info(
            "Route calculated successfully for mission %s: distance = %sm, coverage = %s%% (%s/%s objects, %s waypoints)",
            mission_id,
            route_dto.stats.totalDistance,
            route_dto.stats.coverage,
            len(discovered),
            total_objects,
            len(waypoints),
        )
        return self._mission_service.get(user_id, mission_id)


