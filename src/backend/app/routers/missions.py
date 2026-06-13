from fastapi import APIRouter, Depends
from fastapi.responses import JSONResponse

from app.dto.mission import CreateMissionDTO, UpdateMissionDTO, MissionDTO, MissionListDTO
from app.middleware.auth import get_current_user
from app.services.mission_service import MissionService
from app.services.route_service import RouteService

router = APIRouter()
mission_service = MissionService()
route_service = RouteService()


@router.post("", response_model=MissionDTO, status_code=201)
def create_mission(body: CreateMissionDTO, user_id: str = Depends(get_current_user)):
    return mission_service.create(user_id, body)


@router.get("", response_model=MissionListDTO)
def list_missions(user_id: str = Depends(get_current_user)):
    return mission_service.list_all(user_id)


@router.get("/{mission_id}", response_model=MissionDTO)
def get_mission(mission_id: str, user_id: str = Depends(get_current_user)):
    return mission_service.get(user_id, mission_id)


@router.put("/{mission_id}", response_model=MissionDTO)
def update_mission(mission_id: str, body: UpdateMissionDTO, user_id: str = Depends(get_current_user)):
    return mission_service.update(user_id, mission_id, body)


@router.delete("/{mission_id}", status_code=204)
def delete_mission(mission_id: str, user_id: str = Depends(get_current_user)):
    mission_service.delete(user_id, mission_id)


@router.post("/{mission_id}/calculate-route", response_model=MissionDTO)
def calculate_route(mission_id: str, user_id: str = Depends(get_current_user)):
    return route_service.calculate(user_id, mission_id)


@router.get("/{mission_id}/export-route")
def export_route(mission_id: str, user_id: str = Depends(get_current_user)):
    mission_dto = mission_service.get(user_id, mission_id)
    if mission_dto.route is None:
        from app.utils.exceptions import bad_request
        raise bad_request("mission", "Маршрут ще не обрахований")
    return JSONResponse(
        content=mission_dto.model_dump(),
        media_type="application/json",
        headers={"Content-Disposition": f'attachment; filename="mission_{mission_id}_route.json"'},
    )


@router.get("/{mission_id}/export-waypoints")
def export_waypoints(mission_id: str, user_id: str = Depends(get_current_user)):
    payload = mission_service.export_waypoints(user_id, mission_id)
    return JSONResponse(
        content=payload,
        media_type="application/json",
        headers={"Content-Disposition": f'attachment; filename="mission_{mission_id}_waypoints.json"'},
    )


