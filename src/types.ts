export interface Device {
  id: string; // MAC Address
  ip: string;
  name: string;
  type: "laptop" | "mobile" | "desktop" | "iot" | "unknown";
  connectedSince: string;
  lastActive: string;
  isOnline: boolean;
  totalBandwidth: number; // bytes
}

export interface ConnectionEvent {
  id: string;
  deviceId: string;
  domain: string;
  ip: string;
  protocol: "HTTP" | "HTTPS" | "DNS" | "TCP" | "UDP";
  bytes: number;
  timestamp: string;
}

export interface WsMessage {
  type: "INIT" | "DEVICE_UPDATED" | "NEW_CONNECTION";
  payload: any;
}
