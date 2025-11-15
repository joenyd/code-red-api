// Game state type definitions for Yjs document structure

export type GameStatus = 'waiting' | 'starting' | 'active' | 'paused' | 'completed';

export type BugType = 'syntax' | 'logic' | 'performance' | 'security';

export type BugSeverity = 'low' | 'medium' | 'high';

export type GameMode = 'cooperative' | 'competitive';

export interface Position {
    x: number;
    y: number;
}

export interface PlayerState {
    id: string;
    name: string;
    color: string;
    position: Position;
    isConnected: boolean;
    joinedAt: number;
    lastActiveAt: number;
    stats: {
        bugsFixed: number;
        bugsAdded: number;
        score: number;
    };
}

export interface CodeBug {
    id: string;
    code: string;
    isBroken: boolean;
    bugType: BugType;
    severity: BugSeverity;
    fixedBy?: string;
    brokenBy?: string;
    createdAt: number;
    fixedAt?: number;
}

export interface RoomMetadata {
    lobbyID: string;
    hostID: string;
    currentPlayerCount: number;
    maxPlayers: number;
    status: GameStatus;
    createdAt: number;
    startedAt?: number;
    completedAt?: number;
}

export interface GameStats {
    totalBugsFixed: number;
    totalBugsAdded: number;
    totalScore: number;
    currentWave: number;
    difficulty: number;
    timeElapsed: number;
}

export interface WinCondition {
    type: 'bugs_fixed' | 'time_survived' | 'score_reached';
    value: number;
}

export interface GameConfig {
    gameMode: GameMode;
    timeLimit?: number;
    winCondition: WinCondition;
    bugSpawnRate: number;
    allowReconnect: boolean;
}

// Complete game state structure
export interface GameState {
    room: RoomMetadata;
    players: Map<string, PlayerState>;
    codeStack: CodeBug[];
    gameStats: GameStats;
    config: GameConfig;
}