import type { Request, Response } from 'express';
import { gameStateManager } from '../managers/game-state.manager';

export const getLobbies = (req: Request, res: Response) => {
    const lobbies = gameStateManager.getActiveRooms();
    return res.status(200).json({ success: true, lobbies });
}

export const getLobbyByCode = (req: Request, res: Response) => {
    const { code } = req.params;

    if (!code) {
        return res.status(400).json({ success: false, error: 'Code is required' });
    }

    const lobby = gameStateManager.getRoom(code);
    if (!lobby) {
        return res.status(404).json({ success: false, error: 'Room not found' });
    }
    return res.status(200).json({ success: true, room: lobby });
}