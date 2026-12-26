import type { VehicleId } from './types';

export interface RemotePlayerState {
  id: string;
  name: string;
  vehicleId: VehicleId;
  color: string;
  x: number;
  y: number;
  z: number;
  heading: number;
  speed: number;
  gear: number;
  finishedSec: number | null;
}

export interface RaceStanding {
  rank: number;
  id: string;
  name: string;
  vehicleId: string;
  durationSec: number;
}

export interface MultiplayerSnapshot {
  connected: boolean;
  roomCode: string | null;
  selfId: string;
  hostId: string | null;
  status: 'disconnected' | 'connecting' | 'lobby' | 'racing' | 'finished';
  playerCount: number;
  standings: RaceStanding[];
  lastError: string | null;
}

export interface MultiplayerCallbacks {
  onStatusChange: (snap: MultiplayerSnapshot) => void;
  onRemoteUpsert: (player: RemotePlayerState) => void;
  onRemoteRemove: (playerId: string) => void;
  onRaceStarted: (roomCode: string, raceStartedAtMs: number) => void;
}

function getOrCreatePlayerId(): string {
  const key = 'ibb_mp_player_id_v1';
  try {
    const saved = window.sessionStorage.getItem(key);
    if (saved) return saved;
    const id = `p_${Math.random().toString(36).slice(2, 10)}`;
    window.sessionStorage.setItem(key, id);
    return id;
  } catch {
    return `p_${Math.random().toString(36).slice(2, 10)}`;
  }
}

export class MultiplayerClient {
  private ws: WebSocket | null = null;
  private callbacks: MultiplayerCallbacks;
  private selfId = getOrCreatePlayerId();
  private roomCode: string | null = null;
  private hostId: string | null = null;
  private playerName = 'سائق إب';
  private status: MultiplayerSnapshot['status'] = 'disconnected';
  private players = new Set<string>();
  private standings: RaceStanding[] = [];
  private lastError: string | null = null;
  private reconnectTimer: number | null = null;
  private shouldStayConnected = false;
  private lastSendMs = 0;

  constructor(callbacks: MultiplayerCallbacks) {
    this.callbacks = callbacks;
  }

  public getSelfId(): string {
    return this.selfId;
  }

  public getSnapshot(): MultiplayerSnapshot {
    return {
      connected: this.status !== 'disconnected' && this.status !== 'connecting',
      roomCode: this.roomCode,
      selfId: this.selfId,
      hostId: this.hostId,
      status: this.status,
      playerCount: this.players.size,
      standings: this.standings,
      lastError: this.lastError,
    };
  }

  private emitStatus(): void {
    this.callbacks.onStatusChange(this.getSnapshot());
  }

  public connectAndJoin(params: {
    roomCode: string;
    playerName: string;
    vehicleId: VehicleId;
    color: string;
    x: number;
    y: number;
    z: number;
    heading: number;
  }): void {
    this.roomCode = params.roomCode.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 12) || 'IBB-MAIN';
    this.playerName = params.playerName.trim().slice(0, 24) || 'سائق إب';
    this.shouldStayConnected = true;
    this.lastError = null;
    this.status = 'connecting';
    this.emitStatus();

    this.closeSocketOnly();
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${proto}//${window.location.host}/ws/mp`;

