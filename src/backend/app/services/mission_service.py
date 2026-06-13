"""Mission CRUD service — interface and stub implementation.

The stub returns data from the database (seeded with demo data).
Route calculation is delegated to RouteService.
"""

import json
import logging
import uuid
from abc import ABC, abstractmethod
from datetime import datetime, timezone

from app.database import get_connection
from app.dto.mission import (
    CreateMissionDTO,
    UpdateMissionDTO,
    MissionDTO,
    MissionListDTO,
    MissionSummaryDTO,
    MissionObjectDTO,
    CoordinatesDTO,
    ParametersDTO,
    RouteDTO,
)
from app.utils.exceptions import bad_request, not_found, forbidden

logger = logging.getLogger("uav.missions")


class IMissionService(ABC):
    @abstractmethod
    def create(self, user_id: str, dto: CreateMissionDTO) -> MissionDTO: ...

    @abstractmethod
    def get(self, user_id: str, mission_id: str) -> MissionDTO: ...

    @abstractmethod
    def list_all(self, user_id: str) -> MissionListDTO: ...

    @abstractmethod
    def update(self, user_id: str, mission_id: str, dto: UpdateMissionDTO) -> MissionDTO: ...

    @abstractmethod
    def delete(self, user_id: str, mission_id: str) -> None: ...

    @abstractmethod
    def export_waypoints(self, user_id: str, mission_id: str) -> dict: ...


