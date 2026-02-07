export type CardDTO = {
  id: string;
  title: string;
  description: string;
  category: string;
  icon?: string
};

export type UserDTO = {
  id: string;
  name: string;
  user_status: string;
  connection_id?: string;
};

export type DeckDTO = {
  id: string;
  name: string;
  description: string;
  createdAt?: string;  // server sets (Read Only)
  updatedAt?: string;  // server sets (Read Only)
};

export type SettingDTO = {
  time_limit: number;
  move_increment: number;
  allow_fs: boolean;
  card_num: number;
  deck: DeckDTO;
  max_pen: number;
};

export type Moderation = "AI" | "TAG";

export type GameDTO = {
  lobby_id: string;
  setting: SettingDTO;
  id: string;
  room?: string;
  player_one: UserDTO;
  player_two: UserDTO;
  turn: number;
  // Ask for logs seperately
};

export type Mode = "private" | "arena" | "tournament";

export type LobbyDTO = {
  id: string;
  settings: SettingDTO;
  code: string;
  cap: number;
  classroom_id?: string;
  host_id: string;
  host_spec: boolean;
  mode: string;
  started: boolean;
  lobby_time?: number;
  server_time_utc: string;
  end_time_utc?: string,
  // Ask for users and games seperately
};

// Request payload for POST /api/lobby/create
export type LobbyCreateDTO = {
  settings: SettingDTO;
  cap: number;
  classroom_id?: string;
  host_spec: boolean;
  mode: Mode;
  lobby_time?: number;
};

export type LiveLobby = LobbyDTO & { 
  started: boolean;
}

export type BoardState = {
  rows: number;
  cols: number;
  cards: CardDTO[];
  category_colors?: Record<string, string>;
};

export type BoardAck =
  | { ok: true; game_id: string; board: BoardState; my_turn: boolean | null; clockSeconds?: number; me?: UserDTO; opp_selected?: boolean;}
  | { ok: false; error: string;};

export type GamePhase =
  | "lobby"
  | "board_ready"
  | "asking"
  | "answering"
  | "guessing"
  | "finished";

  //base
export type ClassRoomBase = {
  id: string;
  name: string;
  description: string;
  code: string;
  open: boolean;
};

export type ClassRoomDTO = ClassRoomBase & {
  students: UserDTO[];
  decks: DeckDTO[];
};

//for sending partial updates out - dont send full user or deck dto, only id
export type ClassRoomPatch = Partial<
  ClassRoomBase & {
    students: string[];
    decks: string[];
  }
>;

export type ClassRoomSummary = ClassRoomBase & {
  studentCount: number;  
  deckCount: number;
};

// Lightweight list item for GET /classrooms (no heavy arrays)
export type ClassRoomSummaryDTO = {
  id: string;
  name: string;
  description: string;
  code: string;
  open: boolean;
  studentCount: number;
  deckCount: number;
  createdAt: string;
  updatedAt: string;
};




//Templates  (not using settingDTO anymore)
export type SettingTemplate = {
  id: string;            
  name: string;
  description?: string;
  cap?: number;
  mode?: string;  
  
  time_setting?: number;   //Game Time
  increment?: number;  //move increment
  allow_fs?: boolean;
  card_num?: number;
  deck?: DeckDTO;
  
  lobby_time?: number;   //Lobby Time
  playing?: boolean;    //spectating or playing
  max_pen?: number | null;
  
  createdAt: string;  // server sets (Read Only)
  updatedAt: string;  // server sets (Read Only)
};

export type LobbyStatsEntry = { won: number; lost: number; game_no: number };
export type LobbyStatsSnapshot = Record<string, LobbyStatsEntry>;

export type LBEntryDTO = {
  position: number;
  wins: number;
  losses: number;
  games: number;
  points: number;
};

export type LeaderboardSnapshotDTO = {
  order: string[];
  entries: Record<string, LBEntryDTO>;
};

// Moderation results emitted by game_service ("answer_moderated")
export type ModerationDecision = "yes" | "soft_yes" | "uncertain" | "soft_no" | "no";

export type ModerationOutcome = {
  user?: UserDTO | null;
  question: string;
  answer: "yes" | "no";
  correct: boolean;
  mod_decision: ModerationDecision;
  confidence: number;   // 0..1
  evidence: string[];
  penalty: boolean;     // true if a hard decision disagreed -> penalty applied
};