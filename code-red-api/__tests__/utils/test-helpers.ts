/**
 * Test Utilities and Helper Functions
 * This file contains reusable utilities for testing
 */

import { Server as SocketIOServer } from 'socket.io';
import { io as ioClient, Socket as ClientSocket } from 'socket.io-client';
import http from 'http';
import express from 'express';

/**
 * Test Data Factories
 */

export class TestDataFactory {
    private static counter = 0;

    static uniqueId(prefix: string = 'test'): string {
        this.counter++;
        return `${prefix}-${this.counter}-${Date.now()}`;
    }

    static createPlayerData(overrides: Partial<PlayerData> = {}): PlayerData {
        return {
            playerID: this.uniqueId('player'),
            playerName: 'Test Player',
            color: 'red',
            ...overrides
        };
    }

    static createLobbyData(overrides: Partial<LobbyData> = {}): LobbyData {
        return {
            lobbyID: this.uniqueId('lobby'),
            hostID: this.uniqueId('host'),
            ...overrides
        };
    }

    static createCoordinates(x: number = 0, y: number = 0): Coordinates {
        return { x, y };
    }

    static randomColor(): string {
        const colors = ['red', 'blue', 'green', 'yellow', 'purple', 'orange', 'cyan', 'magenta'];
        return colors[Math.floor(Math.random() * colors.length)];
    }

    static randomDirection(): string {
        const directions = ['up', 'down', 'left', 'right'];
        return directions[Math.floor(Math.random() * directions.length)];
    }

    static randomCoordinates(min: number = 0, max: number = 1000): Coordinates {
        return {
            x: Math.floor(Math.random() * (max - min) + min),
            y: Math.floor(Math.random() * (max - min) + min)
        };
    }

    static reset() {
        this.counter = 0;
    }
}

/**
 * Type Definitions
 */

export interface PlayerData {
    playerID: string;
    playerName: string;
    color: string;
}

export interface LobbyData {
    lobbyID: string;
    hostID: string;
}

export interface Coordinates {
    x: number;
    y: number;
}

/**
 * Socket Test Server Helper
 */

export class TestSocketServer {
    private httpServer?: http.Server;
    private io?: SocketIOServer;
    private port?: number;

    async start(onConnection?: (io: SocketIOServer, socket: any) => void): Promise<number> {
        const app = express();
        this.httpServer = http.createServer(app);
        this.io = new SocketIOServer(this.httpServer, {
            cors: { origin: '*' }
        });

        if (onConnection) {
            this.io.on('connection', (socket) => {
                onConnection(this.io!, socket);
            });
        }

        return new Promise((resolve) => {
            this.httpServer!.listen(() => {
                const address = this.httpServer!.address();
                this.port = typeof address === 'string' ? 3000 : address!.port;
                resolve(this.port);
            });
        });
    }

    async stop(): Promise<void> {
        return new Promise((resolve) => {
            if (this.io) {
                this.io.close();
            }
            if (this.httpServer) {
                this.httpServer.close(() => resolve());
            } else {
                resolve();
            }
        });
    }

    getIO(): SocketIOServer | undefined {
        return this.io;
    }

    getPort(): number | undefined {
        return this.port;
    }
}

/**
 * Socket Client Helper
 */

export class TestSocketClient {
    private socket?: ClientSocket;

    async connect(port: number): Promise<ClientSocket> {
        return new Promise((resolve) => {
            this.socket = ioClient(`http://localhost:${port}`);
            this.socket.on('connect', () => {
                resolve(this.socket!);
            });
        });
    }

    disconnect(): void {
        if (this.socket && this.socket.connected) {
            this.socket.disconnect();
        }
    }

    getSocket(): ClientSocket | undefined {
        return this.socket;
    }

    emit(event: string, ...args: any[]): void {
        if (this.socket) {
            this.socket.emit(event, ...args);
        }
    }

    on(event: string, callback: (...args: any[]) => void): void {
        if (this.socket) {
            this.socket.on(event, callback);
        }
    }

    once(event: string, callback: (...args: any[]) => void): void {
        if (this.socket) {
            this.socket.once(event, callback);
        }
    }
}

