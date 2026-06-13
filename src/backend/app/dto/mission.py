from __future__ import annotations
from typing import Optional
from pydantic import BaseModel


class CoordinatesDTO(BaseModel):
    latitude: float
    longitude: float


class ParametersDTO(BaseModel):
    discoveryRadius: float
    maxDistance: float


class MissionObjectInputDTO(BaseModel):
    number: int
    coordinates: CoordinatesDTO


class MissionObjectDTO(BaseModel):
    id: str
    number: int
    coordinates: CoordinatesDTO


class RouteObjectDTO(BaseModel):
    id: str
    order: int
    coordinates: CoordinatesDTO


class RouteStatsDTO(BaseModel):
    totalDistance: float
    coverage: float
    discoveredObjects: list[str]
    undiscoveredObjects: list[str]


class RouteDTO(BaseModel):
    waypoints: list[RouteObjectDTO]
    stats: RouteStatsDTO


class MissionDTO(BaseModel):
    id: str
    name: str
    status: str
    startBase: Optional[CoordinatesDTO] = None
    endBase: Optional[CoordinatesDTO] = None
    objects: Optional[list[MissionObjectDTO]] = None
    route: Optional[RouteDTO] = None
    parameters: Optional[ParametersDTO] = None
    created_at: str
    updated_at: str


class MissionSummaryDTO(BaseModel):
    id: str
    name: str
    status: str


class MissionListDTO(BaseModel):
    missions: list[MissionSummaryDTO]


class CreateMissionDTO(BaseModel):
    name: str


class UpdateMissionDTO(BaseModel):
    name: str
    startBase: Optional[CoordinatesDTO] = None
    endBase: Optional[CoordinatesDTO] = None
    objects: Optional[list[MissionObjectInputDTO]] = None
    parameters: Optional[ParametersDTO] = None

