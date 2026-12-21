export type ChatType = 'PRIVATE' | 'GROUP' | 'ROOM';
export type ChatRole = 'OWNER' | 'MEMBER';
export type ThemeName = 'light' | 'dark' | 'pink';

export interface Me {
  id: string;
  username: string;
  email: string;
  displayName: string;
}

export interface User {
  id: string;
  username: string;
  displayName: string;
}

export interface MessagePreview {
  id: number;
  sender: User;
  text: string;
  createdAt: string;
}

export interface ChatSummary {
  id: number;
  type: ChatType;
  title: string | null;
  description: string | null;
  ownerId: string | null;
  createdAt: string;
  memberCount: number;
  unreadCount: number;
  lastMessage: MessagePreview | null;
  peer: User | null;
}

export interface ChatMember {
  userId: string;
  username: string;
  displayName: string;
  role: ChatRole;
  joinedAt: string;
  banned: boolean;
}

export interface ChatDetails {
  id: number;
  type: ChatType;
  title: string | null;
  description: string | null;
  ownerId: string | null;
  createdAt: string;
  maxUsers: number | null;
  owner: boolean;
  banned: boolean;
  members: ChatMember[];
  peer: User | null;
}

export interface Message {
  id: number;
  chatId: number;
  sender: User;
  text: string;
  createdAt: string;
  editedAt: string | null;
  deletedAt: string | null;
}

export interface MessagePage {
  messages: Message[];
  hasMore: boolean;
}

export interface RoomSummary {
  id: number;
  title: string;
  description: string | null;
  ownerId: string;
  createdAt: string;
  memberCount: number;
  member: boolean;
}

export interface RoomPage {
  rooms: RoomSummary[];
  total: number;
  page: number;
  size: number;
}

export interface WsEvent<T = unknown> {
  type: string;
  payload: T;
}

export interface ChatDeletedPayload {
  chatId: number;
  reason: 'DELETED' | 'KICKED' | 'LEFT';
}

export interface PresenceEvent {
  userId: string;
  online: boolean;
}

export interface TypingEvent {
  userId: string;
  displayName: string;
  typing: boolean;
}
