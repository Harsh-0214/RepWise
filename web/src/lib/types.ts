// TypeScript shapes of what the API returns. They mirror the Pydantic models in api/app,
// so if one side changes, change the other in the same pull request.

export type Units = "kg" | "lb";
export type Goal = "strength" | "muscle" | "fat_loss" | "general";

export type User = {
  id: number;
  email: string;
  display_name: string;
  units: Units;
  timezone: string;
  goal: Goal;
};

export const MUSCLE_GROUPS = [
  "chest",
  "back",
  "shoulders",
  "biceps",
  "triceps",
  "quads",
  "hamstrings",
  "glutes",
  "calves",
  "core",
  "forearms",
  "full_body",
] as const;
export type MuscleGroup = (typeof MUSCLE_GROUPS)[number];

export const EQUIPMENT = [
  "barbell",
  "dumbbell",
  "machine",
  "cable",
  "bodyweight",
  "kettlebell",
  "band",
  "other",
] as const;
export type Equipment = (typeof EQUIPMENT)[number];

export type Exercise = {
  id: number;
  name: string;
  muscle_group: MuscleGroup;
  equipment: Equipment;
  is_custom: boolean;
  created_at: string;
};
