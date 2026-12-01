import type {
  ApiErrorBody,
  ApiErrorCode,
  ChangeStatusInput,
  ClearResultInput,
  CreateTournamentInput,
  DeleteTournamentInput,
  DrawTeamsInput,
  RecordResultInput,
  RegisteredPlayers,
  RegisteredTeam,
  RegisterPlayersInput,
  RegisterTeamInput,
  RemoveTeamInput,
  RenameTeamInput,
  SessionInfo,
  SignUpSettingsInput,
  UpdateTeamEntryInput,
  WithdrawPlayerInput,
  WithdrawTeamInput,
} from "@/contracts";
import type { AuditEvent, TournamentSnapshot, TournamentSummary } from "@/domain";

/**
 * The UI's only door to data. Swap the implementation (or just the base URL)
 * to point the whole frontend at a different backend.
 */
export interface TournamentClient {
  list(): Promise<TournamentSummary[]>;
  get(slug: string): Promise<TournamentSnapshot>;
  history(slug: string): Promise<AuditEvent[]>;
  create(input: CreateTournamentInput): Promise<{ slug: string }>;
  deleteTournament(slug: string, input: DeleteTournamentInput): Promise<{ deleted: true }>;
  recordResult(slug: string, matchId: string, input: RecordResultInput): Promise<TournamentSnapshot>;
  clearResult(slug: string, matchId: string, input: ClearResultInput): Promise<TournamentSnapshot>;
  changeStatus(slug: string, input: ChangeStatusInput): Promise<TournamentSnapshot>;
  renameTeam(slug: string, teamId: string, input: RenameTeamInput): Promise<TournamentSnapshot>;
  removeTeam(slug: string, teamId: string, input: RemoveTeamInput): Promise<TournamentSnapshot>;
  registerTeam(slug: string, input: RegisterTeamInput): Promise<RegisteredTeam>;
  updateTeamEntry(slug: string, teamId: string, input: UpdateTeamEntryInput): Promise<TournamentSnapshot>;
  withdrawTeam(slug: string, teamId: string, input: WithdrawTeamInput): Promise<TournamentSnapshot>;
  updateSignUps(slug: string, input: SignUpSettingsInput): Promise<TournamentSnapshot>;
  registerPlayers(slug: string, input: RegisterPlayersInput): Promise<RegisteredPlayers>;
  withdrawPlayer(slug: string, playerId: string, input: WithdrawPlayerInput): Promise<TournamentSnapshot>;
  drawTeams(slug: string, input: DrawTeamsInput): Promise<TournamentSnapshot>;
  session(slug: string): Promise<SessionInfo>;
  unlock(slug: string, pin: string): Promise<SessionInfo>;
  lock(slug: string): Promise<SessionInfo>;
}

export class ApiError extends Error {
  constructor(
    readonly code: ApiErrorCode,
    message: string,
    readonly status: number,
    readonly details?: unknown,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export class HttpTournamentClient implements TournamentClient {
  constructor(private readonly baseUrl = "/api") {}

  list() {
    return this.request<TournamentSummary[]>("GET", "/tournaments");
  }
  get(slug: string) {
    return this.request<TournamentSnapshot>("GET", `/tournaments/${slug}`);
  }
  history(slug: string) {
    return this.request<AuditEvent[]>("GET", `/tournaments/${slug}/history`);
  }
  create(input: CreateTournamentInput) {
    return this.request<{ slug: string }>("POST", "/tournaments", input);
  }
  deleteTournament(slug: string, input: DeleteTournamentInput) {
    return this.request<{ deleted: true }>("DELETE", `/tournaments/${slug}`, input);
  }
  recordResult(slug: string, matchId: string, input: RecordResultInput) {
    return this.request<TournamentSnapshot>("PUT", `/tournaments/${slug}/matches/${matchId}/result`, input);
  }
  clearResult(slug: string, matchId: string, input: ClearResultInput) {
    return this.request<TournamentSnapshot>("DELETE", `/tournaments/${slug}/matches/${matchId}/result`, input);
  }
  changeStatus(slug: string, input: ChangeStatusInput) {
    return this.request<TournamentSnapshot>("POST", `/tournaments/${slug}/status`, input);
  }
  renameTeam(slug: string, teamId: string, input: RenameTeamInput) {
    return this.request<TournamentSnapshot>("PUT", `/tournaments/${slug}/teams/${teamId}`, input);
  }
  removeTeam(slug: string, teamId: string, input: RemoveTeamInput) {
    return this.request<TournamentSnapshot>("DELETE", `/tournaments/${slug}/teams/${teamId}`, input);
  }
  registerTeam(slug: string, input: RegisterTeamInput) {
    return this.request<RegisteredTeam>("POST", `/tournaments/${slug}/registrations`, input);
  }
  updateTeamEntry(slug: string, teamId: string, input: UpdateTeamEntryInput) {
    return this.request<TournamentSnapshot>("PUT", `/tournaments/${slug}/registrations/${teamId}`, input);
  }
  withdrawTeam(slug: string, teamId: string, input: WithdrawTeamInput) {
    return this.request<TournamentSnapshot>("DELETE", `/tournaments/${slug}/registrations/${teamId}`, input);
  }
  updateSignUps(slug: string, input: SignUpSettingsInput) {
    return this.request<TournamentSnapshot>("PUT", `/tournaments/${slug}/registration`, input);
  }
  registerPlayers(slug: string, input: RegisterPlayersInput) {
    return this.request<RegisteredPlayers>("POST", `/tournaments/${slug}/players`, input);
  }
  withdrawPlayer(slug: string, playerId: string, input: WithdrawPlayerInput) {
    return this.request<TournamentSnapshot>("DELETE", `/tournaments/${slug}/players/${playerId}`, input);
  }
  drawTeams(slug: string, input: DrawTeamsInput) {
    return this.request<TournamentSnapshot>("POST", `/tournaments/${slug}/draw`, input);
  }
  session(slug: string) {
    return this.request<SessionInfo>("GET", `/tournaments/${slug}/session`);
  }
  unlock(slug: string, pin: string) {
    return this.request<SessionInfo>("POST", `/tournaments/${slug}/session`, { pin });
  }
  lock(slug: string) {
    return this.request<SessionInfo>("DELETE", `/tournaments/${slug}/session`);
  }

  private async request<T>(method: string, path: string, body?: unknown): Promise<T> {
    let response: Response;
    try {
      response = await fetch(`${this.baseUrl}${path}`, {
        method,
        headers: body ? { "Content-Type": "application/json" } : undefined,
        body: body ? JSON.stringify(body) : undefined,
        cache: "no-store",
        credentials: "same-origin",
      });
    } catch {
      throw new ApiError("internal", "You appear to be offline. Check the connection and try again.", 0);
    }
    if (!response.ok) {
      const payload = (await response.json().catch(() => null)) as ApiErrorBody | null;
      throw new ApiError(
        payload?.error.code ?? "internal",
        payload?.error.message ?? `Request failed (${response.status})`,
        response.status,
        payload?.error.details,
      );
    }
    return (await response.json()) as T;
  }
}

export const tournamentClient: TournamentClient = new HttpTournamentClient(
  process.env.NEXT_PUBLIC_API_BASE_URL ?? "/api",
);