class MissionService(IMissionService):

    # ---- helpers ----

    @staticmethod
    def _row_to_dto(row, objects: list[MissionObjectDTO]) -> MissionDTO:
        """Convert a sqlite Row + objects list into MissionDTO."""
        start_base = None
        if row["start_base_lat"] is not None and row["start_base_lon"] is not None:
            start_base = CoordinatesDTO(latitude=row["start_base_lat"], longitude=row["start_base_lon"])

        end_base = None
        if row["end_base_lat"] is not None and row["end_base_lon"] is not None:
            end_base = CoordinatesDTO(latitude=row["end_base_lat"], longitude=row["end_base_lon"])

        parameters = None
        if row["discovery_radius"] is not None and row["max_distance"] is not None:
            parameters = ParametersDTO(discoveryRadius=row["discovery_radius"], maxDistance=row["max_distance"])

        route = None
        if row["route_json"]:
            route = RouteDTO.model_validate(json.loads(row["route_json"]))

        return MissionDTO(
            id=row["id"],
            name=row["name"],
            status=row["status"],
            startBase=start_base,
            endBase=end_base,
            objects=objects,
            route=route,
            parameters=parameters,
            created_at=row["created_at"],
            updated_at=row["updated_at"],
        )

    @staticmethod
    def _load_objects(conn, mission_id: str) -> list[MissionObjectDTO]:
        rows = conn.execute(
            "SELECT id, number, latitude, longitude FROM mission_objects WHERE mission_id = ? ORDER BY number",
            (mission_id,),
        ).fetchall()
        return [
            MissionObjectDTO(
                id=r["id"],
                number=r["number"],
                coordinates=CoordinatesDTO(latitude=r["latitude"], longitude=r["longitude"]),
            )
            for r in rows
        ]

    @staticmethod
    def _check_ownership(conn, user_id: str, mission_id: str):
        row = conn.execute("SELECT user_id FROM missions WHERE id = ?", (mission_id,)).fetchone()
        if not row:
            logger.warning("Ownership check failed: Mission %s not found", mission_id)
            raise not_found("mission", f"Місіія {mission_id} не знайдена")
        if row["user_id"] != user_id:
            logger.warning("Ownership check failed: User %s does not own mission %s", user_id, mission_id)
            raise forbidden("mission", "У вас нема доступу до цієї місії")
        return row

    # ---- public API ----

    def create(self, user_id: str, dto: CreateMissionDTO) -> MissionDTO:
        logger.info("User %s creating mission: '%s'", user_id, dto.name)
        if not dto.name or not dto.name.strip():
            logger.warning("Failed to create mission for user %s: Mission name is required", user_id)
            raise bad_request("mission", "Назва місії обовʼязкова")

        mission_id = str(uuid.uuid4())
        now = datetime.now(timezone.utc).isoformat()

        conn = get_connection()
        try:
            conn.execute(
                """INSERT INTO missions (id, user_id, name, status, created_at, updated_at)
                   VALUES (?, ?, ?, 'draft', ?, ?)""",
                (mission_id, user_id, dto.name.strip(), now, now),
            )
            conn.commit()
            row = conn.execute("SELECT * FROM missions WHERE id = ?", (mission_id,)).fetchone()
        finally:
            conn.close()

        logger.info("Mission '%s' created successfully with ID %s", dto.name.strip(), mission_id)
        return self._row_to_dto(row, [])

    def get(self, user_id: str, mission_id: str) -> MissionDTO:
        logger.info("User %s retrieving mission %s", user_id, mission_id)
        conn = get_connection()
        try:
            self._check_ownership(conn, user_id, mission_id)
            row = conn.execute("SELECT * FROM missions WHERE id = ?", (mission_id,)).fetchone()
            objects = self._load_objects(conn, mission_id)
        finally:
            conn.close()
        return self._row_to_dto(row, objects)

    def list_all(self, user_id: str) -> MissionListDTO:
        logger.info("User %s listing missions", user_id)
        conn = get_connection()
        try:
            rows = conn.execute(
                "SELECT id, name, status FROM missions WHERE user_id = ? ORDER BY created_at DESC",
                (user_id,),
            ).fetchall()
        finally:
            conn.close()
        return MissionListDTO(
            missions=[MissionSummaryDTO(id=r["id"], name=r["name"], status=r["status"]) for r in rows]
        )

    def update(self, user_id: str, mission_id: str, dto: UpdateMissionDTO) -> MissionDTO:
        logger.info("User %s updating mission %s", user_id, mission_id)
        if not dto.name or not dto.name.strip():
            logger.warning("Failed to update mission %s: Mission name is required", mission_id)
            raise bad_request("mission", "Назва місії обовʼязкова")

        conn = get_connection()
        try:
            self._check_ownership(conn, user_id, mission_id)
            old = conn.execute("SELECT * FROM missions WHERE id = ?", (mission_id,)).fetchone()

            # Determine if route should be reset
            data_changed = False
            if dto.startBase:
                if old["start_base_lat"] != dto.startBase.latitude or old["start_base_lon"] != dto.startBase.longitude:
                    data_changed = True
            elif old["start_base_lat"] is not None:
                data_changed = True

            if dto.endBase:
                if old["end_base_lat"] != dto.endBase.latitude or old["end_base_lon"] != dto.endBase.longitude:
                    data_changed = True
            elif old["end_base_lat"] is not None:
                data_changed = True

            if dto.parameters:
                if old["discovery_radius"] != dto.parameters.discoveryRadius or old["max_distance"] != dto.parameters.maxDistance:
                    data_changed = True
            elif old["discovery_radius"] is not None:
                data_changed = True

            # Check objects change
            old_objects = self._load_objects(conn, mission_id)
            new_objs_raw = [(o.number, o.coordinates.latitude, o.coordinates.longitude) for o in (dto.objects or [])]
            old_objs_raw = [(o.number, o.coordinates.latitude, o.coordinates.longitude) for o in old_objects]
            if new_objs_raw != old_objs_raw:
                data_changed = True

            new_status = old["status"]
            route_json = old["route_json"]
            if data_changed and old["status"] == "calculated":
                new_status = "draft"
                route_json = None

            now = datetime.now(timezone.utc).isoformat()

            conn.execute(
                """UPDATE missions SET
                    name = ?, status = ?,
                    start_base_lat = ?, start_base_lon = ?,
                    end_base_lat = ?, end_base_lon = ?,
                    discovery_radius = ?, max_distance = ?,
                    route_json = ?, updated_at = ?
                   WHERE id = ?""",
                (
                    dto.name.strip(),
                    new_status,
                    dto.startBase.latitude if dto.startBase else None,
                    dto.startBase.longitude if dto.startBase else None,
                    dto.endBase.latitude if dto.endBase else None,
                    dto.endBase.longitude if dto.endBase else None,
                    dto.parameters.discoveryRadius if dto.parameters else None,
                    dto.parameters.maxDistance if dto.parameters else None,
                    route_json,
                    now,
                    mission_id,
                ),
            )

            # Replace all objects
            conn.execute("DELETE FROM mission_objects WHERE mission_id = ?", (mission_id,))
            if dto.objects:
                for obj in dto.objects:
                    conn.execute(
                        "INSERT INTO mission_objects (id, mission_id, number, latitude, longitude) VALUES (?, ?, ?, ?, ?)",
                        (str(uuid.uuid4()), mission_id, obj.number, obj.coordinates.latitude, obj.coordinates.longitude),
                    )
            conn.commit()

            row = conn.execute("SELECT * FROM missions WHERE id = ?", (mission_id,)).fetchone()
            objects = self._load_objects(conn, mission_id)
        finally:
            conn.close()

        logger.info("Mission %s updated successfully. Data changed: %s. New status: %s", mission_id, data_changed, new_status)
        return self._row_to_dto(row, objects)

    def delete(self, user_id: str, mission_id: str) -> None:
        logger.info("User %s deleting mission %s", user_id, mission_id)
        conn = get_connection()
        try:
            self._check_ownership(conn, user_id, mission_id)
            conn.execute("DELETE FROM mission_objects WHERE mission_id = ?", (mission_id,))
            conn.execute("DELETE FROM missions WHERE id = ?", (mission_id,))
            conn.commit()
        finally:
            conn.close()
        logger.info("Mission %s deleted successfully for user %s", mission_id, user_id)

    def export_waypoints(self, user_id: str, mission_id: str) -> dict:
        mission_dto = self.get(user_id, mission_id)
        if mission_dto.route is None:
            raise bad_request("mission", "Маршрут ще не обрахований")
        waypoints = sorted(mission_dto.route.waypoints, key=lambda wp: wp.order)
        return {
            "missionId": mission_dto.id,
            "missionName": mission_dto.name,
            "totalWaypoints": len(waypoints),
            "totalDistance": mission_dto.route.stats.totalDistance,
            "coverage": mission_dto.route.stats.coverage,
            "waypoints": [
                {"order": wp.order, "lat": wp.coordinates.latitude, "lon": wp.coordinates.longitude}
                for wp in waypoints
            ],
        }