/**
 * Async Test Helpers
 */

export class AsyncHelpers {
    static wait(ms: number): Promise<void> {
        return new Promise(resolve => setTimeout(resolve, ms));
    }

    static async waitForEvent<T>(
        socket: ClientSocket,
        event: string,
        timeout: number = 5000
    ): Promise<T> {
        return new Promise((resolve, reject) => {
            const timer = setTimeout(() => {
                reject(new Error(`Timeout waiting for event: ${event}`));
            }, timeout);

            socket.once(event, (data: T) => {
                clearTimeout(timer);
                resolve(data);
            });
        });
    }

    static async waitForMultipleEvents<T>(
        socket: ClientSocket,
        event: string,
        count: number,
        timeout: number = 5000
    ): Promise<T[]> {
        return new Promise((resolve, reject) => {
            const results: T[] = [];
            const timer = setTimeout(() => {
                reject(new Error(`Timeout waiting for ${count} ${event} events. Got ${results.length}`));
            }, timeout);

            socket.on(event, (data: T) => {
                results.push(data);
                if (results.length >= count) {
                    clearTimeout(timer);
                    socket.off(event);
                    resolve(results);
                }
            });
        });
    }
}

/**
 * Assertion Helpers
 */

export class AssertionHelpers {
    static isValidLobbyCode(code: string): boolean {
        return /^\d{6}$/.test(code);
    }

    static isValidPlayer(player: any): boolean {
        return (
            typeof player === 'object' &&
            typeof player.id === 'string' &&
            typeof player.name === 'string' &&
            typeof player.color === 'string' &&
            typeof player.coords === 'object' &&
            typeof player.coords.x === 'number' &&
            typeof player.coords.y === 'number' &&
            typeof player.direction === 'string'
        );
    }

    static isValidCoordinates(coords: any): boolean {
        return (
            typeof coords === 'object' &&
            typeof coords.x === 'number' &&
            typeof coords.y === 'number'
        );
    }

    static isValidDirection(direction: string): boolean {
        return ['up', 'down', 'left', 'right'].includes(direction);
    }
}

/**
 * Mock Data Generators
 */

export class MockDataGenerator {
    static generatePlayers(count: number): PlayerData[] {
        const players: PlayerData[] = [];
        for (let i = 0; i < count; i++) {
            players.push(TestDataFactory.createPlayerData({
                playerID: `mock-player-${i}`,
                playerName: `Mock Player ${i}`,
                color: TestDataFactory.randomColor()
            }));
        }
        return players;
    }

    static generateLobbies(count: number): LobbyData[] {
        const lobbies: LobbyData[] = [];
        for (let i = 0; i < count; i++) {
            lobbies.push(TestDataFactory.createLobbyData({
                lobbyID: `mock-lobby-${i}`,
                hostID: `mock-host-${i}`
            }));
        }
        return lobbies;
    }

    static generateMovementSequence(length: number): Array<{ coords: Coordinates, direction: string }> {
        const sequence = [];
        for (let i = 0; i < length; i++) {
            sequence.push({
                coords: TestDataFactory.randomCoordinates(),
                direction: TestDataFactory.randomDirection()
            });
        }
        return sequence;
    }
}

/**
 * Cleanup Helpers
 */

export class CleanupHelpers {
    private static cleanupFunctions: Array<() => void | Promise<void>> = [];

    static addCleanup(fn: () => void | Promise<void>): void {
        this.cleanupFunctions.push(fn);
    }

    static async runCleanup(): Promise<void> {
        for (const fn of this.cleanupFunctions) {
            await fn();
        }
        this.cleanupFunctions = [];
    }

    static reset(): void {
        this.cleanupFunctions = [];
    }
}

/**
 * Export commonly used combinations
 */

export const testHelpers = {
    factory: TestDataFactory,
    server: TestSocketServer,
    client: TestSocketClient,
    async: AsyncHelpers,
    assert: AssertionHelpers,
    mock: MockDataGenerator,
    cleanup: CleanupHelpers
};

export default testHelpers;