    try {
      const ws = new WebSocket(wsUrl);
      this.ws = ws;

      ws.addEventListener('open', () => {
        ws.send(
          JSON.stringify({
            type: 'join_room',
            roomCode: this.roomCode,
            playerId: this.selfId,
            name: this.playerName,
            vehicleId: params.vehicleId,
            color: params.color,
            x: params.x,
            y: params.y,
            z: params.z,
            heading: params.heading,
          })
        );
      });

      ws.addEventListener('message', (ev) => {
        this.handleMessage(String(ev.data || ''));
      });

      ws.addEventListener('error', () => {
        this.lastError = 'تعذر الاتصال بخادم اللعب الجماعي';
        this.emitStatus();
      });

      ws.addEventListener('close', () => {
        this.ws = null;
        if (!this.shouldStayConnected) {
          this.status = 'disconnected';
          this.players.clear();
          this.emitStatus();
          return;
        }
        this.status = 'connecting';
        this.emitStatus();
        if (this.reconnectTimer === null) {
          this.reconnectTimer = window.setTimeout(() => {
            this.reconnectTimer = null;
            if (this.shouldStayConnected && this.roomCode) {
              this.connectAndJoin({
                roomCode: this.roomCode,
                playerName: this.playerName,
                vehicleId: params.vehicleId,
                color: params.color,
                x: params.x,
                y: params.y,
                z: params.z,
                heading: params.heading,
              });
            }
          }, 2500);
        }
      });
    } catch {
      this.lastError = 'WebSocket غير متاح في هذه البيئة';
      this.status = 'disconnected';
      this.emitStatus();
    }
  }

  private handleMessage(raw: string): void {
    let msg: Record<string, unknown>;
    try {
      msg = JSON.parse(raw) as Record<string, unknown>;
    } catch {
      return;
    }

    const type = String(msg.type || '');
    if (type === 'room_snapshot') {
      this.roomCode = String(msg.roomCode || this.roomCode);
      this.hostId = msg.hostId ? String(msg.hostId) : null;
      this.status = msg.status === 'racing' ? 'racing' : 'lobby';
      const list = Array.isArray(msg.players) ? (msg.players as RemotePlayerState[]) : [];
      this.players.clear();
      for (const p of list) {
        this.players.add(p.id);
        if (p.id !== this.selfId) {
          this.callbacks.onRemoteUpsert(p);
        }
      }
      this.emitStatus();
      return;
    }

    if (type === 'player_joined') {
      const p = msg.player as RemotePlayerState | undefined;
      if (msg.hostId) this.hostId = String(msg.hostId);
      if (p && p.id !== this.selfId) {
        this.players.add(p.id);
        this.callbacks.onRemoteUpsert(p);
      }
      this.emitStatus();
      return;
    }

    if (type === 'player_left') {
      const id = String(msg.playerId || '');
      if (msg.hostId) this.hostId = String(msg.hostId);
      this.players.delete(id);
      this.callbacks.onRemoteRemove(id);
      this.emitStatus();
      return;
    }

    if (type === 'player_state') {
      const p = msg as unknown as RemotePlayerState;
      if (p.id && p.id !== this.selfId) {
        this.players.add(p.id);
        this.callbacks.onRemoteUpsert(p);
      }
      return;
    }

    if (type === 'race_started') {
      this.status = 'racing';
      this.standings = [];
      this.emitStatus();
      this.callbacks.onRaceStarted(String(msg.roomCode || this.roomCode), Number(msg.raceStartedAtMs || Date.now()));
      return;
    }

    if (type === 'race_standings') {
      this.standings = Array.isArray(msg.standings) ? (msg.standings as RaceStanding[]) : [];
      this.emitStatus();
    }
  }

  public sendState(payload: {
    x: number;
    y: number;
    z: number;
    heading: number;
    speed: number;
    gear: number;
    vehicleId: VehicleId;
    color: string;
  }): void {
    const now = performance.now();
    if (now - this.lastSendMs < 66) return; // ~15Hz sync cadence
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    this.lastSendMs = now;
    this.ws.send(JSON.stringify({ type: 'state', ...payload }));
  }

  public sendStartRace(): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    this.ws.send(JSON.stringify({ type: 'start_race' }));
  }

  public sendRaceFinish(durationSec: number): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    this.ws.send(JSON.stringify({ type: 'race_finish', durationSec }));
  }

  public disconnect(): void {
    this.shouldStayConnected = false;
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      try {
        this.ws.send(JSON.stringify({ type: 'leave_room' }));
      } catch {
        // ignore
      }
    }
    this.closeSocketOnly();
    this.players.clear();
    this.roomCode = null;
    this.hostId = null;
    this.standings = [];
    this.status = 'disconnected';
    this.emitStatus();
  }

  private closeSocketOnly(): void {
    if (this.ws) {
      try {
        this.ws.close(1000, 'closing');
      } catch {
        // ignore
      }
      this.ws = null;
    }
  }
}
