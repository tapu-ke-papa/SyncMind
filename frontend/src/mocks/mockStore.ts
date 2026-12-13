import type {
  MessageResponse,
  ProjectResponse,
  TaskResponse,
} from '../types/api';
import {
  createInitialMockMembers,
  createInitialMockMessages,
  createInitialMockProjects,
  createInitialMockTasks,
  createInitialMockTeams,
  createInitialMockUsers,
  type MockTeamMemberRecord,
  type MockTeamRecord,
  type MockUserRecord,
} from './mockSeedData';

export interface MockStoreState {
  users: MockUserRecord[];
  teams: MockTeamRecord[];
  members: MockTeamMemberRecord[];
  projects: ProjectResponse[];
  tasks: TaskResponse[];
  messages: MessageResponse[];
  nextId: number;
}

function buildFreshState(): MockStoreState {
  return {
    users: createInitialMockUsers(),
    teams: createInitialMockTeams(),
    members: createInitialMockMembers(),
    projects: createInitialMockProjects(),
    tasks: createInitialMockTasks(),
    messages: createInitialMockMessages(),
    nextId: 10000,
  };
}

let store: MockStoreState = buildFreshState();

export function getMockStore(): MockStoreState {
  return store;
}

export function resetMockStore(overrides?: Partial<MockStoreState>): void {
  store = {
    ...buildFreshState(),
    ...overrides,
  };
}

export function createMockJwt(userId: number): string {
  const nowSec = Math.floor(Date.now() / 1000);
  const header = btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload = btoa(
    JSON.stringify({
      sub: String(userId),
      iat: nowSec,
      exp: nowSec + 30 * 60,
    }),
  );
  return `${header}.${payload}.mock-dev-signature`;
}

export function parseMockJwtUserId(authHeader: string | null): number | null {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  const parts = token.split('.');
  if (parts.length !== 3) {
    return null;
  }
  try {
    const claims = JSON.parse(atob(parts[1])) as { sub?: string; exp?: number };
    if (typeof claims.exp === 'number' && claims.exp * 1000 <= Date.now()) {
      return null;
    }
    const uid = Number(claims.sub);
    return Number.isInteger(uid) && uid > 0 ? uid : null;
  } catch {
    return null;
  }
}
