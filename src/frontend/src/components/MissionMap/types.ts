import type { MissionDTO, Coordinates } from '../../types';

export interface MissionMapProps {
  mission: MissionDTO;
  onAddObject: (coords: Coordinates) => void;
  onDeleteObject: (objectId: string) => void;
  onEditObject: (objectId: string) => void;
  onMoveBase: (base: 'start' | 'end', coords: Coordinates) => void;
  onDeleteBase: (base: 'start' | 'end') => void;
  editingObjectId: string | null;
}

