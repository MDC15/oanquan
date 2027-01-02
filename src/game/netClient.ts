import type { ClientToServerMessage, ServerToClientMessage } from './netTypes';

export type ConnectionState = 'closed' | 'connecting' | 'open';

export interface NetClientHandlers {
  onMessage: (msg: ServerToClientMessage) => void;
  onStatusChange?: (state: ConnectionState) => void;
  onOpen?: (isReconnect: boolean) => void;
}

export class GameNetClient {
  private ws: WebSocket | null = null;
  private handlers: NetClientHandlers;
  private queue: ClientToServerMessage[] = [];
  private reconnectTimer: number | null = null;
  private manuallyClosed = false;
  private hasConnectedOnce = false;
  private state: ConnectionState = 'closed';

  constructor(handlers: NetClientHandlers) {
    this.handlers = handlers;
  }

  getStatus(): ConnectionState {
    return this.state;
  }

  connect(): void {
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }
    this.manuallyClosed = false;
    this.setState('connecting');

    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${proto}//${window.location.host}/ws`;

    const ws = new WebSocket(url);
    this.ws = ws;

    ws.onopen = () => {
      const isReconnect = this.hasConnectedOnce;
      this.hasConnectedOnce = true;
      this.setState('open');
      this.handlers.onOpen?.(isReconnect);
      while (this.queue.length > 0 && ws.readyState === WebSocket.OPEN) {
        const next = this.queue.shift()!;
        ws.send(JSON.stringify(next));
      }
    };

    ws.onmessage = (ev) => {
      try {
        const msg = JSON.parse(String(ev.data)) as ServerToClientMessage;
        this.handlers.onMessage(msg);
      } catch {
        // Ignore malformed server payload
      }
    };

    ws.onerror = () => {
      // onclose handles reconnect
    };

    ws.onclose = () => {
      if (this.ws === ws) this.ws = null;
      this.setState('closed');
      if (!this.manuallyClosed) {
        this.scheduleReconnect();
      }
    };
  }

  send(msg: ClientToServerMessage): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
      return;
    }
    this.queue.push(msg);
    this.connect();
  }

  private scheduleReconnect(): void {
    if (this.reconnectTimer !== null) return;
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      if (!this.manuallyClosed) {
        this.connect();
      }
    }, 1500);
  }

  private setState(next: ConnectionState): void {
    if (this.state !== next) {
      this.state = next;
      this.handlers.onStatusChange?.(next);
    }
  }

  close(): void {
    this.manuallyClosed = true;
    this.queue = [];
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this.setState('closed');
  }
}
