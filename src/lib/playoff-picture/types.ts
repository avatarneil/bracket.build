import type { Conference } from "@/types";

/**
 * Official status from the NFL standings. Simulated odds alone never claim that a
 * team is in or out.
 */
export type PlayoffStatus = "alive" | "clinched" | "division" | "bye" | "eliminated";

export interface PictureGame {
  week: number;
  date: string;
  homeId: string;
  awayId: string;
  isInProgress: boolean;
}

export interface PictureStep {
  gameId: string;
  winnerId: string;
  loserId: string;
}

export interface PictureTeam {
  id: string;
  name: string;
  displayName: string;
  logoUrl: string;
  conference: Conference;
  division: string;
  /** Conference rank if the season ended today. */
  rank: number;
  record: string;
  status: PlayoffStatus;
  playoffOdds: number;
  divisionOdds: number;
  byeOdds: number;
  next: {
    gameId: string;
    winChance: number;
    ifWin: number | null;
    ifLose: number | null;
    clinchesWithWin: boolean;
  } | null;
  records: { record: string; chance: number; playoffOdds: number }[];
  /** Each path alone put the team in every finish tested. */
  paths: { steps: PictureStep[]; chance: number }[];
  help: PictureStep[];
}

export interface PlayoffPicture {
  seasonYear: number;
  simulations: number;
  gamesLeft: number;
  /** False until few enough games remain for exact combinations to mean something. */
  hasPaths: boolean;
  teams: PictureTeam[];
  games: Record<string, PictureGame>;
  updatedAt: number;
}
