import { body, param, validationResult } from 'express-validator';
import type { Request, Response, NextFunction } from 'express';

/**
 * Middleware to handle validation errors
 */
export const handleValidationErrors = (
    req: Request,
    res: Response,
    next: NextFunction
) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({
            success: false,
            errors: errors.array()
        });
    }
    next();
};

/**
 * Validators for lobby operations
 */
export const createLobbyValidators = [
    body('playerName')
        .trim()
        .notEmpty()
        .withMessage('Player is required')
        .isString()
        .withMessage('Player must be a string'),
    handleValidationErrors
];

export const addPlayerValidators = [
    body('lobbyID')
        .trim()
        .notEmpty()
        .withMessage('Lobby ID is required'),
    body('player')
        .trim()
        .notEmpty()
        .withMessage('Player is required')
        .isObject()
        .withMessage('Player must be an object'),
    body('name')
        .trim()
        .notEmpty()
        .withMessage('Player name is required')
        .isLength({ min: 1, max: 30 })
        .withMessage('Player name must be between 1 and 30 characters'),
    body('color')
        .trim()
        .notEmpty()
        .withMessage('Color is required')
        .matches(/^#[0-9A-F]{6}$/i)
        .withMessage('Color must be a valid hex color (e.g., #FF0000)'),
    handleValidationErrors
];

/**
 * Validators for game operations (Socket.io)
 */
export const joinGameValidators = {
    name: (value: any) => {
        if (!value || typeof value !== 'string') {
            throw new Error('Name is required and must be a string');
        }
        if (value.length < 1 || value.length > 30) {
            throw new Error('Name must be between 1 and 30 characters');
        }
        return true;
    },
    color: (value: any) => {
        if (!value || typeof value !== 'string') {
            throw new Error('Color is required and must be a string');
        }
        if (!/^#[0-9A-F]{6}$/i.test(value)) {
            throw new Error('Color must be a valid hex color (e.g., #FF0000)');
        }
        return true;
    }
};

export const movePlayerValidators = {
    lobbyID: (value: any) => {
        if (!value || typeof value !== 'string') {
            throw new Error('Lobby ID is required');
        }
        return true;
    },
    position: (value: any) => {
        if (!value || typeof value !== 'object') {
            throw new Error('Position is required and must be an object');
        }
        if (typeof value.x !== 'number' || typeof value.y !== 'number') {
            throw new Error('Position must have numeric x and y coordinates');
        }
        if (!Number.isFinite(value.x) || !Number.isFinite(value.y)) {
            throw new Error('Position coordinates must be finite numbers');
        }
        return true;
    }
};

export const pushBugValidators = {
    lobbyCode: (value: any) => {
        if (!value || typeof value !== 'string') {
            throw new Error('Lobby code is required');
        }
        if (!/^\d{6}$/.test(value)) {
            throw new Error('Lobby code must be a 6-digit number');
        }
        return true;
    },
    playerID: (value: any) => {
        if (!value || typeof value !== 'string') {
            throw new Error('Player ID is required');
        }
        return true;
    }
};

export const fixBugValidators = {
    lobbyID: (value: any) => {
        if (!value || typeof value !== 'string') {
            throw new Error('Lobby ID is required');
        }
        return true;
    },
    playerID: (value: any) => {
        if (!value || typeof value !== 'string') {
            throw new Error('Player ID is required');
        }
        return true;
    },
    bugIndex: (value: any) => {
        if (typeof value !== 'number') {
            throw new Error('Bug index must be a number');
        }
        if (!Number.isInteger(value) || value < 0) {
            throw new Error('Bug index must be a non-negative integer');
        }
        return true;
    }
};

/**
 * Helper function to validate socket data
 */
export const validateSocketData = (
    data: any,
    validators: Record<string, (value: any) => boolean>
): { valid: boolean; errors: string[] } => {
    const errors: string[] = [];

    for (const [field, validator] of Object.entries(validators)) {
        try {
            validator(data[field]);
        } catch (error) {
            errors.push((error as Error).message);
        }
    }

    return {
        valid: errors.length === 0,
        errors
    };
};